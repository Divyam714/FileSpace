import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  FileText,
  Image as ImageIcon,
  Layers,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  COMMUNITY_PRESETS,
  deleteCustomPreset,
  formatPresetFormatLabel,
  formatPresetSizeRule,
  loadCustomPresets,
  saveCustomPreset,
  serializePresetForPr,
} from '../../presets';
import { useFileStore } from '../../store/useFileStore';
import type {
  ImageOutputFormat,
  PortalPreset,
  PresetCategory,
  PresetCountry,
} from '../../types/filespace';
import { cn } from '../../utils/cn';

type CountryFilter = 'All' | 'India' | 'Global' | 'Custom';
type CategoryFilter = 'All' | PresetCategory;

const COUNTRY_FILTERS: CountryFilter[] = ['All', 'India', 'Global', 'Custom'];
const CATEGORY_FILTERS: CategoryFilter[] = [
  'All',
  'Exams',
  'Government & ID',
  'Visa & Passport',
  'General',
];

function slugifyId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `custom-${base || 'preset'}-${Date.now().toString(36)}`;
}

interface CustomPresetFormState {
  name: string;
  authority: string;
  country: PresetCountry;
  category: PresetCategory;
  fileType: 'image' | 'pdf';
  maxSizeKB: string;
  minSizeKB: string;
  format: ImageOutputFormat;
  widthPx: string;
  heightPx: string;
  dpi: '' | '200' | '300';
  grayscale: boolean;
  notes: string;
}

const INITIAL_FORM: CustomPresetFormState = {
  name: '',
  authority: '',
  country: 'India',
  category: 'Government & ID',
  fileType: 'image',
  maxSizeKB: '50',
  minSizeKB: '',
  format: 'image/jpeg',
  widthPx: '',
  heightPx: '',
  dpi: '',
  grayscale: false,
  notes: '',
};

export function PresetsWorkspace() {
  const applyPreset = useFileStore((state) => state.applyPreset);
  const activePreset = useFileStore((state) => state.activePreset);
  const clearActivePreset = useFileStore((state) => state.clearActivePreset);

  const [customPresets, setCustomPresets] = useState<PortalPreset[]>(() =>
    loadCustomPresets()
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState<CountryFilter>('All');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<CustomPresetFormState>(INITIAL_FORM);
  const [copiedJson, setCopiedJson] = useState(false);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  useEffect(() => {
    if (!copiedJson) return;
    const timer = window.setTimeout(() => setCopiedJson(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copiedJson]);

  const allPresets = useMemo(
    () => [...customPresets, ...COMMUNITY_PRESETS],
    [customPresets]
  );

  const filteredPresets = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allPresets.filter((preset) => {
      if (countryFilter === 'Custom' && !preset.isCustom) return false;
      if (
        (countryFilter === 'India' || countryFilter === 'Global') &&
        preset.country !== countryFilter
      ) {
        return false;
      }
      if (categoryFilter !== 'All' && preset.category !== categoryFilter) {
        return false;
      }
      if (query) {
        const haystack =
          `${preset.name} ${preset.authority} ${preset.notes} ${preset.category} ${preset.country}`.toLowerCase();
        return haystack.includes(query);
      }
      return true;
    });
  }, [allPresets, searchQuery, countryFilter, categoryFilter]);

  const buildDraftPreset = (): PortalPreset => {
    const maxSizeKB = Math.max(1, Math.round(Number(form.maxSizeKB) || 50));
    const minVal = form.minSizeKB.trim() ? Math.round(Number(form.minSizeKB)) : undefined;
    const widthVal = form.widthPx.trim() ? Math.round(Number(form.widthPx)) : undefined;
    const heightVal = form.heightPx.trim() ? Math.round(Number(form.heightPx)) : undefined;

    const preset: PortalPreset = {
      id: slugifyId(form.name || 'Custom Preset'),
      name: form.name.trim() || 'Untitled Portal Preset',
      authority: form.authority.trim() || 'Custom Portal',
      country: form.country,
      category: form.category,
      fileType: form.fileType,
      maxSizeKB,
      notes: form.notes.trim() || 'Custom portal upload profile.',
      isCustom: true,
    };

    if (minVal && minVal > 0 && minVal < maxSizeKB) {
      preset.minSizeKB = minVal;
    }

    if (form.fileType === 'image') {
      preset.format = form.format;
      if (widthVal && widthVal > 0) preset.widthPx = widthVal;
      if (heightVal && heightVal > 0) preset.heightPx = heightVal;
      if (widthVal && heightVal && heightVal > 0) {
        preset.aspectRatio = Number((widthVal / heightVal).toFixed(3));
      }
      if (form.dpi === '200' || form.dpi === '300') {
        preset.dpi = Number(form.dpi) as 200 | 300;
      }
    } else {
      preset.grayscale = form.grayscale;
    }

    return preset;
  };

  const handleSaveCustomPreset = (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return;
    const preset = buildDraftPreset();
    const updated = saveCustomPreset(preset);
    setCustomPresets(updated);
    setForm(INITIAL_FORM);
    setModalOpen(false);
  };

  const handleCopyJsonForPr = async () => {
    const json = serializePresetForPr(buildDraftPreset());
    try {
      await navigator.clipboard.writeText(json);
      setCopiedJson(true);
    } catch {
      setCopiedJson(false);
    }
  };

  const handleDeleteCustom = (id: string) => {
    const updated = deleteCustomPreset(id);
    setCustomPresets(updated);
    if (activePreset?.id === id) {
      clearActivePreset();
    }
  };

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-indigo-500/20 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
            <Layers className="h-3 w-3" />
            Portal Presets
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            One-click government &amp; exam profiles
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Select a verified template to pre-configure Image Studio or PDF Studio with exact KB, pixel, DPI, and grayscale rules.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setForm(INITIAL_FORM);
            setCopiedJson(false);
            setModalOpen(true);
          }}
          className="inline-flex w-fit shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
        >
          <Plus className="h-4 w-4" />
          Create Custom Preset
        </button>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search UPSC, PAN, DS-160, resume…"
              aria-label="Search portal presets"
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pr-3 pl-9 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-medium text-zinc-400">
              Country:
            </span>
            {COUNTRY_FILTERS.map((country) => (
              <button
                key={country}
                type="button"
                onClick={() => setCountryFilter(country)}
                className={cn(
                  'cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                  countryFilter === country
                    ? 'border-indigo-500/40 bg-indigo-500/12 text-indigo-600 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-300'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400 dark:hover:border-zinc-700'
                )}
              >
                {country}
                {country === 'Custom' && customPresets.length > 0 && (
                  <span className="ml-1 font-mono text-[10px] tabular-nums">
                    ({customPresets.length})
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
          <span className="mr-1 text-[11px] font-medium text-zinc-400">
            Category:
          </span>
          {CATEGORY_FILTERS.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setCategoryFilter(category)}
              className={cn(
                'cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                categoryFilter === category
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                  : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950/50 dark:text-zinc-400 dark:hover:border-zinc-700'
              )}
            >
              {category}
            </button>
          ))}
          <span className="ml-auto font-mono text-[11px] tabular-nums text-zinc-400">
            {filteredPresets.length} {filteredPresets.length === 1 ? 'preset' : 'presets'}
          </span>
        </div>
      </div>

      {/* Preset Cards Grid */}
      {filteredPresets.length === 0 ? (
        <div className="studio-grid flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
          <Layers className="mb-3 h-8 w-8 text-zinc-400" />
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            No presets match your filters
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Try clearing your search or create a custom portal preset.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPresets.map((preset) => {
            const isPdf = preset.fileType === 'pdf';
            const isActive = activePreset?.id === preset.id;

            return (
              <article
                key={preset.id}
                className={cn(
                  'group flex flex-col justify-between rounded-2xl border bg-white p-5 transition-all dark:bg-zinc-900/80',
                  isActive
                    ? isPdf
                      ? 'border-emerald-500/50 ring-1 ring-emerald-500/25'
                      : 'border-indigo-500/50 ring-1 ring-indigo-500/25'
                    : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700'
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wide',
                          isPdf
                            ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : 'border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                        )}
                      >
                        {isPdf ? (
                          <FileText className="h-3 w-3" />
                        ) : (
                          <ImageIcon className="h-3 w-3" />
                        )}
                        {isPdf ? 'PDF' : 'IMAGE'}
                      </span>
                      <span className="rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {preset.isCustom ? 'Custom' : preset.country}
                      </span>
                    </div>

                    {preset.isCustom && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustom(preset.id)}
                        aria-label={`Delete ${preset.name}`}
                        title="Delete custom preset"
                        className="cursor-pointer rounded-md p-1 text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="mt-3.5 text-[11px] font-medium tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
                    {preset.authority}
                  </p>
                  <h2 className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {preset.name}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                    {preset.notes}
                  </p>

                  {/* Spec chips */}
                  <div className="mt-3.5 flex flex-wrap gap-1.5">
                    <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200">
                      {formatPresetSizeRule(preset)}
                    </span>
                    <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                      {formatPresetFormatLabel(preset)}
                    </span>
                    {preset.widthPx && preset.heightPx && (
                      <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                        {preset.widthPx}×{preset.heightPx} px
                      </span>
                    )}
                    {preset.dpi && (
                      <span className="rounded-md border border-indigo-500/20 bg-indigo-500/10 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-indigo-700 dark:text-indigo-300">
                        {preset.dpi} DPI
                      </span>
                    )}
                    {preset.fileType === 'pdf' && preset.grayscale && (
                      <span className="rounded-md border border-zinc-300 bg-zinc-200/70 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        Grayscale
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 border-t border-zinc-100 pt-3.5 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={cn(
                      'inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors',
                      isPdf
                        ? 'bg-emerald-600 text-white hover:bg-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400'
                        : 'bg-indigo-600 text-white hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400'
                    )}
                  >
                    <span>Use Preset</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Custom Preset Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create custom portal preset"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSaveCustomPreset}
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Create Custom Preset
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Saved locally in your browser — or copy JSON for a GitHub PR.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="cursor-pointer rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Preset Name *
                  </span>
                  <input
                    required
                    type="text"
                    value={form.name}
                    onChange={(event) => setForm({ ...form, name: event.target.value })}
                    placeholder="e.g. UK Visa Photo"
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-zinc-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Authority
                  </span>
                  <input
                    type="text"
                    value={form.authority}
                    onChange={(event) =>
                      setForm({ ...form, authority: event.target.value })
                    }
                    placeholder="e.g. GOV.UK"
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-zinc-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Country
                  </span>
                  <select
                    value={form.country}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        country: event.target.value as PresetCountry,
                      })
                    }
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    <option value="India">India</option>
                    <option value="Global">Global</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Category
                  </span>
                  <select
                    value={form.category}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        category: event.target.value as PresetCategory,
                      })
                    }
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    <option value="Exams">Exams</option>
                    <option value="Government & ID">Government &amp; ID</option>
                    <option value="Visa & Passport">Visa &amp; Passport</option>
                    <option value="General">General</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    File Type
                  </span>
                  <select
                    value={form.fileType}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        fileType: event.target.value as 'image' | 'pdf',
                      })
                    }
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    <option value="image">Image</option>
                    <option value="pdf">PDF</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Max Size (KB) *
                  </span>
                  <input
                    required
                    type="number"
                    min={1}
                    max={50000}
                    value={form.maxSizeKB}
                    onChange={(event) =>
                      setForm({ ...form, maxSizeKB: event.target.value })
                    }
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono tabular-nums text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Min Size (KB, optional)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    value={form.minSizeKB}
                    onChange={(event) =>
                      setForm({ ...form, minSizeKB: event.target.value })
                    }
                    placeholder="None"
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono tabular-nums text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </label>
              </div>

              {form.fileType === 'image' ? (
                <div className="grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 sm:grid-cols-2 dark:border-zinc-800 dark:bg-zinc-950/50">
                  <label className="space-y-1">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      Format
                    </span>
                    <select
                      value={form.format}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          format: event.target.value as ImageOutputFormat,
                        })
                      }
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    >
                      <option value="image/jpeg">JPG</option>
                      <option value="image/webp">WebP</option>
                      <option value="image/png">PNG</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      DPI Stamp
                    </span>
                    <select
                      value={form.dpi}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          dpi: event.target.value as '' | '200' | '300',
                        })
                      }
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    >
                      <option value="">Off</option>
                      <option value="200">200 DPI</option>
                      <option value="300">300 DPI</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      Width (px)
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={form.widthPx}
                      onChange={(event) =>
                        setForm({ ...form, widthPx: event.target.value })
                      }
                      placeholder="Auto"
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono tabular-nums text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      Height (px)
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={form.heightPx}
                      onChange={(event) =>
                        setForm({ ...form, heightPx: event.target.value })
                      }
                      placeholder="Auto"
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono tabular-nums text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </label>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/50">
                  <div>
                    <span className="block font-medium text-zinc-900 dark:text-zinc-100">
                      Enable Grayscale Scan Mode by default
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Great for IDs, certificates &amp; marksheets
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.grayscale}
                    onChange={(event) =>
                      setForm({ ...form, grayscale: event.target.checked })
                    }
                    className="h-4 w-4 accent-emerald-600 dark:accent-emerald-400"
                  />
                </label>
              )}

              <label className="block space-y-1">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  Notes
                </span>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(event) => setForm({ ...form, notes: event.target.value })}
                  placeholder="Official requirement summary…"
                  className="w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-zinc-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50/70 px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
              <button
                type="button"
                onClick={() => void handleCopyJsonForPr()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                {copiedJson ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    Copied JSON!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy JSON for GitHub PR
                  </>
                )}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="cursor-pointer rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="cursor-pointer rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
                >
                  Save Preset
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
