const { _electron: electron } = require('playwright');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const assert = require('node:assert/strict');
const { generateKeyPairSync, sign, randomUUID } = require('node:crypto');
(async () => {
  const data = mkdtempSync(join(tmpdir(), 'sowwan-desktop-'));
  let app;
  try {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const keyFile = join(data, 'test-public.json');
    writeFileSync(keyFile, JSON.stringify({ test: publicKey.export({ type: 'spki', format: 'pem' }) }));
    const environment = { ...process.env, SOWWAN_TEST_DATA_DIR: data, SOWWAN_TEST_KEYS_FILE: keyFile };
    delete environment.ELECTRON_RUN_AS_NODE;
    app = await electron.launch({ args: [resolve('desktop/main.cjs')], env: environment });
    const page = await app.firstWindow();
    await page.getByRole('heading', { name: 'تفعيل Sowwan POS دون إنترنت' }).waitFor();
    const status = await page.evaluate(() => window.sowwanOffline.request({ path: '/offline/status' }));
    assert.equal(status.ok, true);
    assert.equal(status.data.activated, false);
    assert.equal(status.data.adminConfigured, false);
    const request = await page.evaluate(() => window.sowwanOffline.request({ path: '/offline/activation-request' }));
    assert.equal(request.data.deviceId, status.data.deviceId);
    const denied = await page.evaluate(async () => {
      try { await fetch('https://pos.sowwanjo.online'); return false; } catch { return true; }
    });
    assert.equal(denied, true);
    await page.screenshot({ path: 'release/activation-smoke.png' });
    const storeId = '1234567890abcdef12345678';
    const payload = Buffer.from(JSON.stringify({ version: 1, keyId: 'test', storeId, issuedAt: new Date().toISOString(), expiresAt: null,
      deviceIds: [status.data.deviceId], deviceLimit: 1, store: { id: storeId, nameAr: 'متجر اختبار', category: 'supermarket', currency: 'JOD', vatRate: 0.16, sidebarFeatures: {} } })).toString('base64url');
    const activation = join(data, 'activation.json');
    writeFileSync(activation, JSON.stringify({ payload, signature: sign(null, Buffer.from(payload), privateKey).toString('base64url') }));
    await page.locator('input[type=file]').setInputFiles(activation);
    await page.getByRole('heading', { name: 'إنشاء المدير المحلي' }).waitFor();
    await page.getByRole('textbox', { name: 'الاسم', exact: true }).fill('Local Owner');
    await page.getByRole('textbox', { name: 'البريد', exact: true }).fill('owner@test.local');
    await page.getByLabel('كلمة المرور', { exact: true }).fill('test-local-password');
    await page.getByRole('button', { name: 'حفظ المدير المحلي' }).click();
    await page.getByRole('heading', { name: 'إنشاء المدير المحلي' }).waitFor({ state: 'detached' });
    const result = await page.evaluate(async operationId => {
      const call = async (path, method, body, token) => {
        const result = await window.sowwanOffline.request({ path, method, body, token });
        if (!result.ok) throw new Error(result.error);
        return result.data;
      };
      const auth = await call('/auth/login', 'POST', { email: 'owner@test.local', password: 'test-local-password' });
      const product = await call('/products', 'POST', { nameAr: 'قهوة', barcode: '123', sellPrice: 1.125, stock: 10 }, auth.token);
      const sale = await call('/sales', 'POST', { operationId, items: [{ productId: product.id, qty: 2, unitPrice: 1.125, discount: 0, taxRate: 16 }], payMethod: 'cash', cashIn: 5 }, auth.token);
      const stock = await call(`/products/${product.id}`, 'GET', {}, auth.token);
      return { total: sale.total, stock: stock.stock };
    }, randomUUID());
    assert.equal(result.total, 2.61); assert.equal(result.stock, 8);
    writeFileSync('release/desktop-smoke.json', JSON.stringify({ status: 'passed', tests: ['Electron launch', 'SQLite initialization', 'activation request', 'cloud network blocked', 'signed file activation UI', 'local administrator setup UI', 'local login IPC', 'product and cash sale IPC'], timestamp: new Date().toISOString() }, null, 2));
    console.log('PASS: Electron startup, offline signed activation UI, administrator setup UI, local login, product and sale persistence.');
  } finally { await app?.close(); rmSync(data, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });
