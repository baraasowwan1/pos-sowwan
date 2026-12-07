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
      localStorage.setItem('sowwanjo_jwt', auth.token);
      localStorage.setItem('sowwanjo_session', JSON.stringify({type:'store',id:auth.storeId}));
      localStorage.setItem('sowwanjo_user_role_'+auth.storeId, 'owner');
      localStorage.setItem('sowwanjo_user_name_'+auth.storeId, 'Local Owner');
      localStorage.setItem('sowwanjo_user_id_'+auth.storeId, auth.user.id);
      const product = await call('/products', 'POST', { nameAr: 'قهوة', barcode: '123', sellPrice: 1.125, stock: 10 }, auth.token);
      for(let i=0;i<12;i++) await call('/products','POST',{nameAr:'منتج اختبار '+i,barcode:'test'+i,sellPrice:1+i/10,stock:100},auth.token);
      const sale = await call('/sales', 'POST', { operationId, items: [{ productId: product.id, qty: 2, unitPrice: 1.125, discount: 0, taxRate: 16 }], payMethod: 'cash', cashIn: 5 }, auth.token);
      const stock = await call(`/products/${product.id}`, 'GET', {}, auth.token);
      return { total: sale.total, stock: stock.stock };
    }, randomUUID());
    assert.equal(result.total, 2.61); assert.equal(result.stock, 8);
    await page.reload();
    await page.getByRole('button', {name:'نقطة البيع', exact:true}).first().click();
    await page.getByRole('button', {name:'فتح الجلسة', exact:true}).click();
    await page.getByPlaceholder('امسح الباركود هنا...').fill('123');
    await page.getByPlaceholder('امسح الباركود هنا...').press('Enter');
    await page.getByPlaceholder('امسح الباركود هنا...').fill('123');
    await page.getByPlaceholder('امسح الباركود هنا...').press('Enter');
    await page.getByRole('spinbutton',{name:'كمية قهوة',exact:true}).waitFor();
    assert.equal(await page.getByRole('spinbutton',{name:'كمية قهوة',exact:true}).inputValue(),'2');
    for(let i=0;i<12;i++) { await page.getByPlaceholder('امسح الباركود هنا...').fill('test'+i); await page.getByPlaceholder('امسح الباركود هنا...').press('Enter'); }
    const sizes = [[1920,1080],[1366,768],[1280,720],[1024,768],[768,1024],[390,844],[360,800]];
    const checks=[];
    for(const dark of [false,true]) {
      await page.evaluate(dark=>document.documentElement.classList.toggle('dark',dark),dark);
      for(const [width,height] of sizes) {
        await page.setViewportSize({width,height});
        await page.getByPlaceholder('امسح الباركود هنا...').scrollIntoViewIfNeeded();
        const metrics=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,rows:document.querySelectorAll('.cashier-table tbody tr').length}));
        assert.ok(metrics.scroll<=metrics.width+1,JSON.stringify(metrics)); assert.equal(metrics.rows,13);
        for(const placeholder of ['امسح الباركود هنا...','ابحث باسم المنتج أو الكود...']) {
          const box=await page.getByPlaceholder(placeholder).boundingBox();assert.ok(box && box.width>100 && box.x>=0 && box.x+box.width<=width+1);
        }
        const file='release/pos-'+width+'x'+height+(dark?'-dark':'-light')+'.png';
        await page.screenshot({path:file});checks.push({width,height,dark,...metrics,file});
      }
    }
    writeFileSync('release/pos-ui-checks.json',JSON.stringify(checks,null,2));
    writeFileSync('release/desktop-smoke.json', JSON.stringify({ status: 'passed', tests: ['Electron launch', 'SQLite initialization', 'activation request', 'cloud network blocked', 'signed file activation UI', 'local administrator setup UI', 'local login IPC', 'product and cash sale IPC'], timestamp: new Date().toISOString() }, null, 2));
    console.log('PASS: Electron startup, offline signed activation UI, administrator setup UI, local login, product and sale persistence.');
  } finally { await app?.close(); rmSync(data, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });
