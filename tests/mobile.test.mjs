import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, randomUUID } from 'node:crypto';
import initSqlJs from 'sql.js';
import { createMobileEngine } from '../src/generated/offline-engine.js';

test('Android shared SQLite engine activates, commits sales, exports and reloads real SQLite', async () => {
  const SQL = await initSqlJs();
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const keys = { test: publicKey.export({ type: 'spki', format: 'pem' }) };
  let runtime = createMobileEngine(SQL, keys);
  const storeId = '1234567890abcdef12345678';
  const payload = Buffer.from(JSON.stringify({ version: 1, keyId: 'test', storeId, issuedAt: new Date().toISOString(), expiresAt: null,
    deviceIds: [runtime.engine.deviceId], deviceLimit: 1, store: { id: storeId, nameAr: 'mobile' } })).toString('base64url');
  runtime.engine.activate({ payload, signature: sign(null, Buffer.from(payload), privateKey).toString('base64url') });
  runtime.engine.setupAdministrator({ name: 'Owner', email: 'owner@test.local', password: 'local-password-123' });
  const { token } = runtime.engine.login({ email: 'owner@test.local', password: 'local-password-123' });
  const request = (path, method = 'GET', body = {}) => runtime.engine.request({ path, method, body, token });
  const product = request('/products', 'POST', { nameAr: 'Coffee', sellPrice: 1.125, stock: 10 });
  const sale = { operationId: randomUUID(), items: [{ productId: product.id, qty: 2, unitPrice: 1.125, discount: 0, taxRate: 16 }], payMethod: 'cash', cashIn: 5 };
  assert.equal(request('/sales', 'POST', sale).total, 2.61);
  assert.equal(request('/sales', 'POST', sale).total, 2.61);
  assert.equal(request(`/products/${product.id}`).stock, 8);
  const saved = runtime.snapshot();
  assert.equal(Buffer.from(saved.database, 'base64').subarray(0, 15).toString(), 'SQLite format 3');
  runtime.engine.close();
  runtime = createMobileEngine(SQL, keys, saved);
  assert.equal(request(`/products/${product.id}`).stock, 8);
  assert.equal(request('/sales').length, 1);
  const user = runtime.engine.authenticate(token);
  runtime.engine.backup(user, 'backup.sqlite');
  assert.equal(runtime.engine.validateBackup(user, 'backup.sqlite').storeId, storeId);
  request('/products', 'POST', { nameAr: 'Other', sellPrice: 2, stock: 4 });
  runtime.engine.restore(user, 'backup.sqlite');
  assert.equal(runtime.engine.list(storeId, 'products').length, 1);
  runtime.engine.close();
});
