# Sowwan offline preview 0.1.0

This is an engineering preview, not a production-complete offline edition. Do not use it as the sole record of a real store's finances yet. Unsupported API endpoints fail explicitly with HTTP-style status 501; no mock success responses are provided.

## Install and activate without internet

Windows: run `Sowwan-POS-Setup.exe` on Windows 10/11 x64. It includes Electron, the React application, local fonts, SQLite and runtime dependencies. Windows code signing is not configured. The installer is universal and contains public verification keys only, no customer/device binding or private key.

Android: install `Sowwan-POS.apk` using Android's install-from-this-source permission. Minimum Android SDK is 23; a modern Android System WebView with WebAssembly and secure-context Web Crypto support is required. The app must be tested on target customer devices. It uses a local SQLite WebAssembly engine, not a remote website. SQLite snapshots are committed using a native AtomicFile plugin with fsync before successful responses. Whole-database snapshots have performance limitations for large stores.

1. Export the activation request on each customer device. Transfer it by USB or another user-selected transport.
2. In Super Admin, create/edit the store with Offline mode and save it. Reopen the editor, import device requests, choose the device limit and permanent/expiring license, and download the signed activation file.
3. Transfer and import that activation file on the customer device. No network connection is needed there.
4. Create a local administrator with a unique password of at least 12 characters, then sign in. Cloud passwords and reusable cloud password hashes are never included in the license.
5. Back up the database and matching `.manifest.json` file together. Windows allows choosing the destination; Android uses the share sheet. Image data embedded in records is included; arbitrary external image files are not yet archived.

The database is outside the installer directory. Windows upgrades preserve its stable app-data path. Android upgrades must use the same package ID and signing key; uninstalling Android deletes private app data. A replacement device needs its own signed activation response, then a same-store backup restore. Restores verify the checksum, SQLite integrity, schema version and immutable store ID; they invalidate old sessions. Never restore one store into another.

## Key custody and configuration

License keys were generated outside Git under `%LOCALAPPDATA%\SowwanPOS\signing`. Preserve an access-controlled offline backup of this directory. Do not commit its contents or paste private keys into chats.

Render requires `OFFLINE_LICENSE_PRIVATE_KEY` (contents of `license-private.pem`) and `OFFLINE_LICENSE_KEY_ID` (contents of `key-id.txt`). The matching public key is in `offline/trusted-keys.json`. Key rotation requires distributing an app trusting the new public key before issuing new-key licenses. Expired grants fail closed. Clock rollback is detected against the locally recorded clock; fully offline systems cannot provide a tamper-proof clock or remotely revoke an old permanent license.

Android key: `sowwan-android-release.keystore`; credentials are in `android-signing.json`, both outside Git. GitHub Actions requires `ANDROID_KEYSTORE_BASE64`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`. Use the generated persistent key for every update, never generate a new key per build. The workflow refuses unsigned release output. Secrets have not been uploaded automatically.

## Validation commands

Frontend: `npm ci`, `npm run test:offline`, `npm run test:mobile`, `npm run build`, `npm run test:desktop`, `npm run desktop:build`.

Backend: `npm ci`, `npm run build`, `node --test tests/*.test.cjs`.

Android: `npm run android:prepare`, then run Gradle `assembleRelease` with the signing environment variables from `scripts/build-android.ps1`. `apksigner verify --verbose` validates the actual APK. Do not confuse signature verification or shared-engine tests with physical Android installation tests.

## Implemented and remaining

Implemented: signed per-store/device activation and renewal, persistent local administrator/employee authentication, shared production role matrix and financial calculation function, SQLite transactions and unique operation IDs, products/barcode lookup, customers, suppliers, branches, expenses, users, cash/card/Cliq/credit sale recording, inventory counts/adjustments, sales summary, backup validation and same-store restoration. Cash/card/Cliq here record the payment method; they do not authorize a bank transaction offline.

Not complete: returns/exchanges, purchase accounting/orders, shifts, promotions/coupons/gift cards/loyalty, comprehensive financial reports, branch-level stock transfers and LAN terminal sharing, image archives, automatic Android backup retention, permission-controlled thermal printers/drawers, camera scanning, incremental cloud synchronization and verified Offline-to-Online/Hybrid migration. Outbox entries are durable but are not uploaded or acknowledged. Native mode disables the old browser sync queue. Offline-to-cloud mode changes are rejected pending migration verification.

HID barcode scanners acting as keyboards may work with existing input handlers; physical hardware testing has not been performed. USB/LAN/Bluetooth receipt printing and cash drawers are not yet certified or fully wired into the native service. Old browser popup printing is not a validated desktop print solution.

The local engine does not yet enforce full production branch-stock semantics. Device IDs survive updates but are installation identities, not hardware attestation; copying an entire app-data directory can clone that identity. A disabled/replaced device with a permanent offline license cannot be remotely revoked without reconnecting or importing a newer signed grant.

Production deployment must wait for missing module coverage and migration validation. Existing production stores, MongoDB data and environment settings have not been reset or replaced. See `endpoint-audit.md` for every discovered backend route and its local coverage status.
