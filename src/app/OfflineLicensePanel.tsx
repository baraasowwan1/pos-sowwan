import { useEffect, useState } from 'react';
import { apiFetch, getToken, F, TInput, Btn } from './lib';

export default function OfflineLicensePanel({ storeId }: { storeId: string }) {
  const [devices, setDevices] = useState('');
  const [permanent, setPermanent] = useState(false);
  const [expiresAt, setExpiresAt] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState(1);
  useEffect(() => {
    let canceled = false;
    apiFetch(`/stores/${storeId}/offline-devices`, {}, getToken()).then((response: any) => {
      if (!canceled) { setDevices(response.devices.map((d: { deviceId: string }) => d.deviceId).join('\n')); setLimit(response.limit); }
    }).catch((e: any) => { if (!canceled) setError(e.error || 'تعذّر تحميل الأجهزة'); });
    return () => { canceled = true; };
  }, [storeId]);
  async function download() {
    setBusy(true); setError('');
    try {
      const deviceIds = [...new Set(devices.split(/[\s,]+/).map(s => s.trim()).filter(Boolean))];
      await apiFetch(`/stores/${storeId}`, { method: 'PUT', body: JSON.stringify({ offlineDeviceLimit: limit }) }, getToken());
      const license = await apiFetch(`/stores/${storeId}/offline-license`, { method: 'POST', body: JSON.stringify({ deviceIds, permanent, expiresAt: permanent ? undefined : new Date(`${expiresAt}T23:59:59+03:00`).toISOString() }) }, getToken());
      const url = URL.createObjectURL(new Blob([JSON.stringify(license, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url; link.download = `Sowwan-${storeId}-activation.json`; link.click(); URL.revokeObjectURL(url);
    } catch (e: any) { setError(e.error || e.message || 'فشل إصدار الترخيص'); }
    finally { setBusy(false); }
  }
  return <section className="mt-5 p-4 border rounded-xl space-y-3" dir="rtl">
    <h3 className="font-bold">إدارة الأجهزة والترخيص المحلي</h3>
    <p className="text-sm">استورد طلب التفعيل من كل جهاز. ملف الترخيص مستقل عن المثبّت ولا يحتوي على كلمة مرور سحابية. تغيير الأجهزة هنا لا يلغي ترخيصًا قديمًا على جهاز غير متصل؛ يلزم استيراد التجديد عليه.</p>
    <input type="file" accept=".json" multiple aria-label="طلبات تفعيل الأجهزة" onChange={async e => {
      try {
        const ids = await Promise.all(Array.from(e.target.files || []).map(async file => {
          if (file.size > 10000) throw new Error('طلب جهاز غير صالح');
          const request = JSON.parse(await file.text());
          if (request.version !== 1 || typeof request.deviceId !== 'string' || (request.storeId && request.storeId !== storeId)) throw new Error('طلب جهاز غير صالح أو تابع لمتجر آخر');
          return request.deviceId;
        }));
        setDevices(previous => [...new Set([...previous.split(/[\s,]+/).filter(Boolean), ...ids])].join('\n')); setError('');
      } catch (err: any) { setError(err.message); }
    }} />
    <textarea className="border rounded p-2 w-full" rows={3} aria-label="معرفات الأجهزة المصرح بها" value={devices} onChange={e => setDevices(e.target.value)} placeholder="معرّف جهاز واحد في كل سطر" />
    <label className="block">حد الأجهزة<input className="border rounded p-2 mx-2" type="number" min={1} max={100} value={limit} onChange={e => setLimit(Number(e.target.value))} /></label>
    <label className="flex gap-2"><input type="checkbox" checked={permanent} onChange={e => setPermanent(e.target.checked)} />ترخيص دائم</label>
    {!permanent && <F label="نهاية صلاحية الترخيص"><TInput type="date" value={expiresAt} onChange={setExpiresAt} /></F>}
    {error && <p role="alert" className="text-red-600">{error}</p>}
    <Btn disabled={busy || !devices.trim() || (!permanent && !expiresAt)} onClick={download}>إصدار / تجديد وتحميل ملف التفعيل</Btn>
    <p className="text-xs">المثبّتات ستظهر عند نشر إصدار معتمد. لا يوجد حاليًا إصدار إنتاجي معتمد.</p>
  </section>;
}
