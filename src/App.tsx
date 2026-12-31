import { useEffect, useState } from 'react';
import { GlobalDropzone } from './components/GlobalDropzone';
import { Header } from './components/Header';
import { InAppBrowserBanner } from './components/InAppBrowserBanner';
import { InstallGuideModal } from './components/InstallGuideModal';
import { Sidebar } from './components/Sidebar';
import { ImageWorkspace } from './features/image/ImageWorkspace';
import { PdfWorkspace } from './features/pdf/PdfWorkspace';
import { PresetsWorkspace } from './features/presets/PresetsWorkspace';
import { useFileStore } from './store/useFileStore';
import { getBrowserEnv, type BrowserEnv } from './utils/browserEnv';

export function App() {
  const activeTool = useFileStore((state) => state.activeTool);
  const [browserEnv, setBrowserEnv] = useState<BrowserEnv>(() => getBrowserEnv());
  const [installGuideOpen, setInstallGuideOpen] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const syncEnv = () => setBrowserEnv(getBrowserEnv());

    mediaQuery.addEventListener('change', syncEnv);
    window.addEventListener('appinstalled', syncEnv);
    return () => {
      mediaQuery.removeEventListener('change', syncEnv);
      window.removeEventListener('appinstalled', syncEnv);
    };
  }, []);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#fafafa] text-zinc-900 transition-colors dark:bg-[#09090b] dark:text-zinc-100">
      <InAppBrowserBanner
        env={browserEnv}
        onOpenGuide={() => setInstallGuideOpen(true)}
      />
      <Header
        env={browserEnv}
        onOpenInstallGuide={() => setInstallGuideOpen(true)}
      />

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <Sidebar />

        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
          {activeTool === 'image' && <ImageWorkspace />}
          {activeTool === 'pdf' && <PdfWorkspace />}
          {activeTool === 'presets' && <PresetsWorkspace />}
        </main>
      </div>

      <GlobalDropzone />
      <InstallGuideModal
        isOpen={installGuideOpen}
        env={browserEnv}
        onClose={() => setInstallGuideOpen(false)}
      />
    </div>
  );
}

export default App;
