import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type {
  ActiveTool,
  LoadedFile,
  PdfSubTab,
  PortalPreset,
  Theme,
} from '../types/filespace';

function applyThemeClass(theme: Theme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'dark' ? '#09090b' : '#fafafa');
  }
}

function revokeUrl(file: LoadedFile | null | undefined): void {
  if (file?.previewUrl && file.previewUrl.startsWith('blob:')) {
    URL.revokeObjectURL(file.previewUrl);
  }
}

interface FileSpaceState {
  activeTool: ActiveTool;
  activePdfTab: PdfSubTab;
  theme: Theme;
  imageFile: LoadedFile | null;
  pdfFiles: LoadedFile[];
  activePdfId: string | null;
  pdfImagesQueue: LoadedFile[];
  organizerIncomingImages: LoadedFile[];
  activePreset: PortalPreset | null;
  presetAppliedNonce: number;
  lastIntakeNotice: { id: number; message: string; target: ActiveTool } | null;
  setActiveTool: (tool: ActiveTool) => void;
  setActivePdfTab: (tab: PdfSubTab) => void;
  toggleTheme: () => void;
  setImageFile: (file: LoadedFile | null) => void;
  addPdfFiles: (files: LoadedFile[], makeFirstActive?: boolean) => void;
  removePdfFile: (id: string) => void;
  setActivePdfId: (id: string | null) => void;
  addPdfImages: (files: LoadedFile[]) => void;
  removePdfImage: (id: string) => void;
  clearPdfImages: () => void;
  enqueueOrganizerImages: (files: LoadedFile[]) => void;
  consumeOrganizerImages: () => LoadedFile[];
  applyPreset: (preset: PortalPreset) => void;
  clearActivePreset: () => void;
  clearFiles: (scope?: 'all' | 'image' | 'pdf') => void;
  setIntakeNotice: (message: string, target: ActiveTool) => void;
  clearIntakeNotice: () => void;
}

export const useFileStore = create<FileSpaceState>()(
  persist(
    (set, get) => ({
      activeTool: 'image',
      activePdfTab: 'compress',
      theme: 'dark',
      imageFile: null,
      pdfFiles: [],
      activePdfId: null,
      pdfImagesQueue: [],
      organizerIncomingImages: [],
      activePreset: null,
      presetAppliedNonce: 0,
      lastIntakeNotice: null,

      setActiveTool: (tool) => set({ activeTool: tool }),

      setActivePdfTab: (tab) => set({ activePdfTab: tab }),

      toggleTheme: () => {
        const nextTheme: Theme = get().theme === 'dark' ? 'light' : 'dark';
        applyThemeClass(nextTheme);
        set({ theme: nextTheme });
      },

      setImageFile: (file) => {
        const current = get().imageFile;
        if (current && current.previewUrl !== file?.previewUrl) {
          revokeUrl(current);
        }
        set({ imageFile: file });
      },

      addPdfFiles: (files, makeFirstActive = false) => {
        if (files.length === 0) return;
        set((state) => ({
          pdfFiles: [...state.pdfFiles, ...files],
          activePdfId: makeFirstActive
            ? files[0].id
            : state.activePdfId ?? files[0].id,
        }));
      },

      removePdfFile: (id) => {
        const current = get().pdfFiles;
        const target = current.find((item) => item.id === id);
        if (target) {
          revokeUrl(target);
        }
        const remaining = current.filter((item) => item.id !== id);
        const nextActiveId =
          get().activePdfId === id ? remaining[0]?.id ?? null : get().activePdfId;
        set({ pdfFiles: remaining, activePdfId: nextActiveId });
      },

      setActivePdfId: (id) => set({ activePdfId: id }),

      addPdfImages: (files) => {
        if (files.length === 0) return;
        set((state) => ({
          pdfImagesQueue: [...state.pdfImagesQueue, ...files],
        }));
      },

      removePdfImage: (id) => {
        const target = get().pdfImagesQueue.find((item) => item.id === id);
        if (target) {
          revokeUrl(target);
        }
        set((state) => ({
          pdfImagesQueue: state.pdfImagesQueue.filter((item) => item.id !== id),
        }));
      },

      clearPdfImages: () => {
        get().pdfImagesQueue.forEach(revokeUrl);
        set({ pdfImagesQueue: [] });
      },

      enqueueOrganizerImages: (files) => {
        if (files.length === 0) return;
        set((state) => ({
          organizerIncomingImages: [...state.organizerIncomingImages, ...files],
        }));
      },

      consumeOrganizerImages: () => {
        const pending = get().organizerIncomingImages;
        if (pending.length > 0) {
          set({ organizerIncomingImages: [] });
        }
        return pending;
      },

      applyPreset: (preset) =>
        set((state) => ({
          activePreset: preset,
          presetAppliedNonce: state.presetAppliedNonce + 1,
          activeTool: preset.fileType === 'image' ? 'image' : 'pdf',
          activePdfTab:
            preset.fileType === 'pdf' ? 'compress' : state.activePdfTab,
        })),

      clearActivePreset: () => set({ activePreset: null }),

      clearFiles: (scope = 'all') => {
        const { imageFile, pdfFiles, pdfImagesQueue, organizerIncomingImages } = get();
        if (scope === 'all') {
          revokeUrl(imageFile);
          pdfFiles.forEach(revokeUrl);
          pdfImagesQueue.forEach(revokeUrl);
          organizerIncomingImages.forEach(revokeUrl);
          set({
            imageFile: null,
            pdfFiles: [],
            activePdfId: null,
            pdfImagesQueue: [],
            organizerIncomingImages: [],
          });
          return;
        }
        if (scope === 'image') {
          revokeUrl(imageFile);
          set({ imageFile: null });
          return;
        }
        pdfFiles.forEach(revokeUrl);
        pdfImagesQueue.forEach(revokeUrl);
        organizerIncomingImages.forEach(revokeUrl);
        set({
          pdfFiles: [],
          activePdfId: null,
          pdfImagesQueue: [],
          organizerIncomingImages: [],
        });
      },

      setIntakeNotice: (message, target) =>
        set({
          lastIntakeNotice: {
            id: Date.now(),
            message,
            target,
          },
        }),

      clearIntakeNotice: () => set({ lastIntakeNotice: null }),
    }),
    {
      name: 'filespace-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ theme: state.theme }),
      onRehydrateStorage: () => (state) => {
        applyThemeClass(state?.theme ?? 'dark');
      },
    }
  )
);
