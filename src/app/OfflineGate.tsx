import { useEffect, useState, type ReactNode } from 'react';
import { nativeRequest, isNativeOffline } from './nativeBridge';

type Status = { deviceId: string; activated: boolean; adminConfigured: boolean };
export default function OfflineGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [admin, setAdmin] = useState({ name: '', email: '', password: '' });
  const refresh = async () => setStatus(await nativeRequest('/offline/status') as Status);
  useEffect(() => { if (isNativeOffline()) refresh().catch(e => setError(e.error || String(e))); }, []);
  if (!isNativeOffline()) return children;
  if (status?.activated && status.adminConfigured) return <>
    <div dir="rtl" className="fixed bottom-2 left-2 z-[9999] rounded bg-amber-100 text-amber-950 p-2 text-xs">
      إصدار محلي تجريبي — غير معتمد للإنتاج
      <button className="underline mx-2" onClick={async () => {
        try { await window.sowwanOffline!.backup(localStorage.getItem('sowwanjo_jwt') || ''); }
        catch (e) { alert(String(e)); }
      }}>نسخة احتياطية</button>
      <button className="underline mx-2" onClick={async () => {
        try { const result = await window.sowwanOffline!.restore(localStorage.getItem('sowwanjo_jwt') || ''); if (result.restored) { localStorage.removeItem('sowwanjo_jwt'); location.reload(); } }
        catch (e) { alert(String(e)); }
      }}>استعادة نسخة</button>
      <label className="underline cursor-pointer">تجديد الترخيص<input type="file" accept=".json" className="hidden" onChange={async e => {
        try { const file = e.target.files?.[0]; if (!file || file.size > 100000) return; await nativeRequest('/offline/activate', 'POST', JSON.parse(await file.text())); localStorage.removeItem('sowwanjo_jwt'); location.reload(); }
        catch (e: any) { alert(e.error || e.message); }
      }} /></label>
    </div>{children}
  </>;
  return <main dir="rtl" className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
    <section className="bg-white rounded-2xl p-8 w-full max-w-xl space-y-5">
      <h1 className="text-2xl font-bold">تفعيل Sowwan POS دون إنترنت</h1>
      <p>مثبّت موحد لجميع المتاجر. أرسل طلب هذا الجهاز للإدارة ثم استورد ملف التفعيل الموقّع الخاص بمتجرك.</p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {!status && <p>جارٍ فتح قاعدة البيانات المحلية…</p>}
      {status && !status.activated && <>
        <label className="block">معرّف الجهاز<input className="border p-2 w-full" readOnly value={status.deviceId} /></label>
        <button className="rounded bg-slate-800 text-white px-4 py-2" onClick={async () => {
          const request = await nativeRequest('/offline/activation-request');
          const url = URL.createObjectURL(new Blob([JSON.stringify(request, null, 2)], { type: 'application/json' }));
          const link = document.createElement('a'); link.href = url; link.download = 'Sowwan-activation-request.json'; link.click(); URL.revokeObjectURL(url);
        }}>تصدير طلب تفعيل الجهاز</button>
        <label className="block">استيراد ملف التفعيل
          <input type="file" accept=".json" disabled={busy} onChange={async e => {
            const file = e.target.files?.[0]; if (!file) return;
            setBusy(true); setError('');
            try { if (file.size > 100000) throw new Error('حجم ملف الترخيص غير صالح'); await nativeRequest('/offline/activate', 'POST', JSON.parse(await file.text())); await refresh(); }
            catch (err: any) { setError(err.error || err.message); } finally { setBusy(false); }
          }} />
        </label>
      </>}
      {status?.activated && !status.adminConfigured && <form className="space-y-4" onSubmit={async e => {
        e.preventDefault(); setBusy(true); setError('');
        try { await nativeRequest('/offline/setup', 'POST', admin); await refresh(); }
        catch (err: any) { setError(err.error || err.message); } finally { setBusy(false); }
      }}>
        <h2 className="font-bold">إنشاء المدير المحلي</h2>
        <p>هذا الحساب مستقل عن حسابك السحابي. احفظ كلمة المرور في مكان آمن.</p>
        <input className="border rounded p-3 w-full" aria-label="الاسم" placeholder="الاسم" required value={admin.name} onChange={e => setAdmin({ ...admin, name: e.target.value })} />
        <input className="border rounded p-3 w-full" aria-label="البريد" placeholder="البريد" type="email" required value={admin.email} onChange={e => setAdmin({ ...admin, email: e.target.value })} />
        <input className="border rounded p-3 w-full" aria-label="كلمة المرور" placeholder="كلمة مرور محلية — 12 حرفًا على الأقل" type="password" minLength={12} required value={admin.password} onChange={e => setAdmin({ ...admin, password: e.target.value })} />
        <button disabled={busy} className="bg-emerald-800 text-white rounded px-5 py-3">حفظ المدير المحلي</button>
      </form>}
    </section>
  </main>;
}
