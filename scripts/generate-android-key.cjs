const { randomBytes } = require('node:crypto');
const { existsSync, mkdirSync, writeFileSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const { resolve, relative, isAbsolute, join } = require('node:path');
const destination = process.argv[2] && resolve(process.argv[2]);
const keytool = process.argv[3];
const rel = destination && relative(resolve(__dirname, '..'), destination);
if (!destination || !keytool || (!rel.startsWith('..') && !isAbsolute(rel))) throw new Error('Choose a signing directory outside Git and supply keytool path');
mkdirSync(destination, { recursive: true, mode: 0o700 });
const keyStore = join(destination, 'sowwan-android-release.keystore');
if (existsSync(keyStore) || existsSync(join(destination, 'android-signing.json'))) throw new Error('Signing credentials already exist; refusing replacement');
const password = randomBytes(32).toString('hex');
const result = spawnSync(keytool, ['-genkeypair','-keystore',keyStore,'-storetype','PKCS12','-storepass:env','SOWWAN_NEW_KEY_PASSWORD','-keypass:env','SOWWAN_NEW_KEY_PASSWORD',
  '-alias','sowwan-pos','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=Sowwan POS, OU=Offline Applications, O=Sowwan, C=JO'],
  { env: { ...process.env, SOWWAN_NEW_KEY_PASSWORD: password }, encoding: 'utf8', windowsHide: true });
if (result.status !== 0) throw new Error('Android key generation failed: ' + result.stderr);
writeFileSync(join(destination, 'android-signing.json'), JSON.stringify({ keyStore, storePassword: password, keyPassword: password, keyAlias: 'sowwan-pos' }, null, 2), { flag: 'wx', mode: 0o600 });
console.log('Persistent Android release key created outside Git. Credentials were not printed.');
