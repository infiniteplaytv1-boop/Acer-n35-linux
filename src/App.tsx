import {useEffect, useState} from 'react';
import {
  Cpu,
  Download,
  FileCode2,
  FileText,
  FolderOpen,
  HardDrive,
  MemoryStick,
  Package,
  ShieldCheck,
} from 'lucide-react';

interface BuildArtifact {
  name: string;
  size: number;
  mtime: string;
  sha256: string;
  fileType: string;
  previewable: boolean;
}

interface ArtifactsResponse {
  buildDir: string;
  homeBuildDir: string;
  totalBytes: number;
  bootBytes: number;
  budgetBytes: number;
  files: BuildArtifact[];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

export default function App() {
  const [data, setData] = useState<ArtifactsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedName, setSelectedName] = useState<string>('README.md');
  const [previewText, setPreviewText] = useState<string>('');
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    fetch('/api/artifacts')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as ArtifactsResponse;
      })
      .then((payload) => {
        if (!active) return;
        setData(payload);
        const preferred =
          payload.files.find((f) => f.name === 'README.md') ||
          payload.files.find((f) => f.previewable);
        if (preferred) setSelectedName(preferred.name);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load build artifacts');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!data || !selectedName) return;
    const item = data.files.find((f) => f.name === selectedName);
    if (!item || !item.previewable) {
      setPreviewText('');
      return;
    }
    let active = true;
    setLoadingPreview(true);
    fetch(`/api/artifacts/${encodeURIComponent(selectedName)}/content`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.text();
      })
      .then((text) => {
        if (active) setPreviewText(text);
      })
      .catch(() => {
        if (active) setPreviewText('Unable to preview file.');
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
    };
  }, [data, selectedName]);

  const selectedFile = data?.files.find((f) => f.name === selectedName) || null;
  const budgetPct = data
    ? Math.min(100, Math.max(0.5, (data.totalBytes / data.budgetBytes) * 100))
    : 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium tracking-wider text-sky-400 uppercase">
              <Cpu className="h-4 w-4" />
              <span>Samsung S3C2410 (ARM920T / ARMv4T) · Acer N35 (mtype 927)</span>
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-50">
              Acer N35 Native Linux Build
            </h1>
            <p className="mt-1 font-mono text-xs text-slate-400">
              {data ? `${data.homeBuildDir} -> ${data.buildDir}` : '~/linux/build'}
            </p>
          </div>
          <a
            href="/api/download-bundle"
            download="acer-n35-linux-build.tar.gz"
            className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            <Download className="h-4 w-4" />
            <span>Download Build (.tar.gz)</span>
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-6">
        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
            Error loading artifacts: {error}
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <Package className="h-4 w-4 text-sky-400" />
              <span>Kernel & Bootloader</span>
            </div>
            <div className="mt-2 text-lg font-semibold text-slate-50">Linux 5.15.227 + n35boot</div>
            <p className="mt-1 text-xs text-slate-400">
              Standalone WinCE bootloader (no HaRET): stops WDT/LCD/DMA cleanly
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <MemoryStick className="h-4 w-4 text-emerald-400" />
              <span>RAM Keep-Alive</span>
            </div>
            <div className="mt-2 text-lg font-semibold text-slate-50">tmpfs + SquashFS + zram</div>
            <p className="mt-1 text-xs text-slate-400">
              Caches rootfs in SDRAM & unmounts SD so unplugging never turns off
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <HardDrive className="h-4 w-4 text-amber-400" />
              <span>SDHC & Size Budget</span>
            </div>
            <div className="mt-2 text-lg font-semibold text-slate-50">
              {data ? `${formatBytes(data.bootBytes)} runtime` : '—'}
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-emerald-400"
                style={{width: `${budgetPct}%`}}
              />
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {data ? `${formatBytes(data.totalBytes)} total of 256 MiB max` : 'Under 256 MiB'} · 32 GB SDHC ready
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <ShieldCheck className="h-4 w-4 text-sky-400" />
              <span>Full NAND Flash RW</span>
            </div>
            <div className="mt-2 text-lg font-semibold text-slate-50">GPC5=0 + /dev/mtd0 RW</div>
            <p className="mt-1 text-xs text-slate-400">
              ARMv4T musl + BusyBox + n35-nandctl full erase/read/write control
            </p>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-800 bg-slate-900 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <FolderOpen className="h-4 w-4 text-sky-400" />
                <span>Build Artifacts ({data?.files.length ?? 0})</span>
              </div>
              <span className="font-mono text-xs text-slate-400">~/linux/build</span>
            </div>

            <div className="divide-y divide-slate-800/80">
              {data?.files.map((file) => {
                const isSelected = file.name === selectedName;
                return (
                  <div
                    key={file.name}
                    onClick={() => setSelectedName(file.name)}
                    className={`flex cursor-pointer items-center justify-between gap-3 px-4 py-3 transition ${
                      isSelected ? 'bg-slate-800/90' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {file.previewable ? (
                          <FileText className="h-4 w-4 shrink-0 text-sky-400" />
                        ) : (
                          <FileCode2 className="h-4 w-4 shrink-0 text-emerald-400" />
                        )}
                        <span className="truncate font-mono text-sm font-medium text-slate-100">
                          {file.name}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-400">{file.fileType}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono text-xs text-slate-300">
                        {formatBytes(file.size)}
                      </span>
                      <a
                        href={`/api/artifacts/${encodeURIComponent(file.name)}/download`}
                        download={file.name}
                        onClick={(e) => e.stopPropagation()}
                        title={`Download ${file.name}`}
                        className="rounded border border-slate-700 bg-slate-800 p-1.5 text-slate-300 transition hover:border-sky-500 hover:text-sky-400"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
              <div>
                <h2 className="font-mono text-sm font-semibold text-slate-100">
                  {selectedFile ? selectedFile.name : 'Select an artifact'}
                </h2>
                {selectedFile && (
                  <p className="mt-0.5 font-mono text-xs text-slate-400">
                    SHA-256: {selectedFile.sha256}
                  </p>
                )}
              </div>
              {selectedFile && (
                <a
                  href={`/api/artifacts/${encodeURIComponent(selectedFile.name)}/download`}
                  download={selectedFile.name}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-sky-500 hover:text-sky-400"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download {selectedFile.name}</span>
                </a>
              )}
            </div>

            <div className="flex-1 p-4">
              {selectedFile && !selectedFile.previewable ? (
                <div className="space-y-4 rounded-lg border border-slate-800 bg-slate-950 p-4 text-sm">
                  <div>
                    <span className="text-xs font-medium tracking-wider text-slate-400 uppercase">
                      Binary Format
                    </span>
                    <p className="mt-1 font-mono text-xs text-emerald-400">
                      {selectedFile.fileType}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <span className="text-xs font-medium tracking-wider text-slate-400 uppercase">
                        Exact Size
                      </span>
                      <p className="mt-1 font-mono text-xs text-slate-200">
                        {selectedFile.size.toLocaleString()} bytes ({formatBytes(selectedFile.size)})
                      </p>
                    </div>
                    <div>
                      <span className="text-xs font-medium tracking-wider text-slate-400 uppercase">
                        Modified
                      </span>
                      <p className="mt-1 font-mono text-xs text-slate-200">
                        {new Date(selectedFile.mtime).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <div>
                    <span className="text-xs font-medium tracking-wider text-slate-400 uppercase">
                      SHA-256 Digest
                    </span>
                    <p className="mt-1 break-all font-mono text-xs text-slate-300">
                      {selectedFile.sha256}
                    </p>
                  </div>
                </div>
              ) : (
                <pre className="max-h-[480px] overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-200">
                  {loadingPreview ? 'Loading...' : previewText}
                </pre>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
