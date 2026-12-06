export { Buffer } from 'buffer';
export const process = { platform: 'android', nextTick: callback => queueMicrotask(callback), env: {} };
