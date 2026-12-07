import { useEffect, useState } from 'react';
import { isNativeOffline, nativeRequest } from './nativeBridge';
import { Btn, getToken } from './lib';

type LocalInfo = { deviceId: string; storeId: string; expiresAt: string | null; deviceIds: string[]; deviceLimit: number; databaseBytes: number; pendingOperations: number };
export default function OfflineSettings() {
  const [info, setInfo] = useState<LocalInfo | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (isNativeOffline()) nativeRequest('/offline/info', 'GET', {}, getToken()).then(value => setInfo(value as LocalInfo)).catch(e => setMessage(e.error || String(e)));
  }, []);
  if (!isNativeOffline()) return null;
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await action(); } catch (e: any) { setMessage(e.error || e.message || String(e)); }
    finally { setBusy(false); }
  };
  return <section className="bg-card text-card-foreground rounded-2xl border border-border p-5 space-y-4" aria-label="إدارة النسخة المحلية">
    <h2 className="font-bold text-lg">النسخة المحلية: البيانات والترخيص والأجهزة</h2>
    {info && <dl className="grid sm:grid-cols-2 gap-3 text-sm break-all">
      <div><dt className="text-muted-foreground">معرّف المتجر</dt><dd dir="ltr">{info.storeId}</dd></div>
      <div><dt className="text-muted-foreground">معرّف هذا الجهاز</dt><dd dir="ltr">{info.deviceId}</dd></div>
      <div><dt className="text-muted-foreground">انتهاء الترخيص</dt><dd>{info.expiresAt || 'دائم'}</dd></div>
      <div><dt className="text-muted-foreground">الأجهزة المصرح بها</dt><dd>{info.deviceIds.length} / {info.deviceLimit}</dd></div>
      <div><dt className="text-muted-foreground">حجم قاعدة البيانات المحلية</dt><dd>{(info.databaseBytes / 1048576).toFixed(2)} MB</dd></div>
      <div><dt className="text-muted-foreground">عمليات محلية لم تُزامن</dt><dd>{info.pendingOperations}</dd></div>
    </dl>}
    <p className="text-sm text-muted-foreground">احفظ ملف قاعدة البيانات وملف التحقق المرافق لها معًا. لاستبدال الجهاز، فعّل الجهاز الجديد بترخيص موقّع لنفس المتجر ثم استعد النسخة الاحتياطية.</p>
    <div className="flex flex-wrap gap-3">
      <Btn disabled={busy} onClick={() => run(async () => { await window.sowwanOffline!.backup(getToken()); })}>حفظ نسخة احتياطية</Btn>
      <Btn disabled={busy} v="secondary" onClick={() => run(async () => {
        const result = await window.sowwanOffline!.restore(getToken());
        if (result.restored) { localStorage.removeItem('sowwanjo_jwt'); location.reload(); }
      })}>استعادة نسخة</Btn>
      <Btn disabled={busy} v="secondary" onClick={() => run(async () => {
        const request = await nativeRequest('/offline/activation-request');
        const url = URL.createObjectURL(new Blob([JSON.stringify(request, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a'); link.href = url; link.download = 'Sowwan-activation-request.json'; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      })}>تصدير طلب تفعيل أو تجديد</Btn>
    </div>
    <label className="block text-sm font-bold">استيراد ترخيص موقّع لتجديد الترخيص أو تحديث الأجهزة
      <input type="file" accept=".json" disabled={busy} className="block mt-2 max-w-full" onChange={e => {
        const file = e.target.files?.[0]; if (!file) return;
        void run(async () => {
          if (file.size > 100000) throw new Error('حجم ملف الترخيص غير صالح');
          await nativeRequest('/offline/activate', 'POST', JSON.parse(await file.text()));
          localStorage.removeItem('sowwanjo_jwt'); location.reload();
        });
      }}/>
    </label>
    {message && <p role="alert" className="text-destructive">{message}</p>}
  </section>;
}
