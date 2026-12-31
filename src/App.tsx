import { GlobalDropzone } from './components/GlobalDropzone';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { ImageWorkspace } from './features/image/ImageWorkspace';
import { PdfWorkspace } from './features/pdf/PdfWorkspace';
import { PresetsWorkspace } from './features/presets/PresetsWorkspace';
import { useFileStore } from './store/useFileStore';

export function App() {
  const activeTool = useFileStore((state) => state.activeTool);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#fafafa] text-zinc-900 transition-colors dark:bg-[#09090b] dark:text-zinc-100">
      <Header />

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <Sidebar />

        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
          {activeTool === 'image' && <ImageWorkspace />}
          {activeTool === 'pdf' && <PdfWorkspace />}
          {activeTool === 'presets' && <PresetsWorkspace />}
        </main>
      </div>

      <GlobalDropzone />
    </div>
  );
}

export default App;
