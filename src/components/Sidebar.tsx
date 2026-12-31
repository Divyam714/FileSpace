import {
  ClipboardPaste,
  FileText,
  Image as ImageIcon,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useFileStore } from '../store/useFileStore';
import type { ActiveTool } from '../types/filespace';
import { cn } from '../utils/cn';

interface NavItem {
  id: ActiveTool;
  label: string;
  description: string;
  icon: typeof ImageIcon;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'image',
    label: 'Image Studio',
    description: 'Crop, Convert, Target KB',
    icon: ImageIcon,
  },
  {
    id: 'pdf',
    label: 'PDF Studio',
    description: 'Compress, Merge, Split',
    icon: FileText,
  },
  {
    id: 'presets',
    label: 'Portal Presets',
    description: 'One-Click Govt & Exam Profiles',
    icon: Layers,
  },
];

export function Sidebar() {
  const activeTool = useFileStore((state) => state.activeTool);
  const setActiveTool = useFileStore((state) => state.setActiveTool);
  const imageFile = useFileStore((state) => state.imageFile);
  const pdfFiles = useFileStore((state) => state.pdfFiles);
  const clearFiles = useFileStore((state) => state.clearFiles);
  const [collapsed, setCollapsed] = useState(false);

  const hasLoadedFiles = Boolean(imageFile) || pdfFiles.length > 0;

  return (
    <>
      {/* Desktop / tablet vertical rail */}
      <aside
        className={cn(
          'hidden shrink-0 flex-col border-r border-zinc-200 bg-zinc-50/70 transition-[width] duration-200 ease-out dark:border-zinc-800 dark:bg-zinc-950/60 md:flex',
          collapsed ? 'w-[68px]' : 'w-64'
        )}
      >
        <div className="flex items-center justify-between px-3 pt-3 pb-2">
          {!collapsed && (
            <span className="px-2 text-[11px] font-medium tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
              Workspaces
            </span>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-700 dark:text-zinc-500 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-200',
              collapsed && 'mx-auto'
            )}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-1 px-2.5 py-1" aria-label="Primary tools">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTool === item.id;
            const badge =
              item.id === 'image' && imageFile
                ? '1'
                : item.id === 'pdf' && pdfFiles.length > 0
                  ? String(pdfFiles.length)
                  : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTool(item.id)}
                title={collapsed ? `${item.label} — ${item.description}` : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'group relative flex cursor-pointer items-center rounded-lg border text-left transition-all',
                  collapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2.5',
                  isActive
                    ? 'border-zinc-200 bg-white text-zinc-900 shadow-xs dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-100'
                    : 'border-transparent text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900/70 dark:hover:text-zinc-200'
                )}
              >
                {isActive && (
                  <span
                    className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-indigo-500"
                    aria-hidden="true"
                  />
                )}
                <div
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition-colors',
                    isActive
                      ? 'border-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                      : 'border-zinc-200/80 bg-white text-zinc-500 group-hover:text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400 dark:group-hover:text-zinc-200'
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>

                {!collapsed && (
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-medium">
                        {item.label}
                      </span>
                      {badge && (
                        <span className="inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-indigo-500/12 px-1.5 text-[10px] font-semibold tabular-nums text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
                          {badge}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                      {item.description}
                    </p>
                  </div>
                )}

                {collapsed && badge && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-indigo-500 ring-2 ring-zinc-50 dark:ring-zinc-950" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-zinc-200 p-3 dark:border-zinc-800">
          {!collapsed && hasLoadedFiles && (
            <button
              type="button"
              onClick={() => clearFiles('all')}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-red-500/30 dark:hover:bg-red-500/10 dark:hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear all files
            </button>
          )}

          {!collapsed ? (
            <div className="rounded-lg border border-zinc-200/80 bg-white/80 p-2.5 dark:border-zinc-800/80 dark:bg-zinc-900/60">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                <ClipboardPaste className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
                <span>Quick intake anywhere</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                Drop files on the window or press{' '}
                <kbd className="rounded border border-zinc-300 bg-zinc-100 px-1 py-0.5 font-mono text-[10px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  Ctrl+V
                </kbd>{' '}
                /{' '}
                <kbd className="rounded border border-zinc-300 bg-zinc-100 px-1 py-0.5 font-mono text-[10px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  ⌘V
                </kbd>
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => hasLoadedFiles && clearFiles('all')}
              disabled={!hasLoadedFiles}
              title={hasLoadedFiles ? 'Clear all files' : 'No files loaded'}
              aria-label="Clear all files"
              className="mx-auto flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-zinc-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </aside>

      {/* Mobile compact navigation bar */}
      <nav
        aria-label="Mobile workspaces"
        className="grid shrink-0 grid-cols-3 gap-1 border-b border-zinc-200 bg-zinc-50/90 p-1.5 dark:border-zinc-800 dark:bg-zinc-950/90 md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTool === item.id;
          const badge =
            item.id === 'image' && imageFile
              ? '1'
              : item.id === 'pdf' && pdfFiles.length > 0
                ? String(pdfFiles.length)
                : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTool(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'relative flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium transition-colors',
                isActive
                  ? 'border-zinc-200 bg-white text-zinc-900 shadow-xs dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
              )}
            >
              <Icon
                className={cn(
                  'h-3.5 w-3.5 shrink-0',
                  isActive && 'text-indigo-500 dark:text-indigo-400'
                )}
              />
              <span className="truncate">
                {item.id === 'presets' ? 'Presets' : item.label.replace(' Studio', '')}
              </span>
              {badge && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-500/15 px-1 text-[10px] font-semibold tabular-nums text-indigo-600 dark:text-indigo-300">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
}
