import { registerPlugin } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { createMobileEngine } from '../generated/offline-engine.js';
import trustedKeys from '../../offline/trusted-keys.json';

const storage = registerPlugin<{ load(): Promise<{ value: string | null }>; save(options: { value: string }): Promise<void> }>('OfflineStorage');

export async function initializeMobileRuntime() {
  const [SQL, loaded] = await Promise.all([initSqlJs({ locateFile: () => wasmUrl }), storage.load()]);
  let saved = loaded.value ? JSON.parse(loaded.value) : null;
  let runtime = createMobileEngine(SQL, trustedKeys, saved);
  // Store the device identity before allowing the activation request to leave the device.
  if (!saved) { saved = runtime.snapshot(); await storage.save({ value: JSON.stringify(saved) }); }
  let queue: Promise<unknown> = Promise.resolve();
  function serialized<T>(work: () => Promise<T>): Promise<T> {
    const next = queue.then(work, work); queue = next.catch(() => {}); return next;
  }
  async function commit() {
    const next = runtime.snapshot();
    try { await storage.save({ value: JSON.stringify(next) }); saved = next; }
    catch (error) {
      runtime.engine.close(); runtime = createMobileEngine(SQL, trustedKeys, saved);
      throw error;
    }
  }
  window.sowwanOffline = {
    request: request => serialized(async () => {
      let result;
      try { result = { ok: true, data: runtime.engine.request(request) }; }
      catch (e: any) { result = { ok: false, error: e.code || e.message }; }
      try { await commit(); } catch { return { ok: false, error: 'تعذّر حفظ قاعدة البيانات على الجهاز. لم تُعتمد العملية.' }; }
      return result;
    }),
    backup: token => serialized(async () => {
      const user = runtime.engine.authenticate(token);
      const name = `Sowwan-${Date.now()}.sqlite`;
      runtime.engine.backup(user, name);
      const manifest = `${name}.manifest.json`;
      const paths = [];
      for (const path of [name, manifest]) {
        const result = await Filesystem.writeFile({ path, directory: Directory.Cache, data: runtime.files.get(path).toString('base64') });
        paths.push(result.uri);
      }
      await Share.share({ title: 'نسخة Sowwan POS الاحتياطية — احتفظ بالملفين معًا', files: paths });
      return { exported: true };
    }),
    restore: token => new Promise((resolve, reject) => {
      const input = document.createElement('input'); input.type = 'file'; input.multiple = true; input.accept = '.sqlite,.json';
      input.oncancel = () => resolve({ canceled: true });
      input.onchange = () => serialized(async () => {
        const files = Array.from(input.files || []);
        const database = files.find(file => file.name.endsWith('.sqlite'));
        const manifest = files.find(file => file.name === `${database?.name}.manifest.json`);
        if (!database || !manifest) throw new Error('اختر ملف قاعدة البيانات وملف manifest المطابق معًا');
        if (!confirm('استبدال البيانات المحلية بالنسخة الاحتياطية؟ صدّر نسخة من بياناتك الحالية أولًا.')) { resolve({ canceled: true }); return; }
        const { Buffer } = await import('buffer');
        runtime.files.set(database.name, Buffer.from(await database.arrayBuffer()));
        runtime.files.set(manifest.name, Buffer.from(await manifest.arrayBuffer()));
        const result = runtime.engine.restore(runtime.engine.authenticate(token), database.name);
        await commit(); resolve(result);
      }).catch(reject);
      input.click();
    }),
  };
}
