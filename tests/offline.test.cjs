const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { generateKeyPairSync, sign, randomUUID } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { OfflineEngine } = require('../offline/engine.cjs');
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const passwordHash = bcrypt.hashSync('test-password-123', 4);
function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'sowwan-test-'));
  const engine = new OfflineEngine(directory, { test: publicKey });
  t.after(() => { engine.close(); rmSync(directory, { recursive: true, force: true }); });
  const payload = { version: 1, keyId: 'test', storeId: '1234567890abcdef12345678', issuedAt: new Date().toISOString(), expiresAt: null,
    deviceIds: [engine.deviceId], deviceLimit: 1, store: { id: '1234567890abcdef12345678', nameAr: 'اختبار' } };
  const license = data => {
    const encoded = Buffer.from(JSON.stringify(data)).toString('base64url');
    return { payload: encoded, signature: sign(null, Buffer.from(encoded), privateKey).toString('base64url') };
  };
  engine.activate(license(payload));
  engine.setupAdministrator({ email: 'owner@test.local', name: 'Owner', password: 'test-password-123' });
  const { token } = engine.login({ email: 'owner@test.local', password: 'test-password-123' });
  const request = (path, method = 'GET', body = {}) => engine.request({ path, method, body, token });
  const product = request('/products', 'POST', { nameAr: 'قهوة', sellPrice: 1.125, stock: 10, barcode: '123' });
  const sale = { operationId: randomUUID(), items: [{ productId: product.id, qty: 2, unitPrice: 1.125, discount: 0, taxRate: 16 }], payMethod: 'cash', cashIn: 5 };
  return { engine, request, product, sale, payload, license, directory, token };
}
test('first activation and authentication require no network', t => {
  const { engine, request } = fixture(t);
  assert.equal(request('/products')[0].nameAr, 'قهوة');
  assert.throws(() => engine.login({ email: 'owner@test.local', password: 'bad' }), /INVALID_CREDENTIALS/);
});
test('sales use production rounding, durable stock and idempotent retries', t => {
  const { request, sale, product } = fixture(t);
  const result = request('/sales', 'POST', sale);
  assert.equal(result.total, 2.61);
  assert.equal(result.change, 2.39);
  assert.equal(request('/sales', 'POST', sale).id, result.id);
  assert.equal(request(`/products/${product.id}`).stock, 8);
  assert.equal(request('/offline/outbox').filter(e => e.kind === 'create_sale').length, 1);
  assert.throws(() => request('/sales', 'POST', { ...sale, cashIn: 10 }), /IDEMPOTENCY_CONFLICT/);
});
test('insufficient stock rolls back all lines, sale and outbox', t => {
  const { request, sale, product } = fixture(t);
  sale.items.push({ ...sale.items[0], qty: 100 });
  assert.throws(() => request('/sales', 'POST', sale), /INSUFFICIENT_STOCK/);
  assert.equal(request(`/products/${product.id}`).stock, 10);
  assert.equal(request('/sales').length, 0);
  assert.equal(request('/offline/outbox').filter(e => e.kind === 'create_sale').length, 0);
});
test('duplicate product lines cannot oversell', t => {
  const { request, sale, product } = fixture(t);
  sale.items = [ { ...sale.items[0], qty: 6 }, { ...sale.items[0], qty: 6 } ];
  assert.throws(() => request('/sales', 'POST', sale), /INSUFFICIENT_STOCK/);
  assert.equal(request(`/products/${product.id}`).stock, 10);
});
test('rejects NaN, negative quantities, excessive discounts and payment shortage', t => {
  const { request, sale, product } = fixture(t);
  for (const bad of [{ qty: -1 }, { qty: NaN }, { unitPrice: Infinity }, { discount: 101 }, { taxRate: -1 }]) {
    assert.throws(() => request('/sales', 'POST', { ...sale, items: [{ ...sale.items[0], ...bad }] }), /INVALID_NUMBER/);
  }
  assert.throws(() => request('/sales', 'POST', { ...sale, cashIn: 0 }), /INSUFFICIENT_PAYMENT/);
  assert.equal(request(`/products/${product.id}`).stock, 10);
});
test('license tampering, device mismatch, expiration and cross-store renewal rejected', t => {
  const { engine, license, payload } = fixture(t);
  const valid = license(payload);
  assert.throws(() => engine.activate({ ...valid, payload: valid.payload + 'A' }), /INVALID_LICENSE/);
  assert.throws(() => engine.activate(license({ ...payload, deviceIds: [randomUUID()] })), /DEVICE_NOT_LICENSED/);
  assert.throws(() => engine.activate(license({ ...payload, expiresAt: '2020-01-01' })), /LICENSE_EXPIRED/);
  const storeId = 'abcdef1234567890abcdef12';
  assert.throws(() => engine.activate(license({ ...payload, storeId, store: { id: storeId } })), /CROSS_STORE_ACTIVATION/);
});
test('same-store renewal preserves inventory and users', t => {
  const { engine, license, payload, product } = fixture(t);
  engine.activate(license({ ...payload, issuedAt: new Date().toISOString() }));
  const login = engine.login({ email: 'owner@test.local', password: 'test-password-123' });
  assert.equal(engine.request({ path: `/products/${product.id}`, token: login.token }).stock, 10);
});
test('cashier permissions and store isolation are enforced by local service', t => {
  const { engine, request } = fixture(t);
  request('/users', 'POST', { name: 'Cashier', email: 'cashier@test.local', password: 'cashier-password', role: 'cashier' });
  const { token } = engine.login({ email: 'cashier@test.local', password: 'cashier-password' });
  assert.throws(() => engine.request({ path: '/products', method: 'POST', token, body: { nameAr: 'x', sellPrice: 1 } }), /FORBIDDEN/);
  assert.throws(() => request('/customers', 'POST', { name: 'x', storeId: 'foreign' }), /CROSS_STORE_REQUEST/);
  assert.equal(JSON.stringify(request('/users')).includes(passwordHash), false);
});
test('backup verifies integrity and store; corruption is rejected', t => {
  const { engine, token, directory } = fixture(t);
  const file = join(directory, 'backup.sqlite');
  const user = engine.authenticate(token);
  engine.backup(user, file);
  assert.equal(engine.validateBackup(user, file).storeId, user.storeId);
  assert.throws(() => engine.validateBackup({ ...user, storeId: 'foreign' }, file), /CROSS_STORE_BACKUP/);
  writeFileSync(file, 'corrupt');
  assert.throws(() => engine.validateBackup(user, file), /BACKUP_CHECKSUM_MISMATCH/);
});
test('unknown endpoints explicitly fail instead of pretending success', t => {
  const { request } = fixture(t);
  assert.throws(() => request('/unsupported'), /OFFLINE_ENDPOINT_NOT_IMPLEMENTED/);
});
test('database survives reopening after committed sale', t => {
  const { request, sale, directory, product, token } = fixture(t);
  request('/sales', 'POST', sale);
  const second = new OfflineEngine(directory, { test: publicKey });
  try { assert.equal(second.request({ path: `/products/${product.id}`, token }).stock, 8); }
  finally { second.close(); }
});
test('administrator setup cannot overwrite an existing account', t => {
  const { engine } = fixture(t);
  assert.throws(() => engine.setupAdministrator({ name: 'Attacker', email: 'x@y.local', password: 'not-the-password' }), /ADMIN_ALREADY_CONFIGURED/);
});
test('restore rolls data back and invalidates sessions', t => {
  const { engine, token, directory, request, sale, product } = fixture(t);
  const user = engine.authenticate(token);
  const file = join(directory, 'restore.sqlite');
  engine.backup(user, file);
  request('/sales', 'POST', sale);
  engine.restore(user, file);
  assert.throws(() => request('/products'), /UNAUTHORIZED/);
  const login = engine.login({ email: 'owner@test.local', password: 'test-password-123' });
  assert.equal(engine.request({ path: `/products/${product.id}`, token: login.token }).stock, 10);
  assert.equal(engine.request({ path: '/sales', token: login.token }).length, 0);
});
test('inventory count is atomic and barcode lookup uses persisted data', t => {
  const { request, product } = fixture(t);
  assert.equal(request('/products/barcode/123').id, product.id);
  assert.throws(() => request('/inventory/count', 'POST', { counts: [{ productId: product.id, actualQty: 4 }, { productId: 'missing', actualQty: 2 }] }), /PRODUCT_NOT_FOUND/);
  assert.equal(request(`/products/${product.id}`).stock, 10);
});
test('summary reflects committed sales and expenses', t => {
  const { request, sale } = fixture(t);
  request('/sales', 'POST', sale);
  request('/expenses', 'POST', { title: 'Rent', amount: 0.5 });
  const summary = request('/reports/summary');
  assert.equal(summary.today.total, 2.61);
  assert.equal(summary.today.count, 1);
  assert.equal(summary.monthExpenses, 0.5);
});
test('partial and full returns conserve invoice amounts and inventory', t => {
  const { request, sale, product } = fixture(t);
  const sold = request('/sales', 'POST', sale);
  const body = { operationId: randomUUID(), saleId: sold.id, items: [{ productId: product.id, qty: 1 }] };
  const first = request('/returns', 'POST', body);
  assert.equal(first.amount, 1.305);
  assert.equal(request('/returns', 'POST', body).id, first.id);
  assert.equal(request(`/products/${product.id}`).stock, 9);
  assert.equal(request('/reports/summary').today.total, 1.305);
  assert.throws(() => request('/returns', 'POST', { ...body, operationId: randomUUID(), items: [{ productId: product.id, qty: 2 }] }), /RETURN_EXCEEDS/);
  assert.equal(request(`/products/${product.id}`).stock, 9);
  const second = request('/returns', 'POST', { ...body, operationId: randomUUID() });
  assert.equal(first.amount + second.amount, sold.total);
  assert.equal(request(`/products/${product.id}`).stock, 10);
  assert.equal(request('/reports/summary').today.total, 0);
});

test('bulk import preserves omitted costs and stock, retries safely and rolls back invalid batches', t => {
  const { request, product } = fixture(t);
  request(`/products/${product.id}`, 'PUT', { costPrice: 0.75 });
  const body = { operationId: randomUUID(), updateExisting: true, products: [
    { nameAr: 'قهوة جديدة', barcode: '123', sellPrice: 2 },
    { nameAr: 'صنف بدون تكلفة', barcode: '000045', sellPrice: 3, stock: 1.5 },
  ] };
  assert.deepEqual(request('/products/bulk-import', 'POST', body), { added: 1, updated: 1, skipped: 0, errors: [] });
  assert.equal(request(`/products/${product.id}`).costPrice, 0.75);
  assert.equal(request(`/products/${product.id}`).stock, 10);
  assert.equal(request('/products/barcode/000045').costPrice, undefined);
  assert.equal(request('/products/barcode/000045').stock, 1.5);
  assert.equal(request('/products/bulk-import', 'POST', body).added, 1);
  const count = request('/products').length;
  assert.throws(() => request('/products/bulk-import', 'POST', { ...body, operationId: randomUUID(), products: [
    { nameAr: 'مؤقت', barcode: '00999', sellPrice: 2 }, { nameAr: 'خطأ', sellPrice: -1 },
  ] }), /INVALID_NUMBER/);
  assert.equal(request('/products').length, count);
});

test('bulk import supports ten thousand products in a transaction', t => {
  const { request, engine, payload } = fixture(t);
  const products = Array.from({ length: 10000 }, (_, i) => ({ nameAr: `صنف ${i}`, barcode: `00${i}`, sellPrice: 1.25 }));
  assert.equal(request('/products/bulk-import', 'POST', { products, operationId: randomUUID() }).added, 10000);
  assert.equal(engine.db.prepare("SELECT count(*) AS n FROM records WHERE store_id=? AND kind='products'").get(payload.storeId).n, 10001);
});

test('merchant CSV imports valid rows, preserves every supplied field, and persists after restart', { skip: !process.env.SOWWAN_IMPORT_TEST_FILE }, async t => {
  const { readFileSync } = require('node:fs');
  const { parseCSV, previewRows, csvText } = await import('../src/app/productImport.mjs');
  const rows = parseCSV(readFileSync(process.env.SOWWAN_IMPORT_TEST_FILE, 'utf8'));
  assert.deepEqual(parseCSV(csvText(rows)), rows);
  const preview = previewRows(rows);
  const { request, engine, directory } = fixture(t);
  const body = { operationId: randomUUID(), updateExisting: true, products: preview.products.map(row => row.product) };
  const result = request('/products/bulk-import', 'POST', body);
  assert.equal(result.added + result.updated, preview.products.length);
  const reopened = new OfflineEngine(directory, { test: publicKey });
  try {
    const saved = reopened.list(reopened.license.storeId, 'products');
    for (const product of body.products) {
      const record = saved.find(p => product.barcode ? p.barcode === product.barcode : product.sku ? p.sku === product.sku : p.nameAr === product.nameAr);
      assert.ok(record);
      for (const [field, value] of Object.entries(product)) assert.equal(record[field], value, field);
    }
  } finally { reopened.close(); }
  console.log(JSON.stringify({ merchantImport: { rows: preview.total, imported: preview.products.length, rejected: preview.errors, preserved: true, reopened: true } }));
});
