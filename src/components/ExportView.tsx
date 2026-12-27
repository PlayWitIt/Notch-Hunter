import { useRef, useState } from 'react';
import { Check, Copy, Download, Upload } from 'lucide-react';
import { ExportBundle, PlannerConfig } from '../lib/types';

interface ExportViewProps {
  bundle: ExportBundle;
  config: PlannerConfig;
  onImportQueueJson: (rawJson: string) => { ok: boolean; message: string };
}

type ExportTab = 'queue' | 'baritone' | 'config' | 'fabric' | 'csv';

const EXPORT_TABS: {
  id: ExportTab;
  label: string;
  filename: string;
  mime: string;
  description: string;
}[] = [
  {
    id: 'queue',
    label: 'Seed queue JSON',
    filename: 'seed-queue.json',
    mime: 'application/json',
    description: 'Version-tagged structure queue sorted by greedy EV/hr with Nether coords, chunk hashes, and active failure cache.',
  },
  {
    id: 'baritone',
    label: 'Baritone script',
    filename: 'baritone-route.txt',
    mime: 'text/plain',
    description: 'Ordered #goto commands with Nether-roof Y elevation, chunk-stamp comments, and conservative Baritone defaults.',
  },
  {
    id: 'config',
    label: 'Mod config JSON',
    filename: 'atlas-queue.json',
    mime: 'application/json',
    description: 'Drop-in client config covering Walking (default) / optional Meteor Elytra Fly, V keybind, Mod Menu config access, and pacing guards.',
  },
  {
    id: 'fabric',
    label: 'fabric.mod.json',
    filename: 'fabric.mod.json',
    mime: 'application/json',
    description: 'Fabric 1.21.11 mod descriptor with Java 21, Fabric API, Mod Menu config entrypoint, and suggested Baritone / Meteor Client integrations.',
  },
  {
    id: 'csv',
    label: 'CSV spreadsheet',
    filename: 'atlas-queue.csv',
    mime: 'text/csv',
    description: 'Flat tabular export of route legs for sharing or external spreadsheet analysis.',
  },
];

export function ExportView({ bundle, config, onImportQueueJson }: ExportViewProps) {
  const [activeTab, setActiveTab] = useState<ExportTab>('queue');
  const [copied, setCopied] = useState(false);
  const [importStatus, setImportStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const tabMeta = EXPORT_TABS.find((t) => t.id === activeTab)!;

  const content =
    activeTab === 'queue'
      ? bundle.seedQueueJson
      : activeTab === 'baritone'
      ? bundle.baritoneCommands
      : activeTab === 'config'
      ? bundle.modConfigJson
      : activeTab === 'fabric'
      ? bundle.fabricMetaJson
      : bundle.csv;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  function handleDownload() {
    const blob = new Blob([content], { type: `${tabMeta.mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = tabMeta.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = onImportQueueJson(String(reader.result ?? ''));
      setImportStatus(result);
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="inline-flex items-center gap-1 p-1 bg-surface-muted border border-border-hairline rounded-lg overflow-x-auto max-w-full"
          role="tablist"
          aria-label="Export artifact format"
        >
          {EXPORT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setCopied(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Import seed queue JSON"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-surface border border-border-hairline rounded-lg text-ink hover:border-border-strong transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-surface border border-border-hairline rounded-lg text-ink hover:border-border-strong transition-colors whitespace-nowrap cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-status-ok" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                Copy
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-accent text-white rounded-lg hover:bg-accent-hover transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download {tabMeta.filename}
          </button>
        </div>
      </div>

      {importStatus && (
        <div
          className={`px-4 py-2.5 text-xs rounded-lg border ${
            importStatus.ok
              ? 'bg-surface border-status-ok/40 text-status-ok'
              : 'bg-surface border-status-err/40 text-status-err'
          }`}
        >
          {importStatus.message}
        </div>
      )}

      <div className="bg-surface border border-border-hairline rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-border-hairline flex flex-wrap items-center justify-between gap-2 bg-surface-muted/40">
          <div>
            <p className="text-xs font-semibold font-mono text-ink">{tabMeta.filename}</p>
            <p className="text-xs text-ink-secondary mt-0.5">{tabMeta.description}</p>
          </div>
          <span className="text-xs text-ink-muted font-mono whitespace-nowrap">
            Fabric {config.minecraftVersion} · {config.travelMode}
          </span>
        </div>
        <pre
          className="p-4 text-xs font-mono text-ink leading-relaxed overflow-auto max-h-[540px] bg-[#fbfbfc] tabular-nums"
          data-testid="export-preview"
        >
          <code>{content}</code>
        </pre>
      </div>
    </div>
  );
}
