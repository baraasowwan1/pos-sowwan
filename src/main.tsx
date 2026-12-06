
  import { createRoot } from "react-dom/client";
  import App from "./app/App.tsx";
  import OfflineGate from './app/OfflineGate';
  import { Capacitor } from '@capacitor/core';
  import "./styles/index.css";
  import "./styles/pos-redesign.css";

  async function start() {
    if (Capacitor.isNativePlatform()) {
      try { await (await import('./app/mobileRuntime')).initializeMobileRuntime(); }
      catch { document.getElementById('root')!.textContent = 'تعذّر فتح قاعدة البيانات المحلية. لا تحذف بيانات التطبيق. تواصل مع الدعم.'; return; }
    }
    createRoot(document.getElementById("root")!).render(<OfflineGate><App /></OfflineGate>);
  }
  void start();
