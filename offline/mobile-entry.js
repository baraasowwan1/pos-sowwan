import { OfflineEngine } from './engine.cjs';
import { configureSqlite } from './mobile/sqlite.js';
import { files } from './mobile/files.js';
import { Buffer } from 'buffer';
export function createMobileEngine(SQL, trustedKeys, saved = null) {
  configureSqlite(SQL);
  files.clear();
  if (saved) {
    if (saved.version !== 1) throw new Error('UNSUPPORTED_STORAGE_VERSION');
    files.set('store/device-id', Buffer.from(saved.deviceId));
    files.set('store/store.sqlite', Buffer.from(saved.database, 'base64'));
  }
  const engine = new OfflineEngine('store', trustedKeys);
  return {
    engine, files,
    snapshot() { return { version: 1, deviceId: engine.deviceId, database: Buffer.from(engine.db.export()).toString('base64') }; },
  };
}
