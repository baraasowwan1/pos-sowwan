export interface NativeBridge {
  request(request: { path: string; method?: string; body?: unknown; token?: string }): Promise<{ ok: boolean; data?: unknown; error?: string }>;
  backup(token: string): Promise<unknown>;
  restore(token: string): Promise<{ canceled?: boolean; restored?: boolean }>;
}
declare global { interface Window { sowwanOffline?: NativeBridge } }
export const isNativeOffline = () => !!window.sowwanOffline;
export async function nativeRequest(path: string, method = 'GET', body: unknown = {}, token = '') {
  const result = await window.sowwanOffline!.request({ path, method, body, token });
  if (!result.ok) throw { error: result.error || 'LOCAL_SERVICE_ERROR' };
  return result.data;
}
