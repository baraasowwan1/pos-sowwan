const { DatabaseSync } = require('node:sqlite');
const { randomUUID, randomBytes, createHash, verify } = require('node:crypto');
const { mkdirSync, readFileSync, writeFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const bcrypt = require('bcryptjs');
const { recalculateSale } = require('./shared/finance.cjs');
const { canPerform } = require('./shared/permissions.cjs');
const { isManualProductId } = require('./shared/manualSales.cjs');

function fail(code, status = 422) { throw Object.assign(new Error(code), { code, status }); }
function finite(n, minimum = 0, maximum = 1e9) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < minimum || n > maximum) fail('INVALID_NUMBER');
  return n;
}
const hash = text => createHash('sha256').update(text).digest('hex');
const now = () => new Date().toISOString();
const round = n => Math.round(n * 1000) / 1000;
const decodeUrl = value => Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

class OfflineEngine {
  constructor(directory, trustedKeys) {
    mkdirSync(directory, { recursive: true });
    this.directory = directory;
    this.keys = trustedKeys;
    const deviceFile = join(directory, 'device-id');
    if (!existsSync(deviceFile)) writeFileSync(deviceFile, randomUUID(), { flag: 'wx' });
    this.deviceId = readFileSync(deviceFile, 'utf8').trim();
    this.db = new DatabaseSync(join(directory, 'store.sqlite'));
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS records(
        store_id TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, branch_id TEXT NOT NULL DEFAULT '',
        barcode TEXT, name TEXT NOT NULL DEFAULT '', data TEXT NOT NULL CHECK(json_valid(data)),
        PRIMARY KEY(store_id,kind,id));
      CREATE INDEX IF NOT EXISTS record_search ON records(store_id,kind,name);
      CREATE UNIQUE INDEX IF NOT EXISTS barcode_unique ON records(store_id,barcode) WHERE kind='products' AND barcode IS NOT NULL;
      CREATE INDEX IF NOT EXISTS branch_records ON records(store_id,kind,branch_id);
      CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, store_id TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS operations(store_id TEXT NOT NULL, operation_id TEXT NOT NULL, request_hash TEXT NOT NULL, result TEXT NOT NULL, PRIMARY KEY(store_id,operation_id));
      CREATE TABLE IF NOT EXISTS outbox(sequence INTEGER PRIMARY KEY AUTOINCREMENT, store_id TEXT NOT NULL, operation_id TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL, acknowledged_at TEXT);
      CREATE TABLE IF NOT EXISTS login_attempts(email TEXT PRIMARY KEY, attempts INTEGER NOT NULL, blocked_until INTEGER NOT NULL);
      PRAGMA user_version=1;`);
    this.license = null;
    const saved = this.meta('license');
    if (saved) { try { this.license = this.verifyLicense(JSON.parse(saved)); } catch { /* Renewal remains possible. */ } }
  }
  close() { this.db.close(); }
  meta(key) { return this.db.prepare('SELECT value FROM meta WHERE key=?').get(key)?.value; }
  setMeta(key, value) { this.db.prepare('INSERT OR REPLACE INTO meta VALUES(?,?)').run(key, value); }
  transaction(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); this.db.exec('COMMIT'); return result; }
    catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  verifyLicense(envelope) {
    if (!envelope || typeof envelope.payload !== 'string' || envelope.payload.length > 100000 || typeof envelope.signature !== 'string') fail('INVALID_LICENSE');
    let payload;
    try { payload = JSON.parse(decodeUrl(envelope.payload).toString('utf8')); } catch { fail('INVALID_LICENSE'); }
    const key = this.keys[payload.keyId];
    if (!key || !verify(null, Buffer.from(envelope.payload), key, decodeUrl(envelope.signature))) fail('INVALID_LICENSE_SIGNATURE');
    if (payload.version !== 1 || !/^[a-f0-9]{24}$/.test(payload.storeId) || payload.store?.id !== payload.storeId) fail('INVALID_LICENSE_STORE');
    if (!Array.isArray(payload.deviceIds) || !payload.deviceIds.includes(this.deviceId) || payload.deviceIds.length > payload.deviceLimit) fail('DEVICE_NOT_LICENSED');
    if (!Number.isFinite(Date.parse(payload.issuedAt)) || Date.parse(payload.issuedAt) > Date.now() + 300000) fail('INVALID_LICENSE_DATE');
    if (payload.expiresAt !== null && (!Number.isFinite(Date.parse(payload.expiresAt)) || Date.parse(payload.expiresAt) <= Date.now())) fail('LICENSE_EXPIRED', 403);
    if (payload.owner || payload.password || payload.passwordHash) fail('LICENSE_CONTAINS_CREDENTIALS');
    return payload;
  }
  activate(envelope) {
    const license = this.verifyLicense(envelope);
    const storeId = this.meta('store_id');
    if (storeId && storeId !== license.storeId) fail('CROSS_STORE_ACTIVATION', 403);
    const previous = this.meta('license');
    if (previous) {
      const old = JSON.parse(decodeUrl(JSON.parse(previous).payload).toString());
      if (Date.parse(license.issuedAt) < Date.parse(old.issuedAt)) fail('LICENSE_ROLLBACK');
    }
    this.transaction(() => {
      this.setMeta('store_id', license.storeId);
      this.setMeta('license', JSON.stringify(envelope));
      this.setMeta('last_clock', String(Date.now()));
      this.put(license.storeId, 'settings', { ...license.store, _id: 'store' });
      this.db.exec('DELETE FROM sessions');
    });
    this.license = license;
    return { storeId: license.storeId, deviceId: this.deviceId };
  }
  assertLicense() {
    if (!this.license) fail('ACTIVATION_REQUIRED', 401);
    const last = Number(this.meta('last_clock') || 0);
    if (Date.now() + 300000 < last) fail('CLOCK_ROLLBACK', 403);
    if (this.license.expiresAt && Date.parse(this.license.expiresAt) <= Date.now()) fail('LICENSE_EXPIRED', 403);
    if (Date.now() > last) this.setMeta('last_clock', String(Date.now()));
  }
  setupAdministrator(body) {
    this.assertLicense();
    const email = String(body.email || '').trim().toLowerCase();
    if (!email.includes('@') || !body.name?.trim() || typeof body.password !== 'string' || body.password.length < 12) fail('INVALID_ADMIN_SETUP');
    const passwordHash = bcrypt.hashSync(body.password, 12);
    return this.transaction(() => {
      const existing = this.db.prepare("SELECT id FROM records WHERE store_id=? AND kind='users' LIMIT 1").get(this.license.storeId);
      if (existing) fail('ADMIN_ALREADY_CONFIGURED', 409);
      const user = this.put(this.license.storeId, 'users', { _id: randomUUID(), email, name: body.name.trim(), passwordHash, role: 'owner', status: 'active' });
      return this.publicUser(user);
    });
  }
  get(store, kind, id) {
    const row = this.db.prepare('SELECT data FROM records WHERE store_id=? AND kind=? AND id=?').get(store, kind, id);
    return row ? JSON.parse(row.data) : null;
  }
  put(store, kind, record) {
    const id = record._id || randomUUID();
    const data = { ...record, _id: id, id, storeId: store, updatedAt: now(), createdAt: record.createdAt || now() };
    this.db.prepare(`INSERT INTO records VALUES(?,?,?,?,?,?,?) ON CONFLICT(store_id,kind,id) DO UPDATE SET
      branch_id=excluded.branch_id, barcode=excluded.barcode, name=excluded.name, data=excluded.data`)
      .run(store, kind, id, data.branchId || '', kind === 'products' && data.isActive !== false ? data.barcode || null : null, data.nameAr || data.name || '', JSON.stringify(data));
    return data;
  }
  list(store, kind, query = new URLSearchParams(), branch = '') {
    let sql = 'SELECT data FROM records WHERE store_id=? AND kind=?';
    const args = [store, kind];
    if (branch) { sql += ' AND branch_id=?'; args.push(branch); }
    if (query.get('barcode')) { sql += ' AND barcode=?'; args.push(query.get('barcode')); }
    if (query.get('q')) { sql += ' AND (name LIKE ? ESCAPE \'\\\' OR barcode=?)'; args.push(`%${query.get('q').replace(/[\\%_]/g, '\\$&')}%`, query.get('q')); }
    sql += ' ORDER BY name,id LIMIT ? OFFSET ?';
    const limit = Math.min(10000, Math.max(1, Number(query.get('limit')) || 10000));
    const page = Math.max(1, Number(query.get('page')) || 1);
    args.push(Math.floor(limit), Math.floor((page - 1) * limit));
    return this.db.prepare(sql).all(...args).map(row => JSON.parse(row.data));
  }
  login(body) {
    this.assertLicense();
    const email = String(body.email || '').toLowerCase().trim();
    const attempt = this.db.prepare('SELECT * FROM login_attempts WHERE email=?').get(email);
    if (attempt?.blocked_until > Date.now()) fail('LOGIN_RATE_LIMIT', 429);
    const store = this.license.storeId;
    const row = this.db.prepare("SELECT data FROM records WHERE store_id=? AND kind='users' AND json_extract(data,'$.email')=?").get(store, email);
    const user = row && JSON.parse(row.data);
    if (!user || user.status !== 'active' || !bcrypt.compareSync(String(body.password || ''), user.passwordHash)) {
      const count = (attempt?.attempts || 0) + 1;
      this.db.prepare('INSERT OR REPLACE INTO login_attempts VALUES(?,?,?)').run(email, count, count >= 5 ? Date.now() + 300000 : 0);
      fail('INVALID_CREDENTIALS', 401);
    }
    this.db.prepare('DELETE FROM login_attempts WHERE email=?').run(email);
    const token = randomBytes(32).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    this.db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(hash(token), user._id, store, Date.now() + 12 * 3600000);
    return { token, storeId: store, user: this.publicUser(user), store: { ...this.get(store, 'settings', 'store'), id: store, status: 'active', expiresAt: this.license.expiresAt || '9999-12-31' } };
  }
  publicUser(user) { const { passwordHash, password, ...safe } = user; return safe; }
  authenticate(token) {
    this.assertLicense();
    const session = this.db.prepare('SELECT * FROM sessions WHERE token_hash=? AND expires>?').get(hash(token || ''), Date.now());
    if (!session || session.store_id !== this.license.storeId) fail('UNAUTHORIZED', 401);
    const user = this.get(session.store_id, 'users', session.user_id);
    if (!user || user.status !== 'active') fail('UNAUTHORIZED', 401);
    return user;
  }
  permission(user, operation) { if (!canPerform(user.role, operation)) fail('FORBIDDEN', 403); }
  branch(user, requested) {
    if (user.branchId && requested && requested !== user.branchId) fail('BRANCH_FORBIDDEN', 403);
    const id = user.branchId || requested || '';
    if (id && !this.get(user.storeId, 'branches', id)) fail('BRANCH_NOT_FOUND');
    return id;
  }
  event(store, operationId, kind, payload) {
    this.db.prepare('INSERT INTO outbox(store_id,operation_id,kind,payload,created_at) VALUES(?,?,?,?,?)').run(store, operationId, kind, JSON.stringify(payload), now());
  }
  importProducts(user, body) {
    this.permission(user, 'products:create');
    this.permission(user, 'inventory:adjust');
    if (body.updateExisting) this.permission(user, 'products:update');
    if (!Array.isArray(body.products) || !body.products.length || body.products.length > 10000) fail('INVALID_IMPORT_SIZE');
    if (!/^[a-zA-Z0-9-]{16,128}$/.test(body.operationId || '')) fail('IDEMPOTENCY_KEY_REQUIRED');
    return this.transaction(() => {
      const digest = hash('product-import:' + JSON.stringify(body));
      const old = this.db.prepare('SELECT * FROM operations WHERE store_id=? AND operation_id=?').get(user.storeId, body.operationId);
      if (old) { if (old.request_hash !== digest) fail('IDEMPOTENCY_CONFLICT', 409); return JSON.parse(old.result); }
      const indexes = { barcode: new Map(), sku: new Map(), nameAr: new Map() };
      const index = product => {
        for (const field of Object.keys(indexes)) if (product[field]) {
          const map = indexes[field], ids = map.get(product[field]) || new Set();
          ids.add(product.id); map.set(product[field], ids);
        }
      };
      for (const row of this.db.prepare("SELECT data FROM records WHERE store_id=? AND kind='products'").all(user.storeId)) {
        const product = JSON.parse(row.data); if (product.isActive !== false) index(product);
      }
      const result = { added: 0, updated: 0, skipped: 0, errors: [] }, touched = new Set();
      for (const input of body.products) {
        if (!input || typeof input !== 'object' || Array.isArray(input)) fail('INVALID_PRODUCT');
        const patch = {};
        for (const field of ['nameAr','nameEn','barcode','sku','category','unit']) if (input[field] !== undefined) {
          if (typeof input[field] !== 'string' || input[field].length > 500) fail('INVALID_PRODUCT_TEXT');
          patch[field] = input[field].trim();
        }
        if (!patch.nameAr) fail('PRODUCT_NAME_REQUIRED');
        for (const field of ['sellPrice','costPrice','stock','minStock']) if (input[field] !== undefined) patch[field] = finite(input[field]);
        if (patch.sellPrice === undefined) fail('PRODUCT_PRICE_REQUIRED');
        const field = patch.barcode ? 'barcode' : patch.sku ? 'sku' : 'nameAr';
        const matches = indexes[field].get(patch[field]);
        if (matches?.size > 1) fail('AMBIGUOUS_IMPORT_PRODUCT');
        const id = matches?.values().next().value;
        if (id && touched.has(id)) fail('DUPLICATE_IMPORT_PRODUCT');
        if (id && !body.updateExisting) { result.skipped++; touched.add(id); continue; }
        const previous = id ? this.get(user.storeId, 'products', id) : { stock: 0, isActive: true };
        const product = this.put(user.storeId, 'products', { ...previous, ...patch });
        touched.add(product.id); index(product);
        result[id ? 'updated' : 'added']++;
        this.event(user.storeId, randomUUID(), 'import_product', product);
      }
      this.db.prepare('INSERT INTO operations VALUES(?,?,?,?)').run(user.storeId, body.operationId, digest, JSON.stringify(result));
      return result;
    });
  }
  sale(user, body) {
    this.permission(user, 'sales:create');
    if (!/^[a-zA-Z0-9-]{16,128}$/.test(body.operationId || '')) fail('IDEMPOTENCY_KEY_REQUIRED');
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 1000) fail('INVALID_ITEMS');
    if (!['cash', 'card', 'cliq', 'credit'].includes(body.payMethod)) fail('INVALID_PAYMENT');
    if (body.giftCardCode || body.couponCode || body.splitPayments || body.loyaltyPointsRedeemed || body.loyaltyPointsEarned) fail('PAYMENT_FEATURE_NOT_IMPLEMENTED', 501);
    finite(body.invoiceDiscountPct ?? 0, 0, 100);
    const branchId = this.branch(user, body.branchId);
    return this.transaction(() => {
      const digest = hash(JSON.stringify(body));
      const old = this.db.prepare('SELECT * FROM operations WHERE store_id=? AND operation_id=?').get(user.storeId, body.operationId);
      if (old) { if (old.request_hash !== digest) fail('IDEMPOTENCY_CONFLICT', 409); return JSON.parse(old.result); }
      const items = body.items.map(item => {
        finite(item.qty, 0.001); finite(item.unitPrice); finite(item.discount ?? 0, 0, 100); finite(item.taxRate ?? 0, 0, 100);
        if (isManualProductId(item.productId)) {
          if (typeof item.nameAr !== 'string' || !item.nameAr.trim() || item.nameAr.length > 500) fail('PRODUCT_NAME_REQUIRED');
          return { productId: item.productId, nameAr: item.nameAr.trim(), qty: item.qty, unitPrice: item.unitPrice,
            discount: item.discount ?? 0, taxRate: item.taxRate ?? 0, costPrice: null, inventoryTracked: false,
            total: round(item.qty * item.unitPrice * (1 - (item.discount || 0) / 100)) };
        }
        const product = this.get(user.storeId, 'products', item.productId);
        if (!product || product.isActive === false) fail('PRODUCT_NOT_FOUND');
        if (branchId && product.branchId && product.branchId !== branchId) fail('BRANCH_FORBIDDEN', 403);
        const stock = round(product.stock - item.qty);
        if (stock < 0 && !product.allowNegativeStock) fail('INSUFFICIENT_STOCK');
        this.put(user.storeId, 'products', { ...product, stock });
        return { productId: product._id, nameAr: product.nameAr, qty: item.qty, unitPrice: item.unitPrice, discount: item.discount ?? 0, taxRate: item.taxRate ?? 0,
          costPrice: product.costPrice || 0, total: round(item.qty * item.unitPrice * (1 - (item.discount || 0) / 100)) };
      });
      // The production sales route defaults missing item tax rates to zero.
      const totals = recalculateSale(items, body.invoiceDiscountPct || 0, 0);
      if (!Number.isFinite(totals.total) || totals.total < 0 || totals.total > 1e9) fail('INVALID_TOTAL');
      if (body.payMethod === 'cash' && finite(body.cashIn ?? totals.total) < totals.total) fail('INSUFFICIENT_PAYMENT');
      let customer;
      if (body.customerId) { customer = this.get(user.storeId, 'customers', body.customerId); if (!customer) fail('CUSTOMER_NOT_FOUND'); }
      if (body.payMethod === 'credit' && !customer) fail('CREDIT_CUSTOMER_REQUIRED');
      if (customer) this.put(user.storeId, 'customers', { ...customer, totalPurchases: round((customer.totalPurchases || 0) + totals.total), debt: round((customer.debt || 0) + (body.payMethod === 'credit' ? totals.total : 0)) });
      const sale = this.put(user.storeId, 'sales', { _id: randomUUID(), invoiceNo: `OFF-${this.deviceId}-${randomUUID()}`, branchId, items,
        ...totals, discountAmt: round(totals.itemDiscountAmt + totals.invoiceDiscountAmt), payMethod: body.payMethod,
        cashIn: body.payMethod === 'cash' ? body.cashIn ?? totals.total : undefined,
        change: body.payMethod === 'cash' ? round((body.cashIn ?? totals.total) - totals.total) : 0,
        customerId: body.customerId, customerName: customer?.name || 'عميل نقدي', cashierId: user._id, cashier: user.name, status: 'completed', operationId: body.operationId });
      this.event(user.storeId, body.operationId, 'create_sale', sale);
      this.db.prepare('INSERT INTO operations VALUES(?,?,?,?)').run(user.storeId, body.operationId, digest, JSON.stringify(sale));
      return sale;
    });
  }
  backup(user, destination) {
    this.permission(user, 'settings:update');
    // VACUUM INTO creates a consistent snapshot including WAL transactions.
    if (existsSync(destination)) fail('BACKUP_EXISTS');
    this.db.prepare('VACUUM INTO ?').run(destination);
    const checksum = hash(readFileSync(destination));
    writeFileSync(`${destination}.manifest.json`, JSON.stringify({ version: 1, storeId: user.storeId, sha256: checksum, createdAt: now() }), { flag: 'wx' });
    return { sha256: checksum, storeId: user.storeId };
  }
  returnSale(user, body) {
    this.permission(user, 'returns:create');
    if (!body.operationId || !Array.isArray(body.items) || !body.items.length) fail('RETURN_DETAILS_REQUIRED');
    return this.transaction(() => {
      const digest = hash(JSON.stringify(body));
      const previous = this.db.prepare('SELECT * FROM operations WHERE store_id=? AND operation_id=?').get(user.storeId, body.operationId);
      if (previous) { if (previous.request_hash !== digest) fail('IDEMPOTENCY_CONFLICT', 409); return JSON.parse(previous.result); }
      const sale = this.get(user.storeId, 'sales', body.saleId);
      if (!sale || sale.status !== 'completed') fail('SALE_NOT_RETURNABLE');
      this.branch(user, sale.branchId);
      const returned = { ...(sale.returnedQuantities || {}) };
      const items = [];
      let amount = 0;
      const afterItems = sale.subtotal - sale.itemDiscountAmt;
      const invoiceFactor = afterItems > 0 ? (afterItems - sale.invoiceDiscountAmt) / afterItems : 0;
      for (const requested of body.items) {
        let remaining = finite(requested.qty, 0.001);
        for (let index = 0; index < sale.items.length && remaining > 0; index++) {
          const line = sale.items[index];
          if (line.productId !== requested.productId) continue;
          const available = round(line.qty - (returned[index] || 0));
          const qty = Math.min(remaining, available);
          if (qty <= 0) continue;
          const refund = qty * line.unitPrice * (1 - line.discount / 100) * invoiceFactor * (1 + line.taxRate / 100);
          amount += refund;
          returned[index] = round((returned[index] || 0) + qty);
          remaining = round(remaining - qty);
          items.push({ productId: line.productId, nameAr: line.nameAr, qty, unitPrice: line.unitPrice, total: round(refund), saleLine: index });
          const product = this.get(user.storeId, 'products', line.productId);
          if (!product && !isManualProductId(line.productId)) fail('PRODUCT_NOT_FOUND');
          if (product && body.restoreStock !== false) this.put(user.storeId, 'products', { ...product, stock: round(product.stock + qty) });
        }
        if (remaining > 0) fail('RETURN_EXCEEDS_SOLD_QUANTITY');
      }
      const full = sale.items.every((line, index) => (returned[index] || 0) === line.qty);
      const outstanding = round(sale.total - (sale.refundedAmount || 0));
      amount = full ? outstanding : Math.min(round(amount), outstanding);
      if (sale.customerId) {
        const customer = this.get(user.storeId, 'customers', sale.customerId);
        if (!customer) fail('CUSTOMER_NOT_FOUND');
        if (sale.payMethod === 'credit' && (customer.debt || 0) < amount) fail('CREDIT_REFUND_REQUIRES_SETTLEMENT');
        this.put(user.storeId, 'customers', { ...customer, totalPurchases: round((customer.totalPurchases || 0) - amount),
          debt: round((customer.debt || 0) - (sale.payMethod === 'credit' ? amount : 0)) });
      }
      this.put(user.storeId, 'sales', { ...sale, returnedQuantities: returned, refundedAmount: round((sale.refundedAmount || 0) + amount), status: full ? 'refunded' : 'completed' });
      const result = this.put(user.storeId, 'returns', { saleId: sale.id, inv: sale.invoiceNo, cust: sale.customerName, amount, items,
        branchId: sale.branchId, reason: String(body.reason || ''), status: 'مكتمل', stockRestored: body.restoreStock !== false, processedBy: user.id });
      this.event(user.storeId, body.operationId, 'create_return', result);
      this.db.prepare('INSERT INTO operations VALUES(?,?,?,?)').run(user.storeId, body.operationId, digest, JSON.stringify(result));
      return result;
    });
  }
  validateBackup(user, source) {
    this.permission(user, 'settings:update');
    const manifest = JSON.parse(readFileSync(`${source}.manifest.json`, 'utf8'));
    if (manifest.version !== 1 || manifest.storeId !== user.storeId) fail('CROSS_STORE_BACKUP', 403);
    if (hash(readFileSync(source)) !== manifest.sha256) fail('BACKUP_CHECKSUM_MISMATCH');
    const database = new DatabaseSync(source, { readOnly: true });
    try {
      if (database.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') fail('BACKUP_CORRUPT');
      if (database.prepare("SELECT value FROM meta WHERE key='store_id'").get()?.value !== user.storeId) fail('CROSS_STORE_BACKUP', 403);
      if (database.prepare('PRAGMA user_version').get().user_version !== 1) fail('BACKUP_VERSION_UNSUPPORTED');
    } finally { database.close(); }
    return manifest;
  }
  restore(user, source) {
    this.validateBackup(user, source);
    // Preserve this device's signed activation and clock; backups may originate from a replaced device.
    this.backup(user, join(this.directory, `before-restore-${Date.now()}.sqlite`));
    this.db.prepare('ATTACH DATABASE ? AS restore_source').run(source);
    try {
      this.transaction(() => {
        for (const table of ['records', 'operations', 'outbox']) {
          this.db.prepare(`DELETE FROM ${table} WHERE store_id=?`).run(user.storeId);
          this.db.prepare(`INSERT INTO ${table} SELECT * FROM restore_source.${table} WHERE store_id=?`).run(user.storeId);
        }
        this.db.exec('DELETE FROM sessions; DELETE FROM login_attempts;');
      });
    } finally { this.db.exec('DETACH DATABASE restore_source'); }
    return { restored: true, storeId: user.storeId, loginRequired: true };
  }
  request({ path, method = 'GET', body = {}, token = '' }) {
    const url = new URL(path, 'https://offline.invalid');
    const parts = url.pathname.split('/').filter(Boolean);
    if (method === 'GET' && url.pathname === '/offline/status') return { deviceId: this.deviceId, activated: !!this.license, storeId: this.meta('store_id') || null,
      adminConfigured: !!this.db.prepare("SELECT id FROM records WHERE kind='users' LIMIT 1").get() };
    if (method === 'GET' && url.pathname === '/offline/activation-request') return { version: 1, deviceId: this.deviceId, storeId: this.meta('store_id') || null, platform: process.platform, createdAt: now() };
    if (method === 'POST' && url.pathname === '/offline/activate') return this.activate(body);
    if (method === 'POST' && url.pathname === '/offline/setup') return this.setupAdministrator(body);
    if (method === 'POST' && url.pathname === '/auth/login') return this.login(body);
    const user = this.authenticate(token);
    const store = user.storeId;
    if (body.storeId && body.storeId !== store) fail('CROSS_STORE_REQUEST', 403);
    const moduleName = { 'purchase-orders': 'purchaseOrders', 'gift-cards': 'loyalty' }[parts[0]] || parts[0];
    if (this.license.store.sidebarFeatures?.[moduleName] === false) fail('MODULE_NOT_LICENSED', 403);
    if (url.pathname === '/auth/me' && method === 'GET') return { user: this.publicUser(user), store: this.get(store, 'settings', 'store'), storeId: store };
    if (url.pathname === '/offline/info' && method === 'GET') {
      this.permission(user, 'settings:update');
      return { deviceId: this.deviceId, storeId: store, expiresAt: this.license.expiresAt, deviceIds: this.license.deviceIds,
        deviceLimit: this.license.deviceLimit,
        databaseBytes: this.db.prepare('PRAGMA page_count').get().page_count * this.db.prepare('PRAGMA page_size').get().page_size,
        pendingOperations: this.db.prepare('SELECT count(*) AS n FROM outbox WHERE store_id=? AND acknowledged_at IS NULL').get(store).n };
    }
    if (url.pathname === '/auth/logout' && method === 'POST') { this.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(token)); return { success: true }; }
    if (url.pathname === '/sales' && method === 'POST') return this.sale(user, body);
    if (url.pathname === '/products/bulk-import' && method === 'POST') return this.importProducts(user, body);
    if (url.pathname === '/returns' && method === 'POST') return this.returnSale(user, body);
    if (parts[0] === 'products' && parts[1] === 'barcode' && parts.length === 3 && method === 'GET') {
      this.permission(user, 'products:read');
      const row = this.db.prepare("SELECT data FROM records WHERE store_id=? AND kind='products' AND barcode=?").get(store, decodeURIComponent(parts[2]));
      if (!row) fail('PRODUCT_NOT_FOUND', 404);
      return JSON.parse(row.data);
    }
    if (parts[0] === 'products' && parts.length === 2 && method === 'DELETE') {
      this.permission(user, 'products:delete');
      const product = this.get(store, 'products', parts[1]);
      if (!product) fail('PRODUCT_NOT_FOUND', 404);
      return this.transaction(() => {
        this.put(store, 'products', { ...product, isActive: false });
        this.event(store, randomUUID(), 'delete_product', { id: product.id });
        return { success: true };
      });
    }
    if (parts[0] === 'products' && parts[2] === 'stock' && method === 'PATCH') {
      this.permission(user, 'inventory:adjust');
      finite(body.qty);
      if (!['set','add','remove'].includes(body.type)) fail('INVALID_ADJUSTMENT');
      return this.transaction(() => {
        const product = this.get(store, 'products', parts[1]);
        if (!product) fail('PRODUCT_NOT_FOUND');
        const stock = round(body.type === 'set' ? body.qty : product.stock + (body.type === 'remove' ? -body.qty : body.qty));
        if (stock < 0 && !product.allowNegativeStock) fail('INSUFFICIENT_STOCK');
        this.put(store, 'products', { ...product, stock });
        this.event(store, randomUUID(), 'inventory_movement', { productId: product.id, before: product.stock, stock, userId: user.id });
        return { stock, productId: product.id };
      });
    }
    if (url.pathname === '/inventory' && method === 'GET') {
      this.permission(user, 'inventory:read');
      let sql = "SELECT data FROM records WHERE store_id=? AND kind='products'";
      if (url.searchParams.get('lowStock') === 'true') sql += " AND json_extract(data,'$.stock') <= COALESCE(json_extract(data,'$.minStock'),0)";
      return this.db.prepare(sql + ' LIMIT 200').all(store).map(row => JSON.parse(row.data));
    }
    if (url.pathname === '/inventory/count' && method === 'POST') {
      this.permission(user, 'inventory:adjust');
      if (!Array.isArray(body.counts) || body.counts.length > 5000) fail('INVALID_COUNTS');
      return this.transaction(() => {
        const products = body.counts.map(item => {
          finite(item.actualQty);
          const product = this.get(store, 'products', item.productId);
          if (!product) fail('PRODUCT_NOT_FOUND');
          return this.put(store, 'products', { ...product, stock: item.actualQty });
        });
        this.event(store, randomUUID(), 'inventory_count', products);
        return { updated: products.length, products };
      });
    }
    if ((url.pathname === '/sales/stats' || url.pathname === '/reports/summary') && method === 'GET') {
      this.permission(user, url.pathname === '/sales/stats' ? 'sales:read' : 'reports:read');
      const branch = this.branch(user, url.searchParams.get('branchId'));
      const since = new Date(); since.setHours(0,0,0,0);
      const month = new Date(since.getFullYear(), since.getMonth(), 1).toISOString();
      const aggregate = from => this.db.prepare(`SELECT COUNT(*) AS count, COALESCE(ROUND(SUM(json_extract(data,'$.total')-COALESCE(json_extract(data,'$.refundedAmount'),0)),3),0) AS total
        FROM records WHERE store_id=? AND kind='sales' AND json_extract(data,'$.status')='completed'
        AND json_extract(data,'$.createdAt')>=? AND (?='' OR branch_id=?)`).get(store, from, branch, branch);
      const count = kind => this.db.prepare('SELECT count(*) AS count FROM records WHERE store_id=? AND kind=?').get(store, kind).count;
      const monthExpenses = this.db.prepare(`SELECT COALESCE(ROUND(SUM(json_extract(data,'$.amount')),3),0) AS amount FROM records
        WHERE store_id=? AND kind='expenses' AND json_extract(data,'$.createdAt')>=? AND (?='' OR branch_id=?)`).get(store, month, branch, branch).amount;
      const lowStock = this.db.prepare("SELECT count(*) AS count FROM records WHERE store_id=? AND kind='products' AND json_extract(data,'$.stock')<=COALESCE(json_extract(data,'$.minStock'),0)").get(store).count;
      return { today: aggregate(since.toISOString()), month: aggregate(month), totalSales: aggregate('').count,
        totalProducts: count('products'), totalCustomers: count('customers'), monthExpenses, lowStock };
    }
    if (url.pathname === '/offline/outbox' && method === 'GET') {
      this.permission(user, 'settings:update');
      return this.db.prepare('SELECT * FROM outbox WHERE store_id=? AND acknowledged_at IS NULL ORDER BY sequence LIMIT 500').all(store);
    }
    if (url.pathname === '/settings' && method === 'GET') { this.permission(user, 'settings:read'); return this.get(store, 'settings', 'store'); }
    if (url.pathname === '/settings' && method === 'PUT') {
      this.permission(user, 'settings:update');
      const allowed = ['nameAr','nameEn','phone','city','vatRate','currency','language','logoUrl','receiptLogoUrl'];
      const patch = Object.fromEntries(Object.entries(body).filter(([key]) => allowed.includes(key)));
      if ('vatRate' in patch) finite(patch.vatRate, 0, 1);
      return this.transaction(() => this.put(store, 'settings', { ...this.get(store, 'settings', 'store'), ...patch }));
    }
    const kind = parts[0];
    const basic = ['products', 'customers', 'suppliers', 'branches', 'expenses', 'users'];
    if (method === 'GET' && (basic.includes(kind) || ['sales','returns'].includes(kind)) && parts.length <= 2) {
      this.permission(user, `${kind}:read`);
      const branch = ['sales', 'expenses', 'returns'].includes(kind) ? this.branch(user, url.searchParams.get('branchId')) : '';
      let records = parts[1] ? [this.get(store, kind, parts[1])].filter(Boolean) : this.list(store, kind, url.searchParams, branch);
      if (kind === 'products') records = records.filter(record => record.isActive !== false && (!url.searchParams.get('category') || url.searchParams.get('category') === 'الكل' || record.category === url.searchParams.get('category')));
      if (branch) records = records.filter(record => record.branchId === branch);
      if (kind === 'users') records = records.map(record => this.publicUser(record));
      if (parts[1] && !records.length) fail('NOT_FOUND', 404);
      return parts[1] ? records[0] : records;
    }
    if (basic.includes(kind) && ((method === 'POST' && parts.length === 1) || (method === 'PUT' && parts.length === 2))) {
      this.permission(user, `${kind}:${method === 'POST' ? 'create' : 'update'}`);
      if (kind === 'users' && user.role !== 'owner') fail('FORBIDDEN', 403);
      return this.transaction(() => {
        const existing = parts[1] ? this.get(store, kind, parts[1]) : null;
        if (parts[1] && !existing) fail('NOT_FOUND', 404);
        const fields = {
          products: ['nameAr','nameEn','barcode','sku','sellPrice','costPrice','stock','minStock','category','unit','imageUrl','allowNegativeStock'],
          customers: ['name','phone','email','address'], suppliers: ['name','phone','email','address','company'],
          branches: ['name','nameAr','address','phone'], expenses: ['title','category','amount','date','notes','payMethod'],
          users: ['name','email','role','status','branchId'],
        }[kind];
        const patch = Object.fromEntries(Object.entries(body).filter(([key]) => fields.includes(key)));
        const record = { ...existing, ...patch, _id: existing?._id || randomUUID() };
        if (!(record.nameAr || record.name || record.title)?.trim()) fail('NAME_REQUIRED');
        if (kind === 'products') {
          finite(record.sellPrice); finite(record.costPrice ?? 0); finite(record.stock ?? 0, record.allowNegativeStock ? -1e9 : 0);
          record.stock ??= 0; record.isActive = true;
          if (existing && patch.stock !== undefined && patch.stock !== existing.stock) this.permission(user, 'inventory:adjust');
        }
        if (kind === 'expenses') { finite(record.amount, 0.001); record.branchId = this.branch(user, body.branchId); }
        if (kind === 'users') {
          if (!['owner','manager','cashier','inventory','accountant'].includes(record.role)) fail('INVALID_ROLE');
          record.email = String(record.email || '').trim().toLowerCase();
          if (!record.email.includes('@')) fail('INVALID_EMAIL');
          const duplicate = this.db.prepare("SELECT id FROM records WHERE store_id=? AND kind='users' AND json_extract(data,'$.email')=? AND id<>?").get(store, record.email, record._id);
          if (duplicate) fail('DUPLICATE_EMAIL', 409);
          if (record._id === user._id && (record.role !== 'owner' || record.status === 'suspended')) fail('CANNOT_DISABLE_SELF');
          if (body.password || !existing) {
            if (typeof body.password !== 'string' || body.password.length < 10) fail('PASSWORD_TOO_SHORT');
            record.passwordHash = bcrypt.hashSync(body.password, 12);
          }
          record.status ??= 'active';
          if (record.branchId) this.branch({ ...user, branchId: '' }, record.branchId);
        }
        const saved = this.put(store, kind, record);
        if (kind === 'users') this.db.prepare('DELETE FROM sessions WHERE store_id=? AND user_id=?').run(store, saved._id);
        this.event(store, randomUUID(), `${method === 'POST' ? 'create' : 'update'}_${kind}`, kind === 'users' ? this.publicUser(saved) : saved);
        return kind === 'users' ? this.publicUser(saved) : saved;
      });
    }
    // An unimplemented endpoint is never represented as a successful empty response.
    fail(`OFFLINE_ENDPOINT_NOT_IMPLEMENTED:${method}:${url.pathname}`, 501);
  }
}
module.exports = { OfflineEngine };
