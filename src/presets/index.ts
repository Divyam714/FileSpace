import type { PortalPreset } from '../types/filespace';
import globalPresetsJson from './global.json';
import indiaPresetsJson from './india.json';

export const CUSTOM_PRESETS_STORAGE_KEY = 'filespace_custom_presets';

export const INDIA_PRESETS: PortalPreset[] = indiaPresetsJson as PortalPreset[];
export const GLOBAL_PRESETS: PortalPreset[] = globalPresetsJson as PortalPreset[];

export const COMMUNITY_PRESETS: PortalPreset[] = [
  ...INDIA_PRESETS,
  ...GLOBAL_PRESETS,
];

export function loadCustomPresets(): PortalPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is PortalPreset =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          (item.fileType === 'image' || item.fileType === 'pdf') &&
          typeof item.maxSizeKB === 'number'
      )
      .map((item) => ({ ...item, isCustom: true }));
  } catch {
    return [];
  }
}

export function saveCustomPreset(preset: PortalPreset): PortalPreset[] {
  const existing = loadCustomPresets();
  const normalized: PortalPreset = { ...preset, isCustom: true };
  const next = [normalized, ...existing.filter((item) => item.id !== normalized.id)];
  try {
    window.localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota/storage errors in restricted contexts
  }
  return next;
}

export function deleteCustomPreset(id: string): PortalPreset[] {
  const next = loadCustomPresets().filter((item) => item.id !== id);
  try {
    window.localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota/storage errors
  }
  return next;
}

export function formatPresetFormatLabel(preset: PortalPreset): string {
  if (preset.fileType === 'pdf') return 'PDF';
  if (preset.format === 'image/webp') return 'WebP';
  if (preset.format === 'image/png') return 'PNG';
  return 'JPG';
}

export function formatPresetSizeRule(preset: PortalPreset): string {
  if (preset.minSizeKB && preset.minSizeKB > 0) {
    return `${preset.minSizeKB}–${preset.maxSizeKB} KB`;
  }
  return `≤ ${preset.maxSizeKB} KB`;
}

export function formatPresetRuleSummary(preset: PortalPreset): string {
  const parts: string[] = [
    formatPresetFormatLabel(preset),
    formatPresetSizeRule(preset),
  ];
  if (preset.widthPx && preset.heightPx) {
    parts.push(`${preset.widthPx}×${preset.heightPx} px`);
  }
  if (preset.dpi) {
    parts.push(`${preset.dpi} DPI`);
  }
  if (preset.fileType === 'pdf' && preset.grayscale) {
    parts.push('Grayscale');
  }
  return parts.join(' • ');
}

export function serializePresetForPr(preset: PortalPreset): string {
  const { isCustom: _ignored, ...clean } = preset;
  void _ignored;
  return JSON.stringify(clean, null, 2);
}
