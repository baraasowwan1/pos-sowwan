import { Buffer } from 'buffer';
export const files = new Map();
export function mkdirSync() {}
export function existsSync(path) { return files.has(path); }
export function readFileSync(path, encoding) {
  if (!files.has(path)) throw new Error(`FILE_NOT_FOUND:${path}`);
  const value = Buffer.from(files.get(path));
  return encoding ? value.toString(encoding) : value;
}
export function writeFileSync(path, data, options = {}) {
  if (options.flag === 'wx' && files.has(path)) throw new Error('FILE_EXISTS');
  files.set(path, Buffer.from(data));
}
