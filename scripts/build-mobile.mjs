import { build } from 'esbuild';
import { resolve } from 'node:path';
await build({ entryPoints: ['offline/mobile-entry.js'], outfile: 'src/generated/offline-engine.js', bundle: true, format: 'esm', platform: 'browser',
  inject: ['offline/mobile/globals.js'], alias: {
    'node:sqlite': resolve('offline/mobile/sqlite.js'), 'node:fs': resolve('offline/mobile/files.js'),
    'node:path': resolve('offline/mobile/path.js'), 'node:crypto': resolve('offline/mobile/crypto.js'),
    crypto: resolve('offline/mobile/crypto.js'),
  },
});
