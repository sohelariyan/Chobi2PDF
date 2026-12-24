import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  ImagePlus,
  Languages,
  Loader2,
  RotateCw,
  Share2,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PhotoOrderList } from './components/PhotoOrderList';
import { PdfPreviewModal } from './components/PdfPreviewModal';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { getCopy } from './i18n/translations';
import type {
  GeneratedPdf,
  Language,
  MarginOption,
  PageSizeOption,
  PhotoItem,
  QualityOption,
  RecentPdfMeta,
} from './types/pdf';
import {
  formatBytes,
  generatePdfFromPhotos,
  readImageDimensions,
  triggerDownloadToDevice,
} from './utils/pdfGenerator';

const RECENT_STORAGE_KEY = 'chobi2pdf_recent_exports_v1';
const LANG_STORAGE_KEY = 'chobi2pdf_lang_v1';

function defaultDocName(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `Scan_${y}${m}${d}_${hh}${mm}`;
}

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'en' ? 'en' : 'bn';
    } catch {
      return 'bn';
    }
  });
  const t = getCopy(lang);
  const isOnline = useOnlineStatus();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  const [fileName, setFileName] = useState<string>(defaultDocName);
  const [pageSize, setPageSize] = useState<PageSizeOption>('a4');
  const [margin, setMargin] = useState<MarginOption>('small');
  const [quality, setQuality] = useState<QualityOption>('balanced');

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);

  const [generatedPdf, setGeneratedPdf] = useState<GeneratedPdf | null>(null);
  const [previewPdf, setPreviewPdf] = useState<GeneratedPdf | null>(null);
  const [recentExports, setRecentExports] = useState<RecentPdfMeta[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as RecentPdfMeta[]) : [];
    } catch {
      return [];
    }
  });

  const photosRef = useRef<PhotoItem[]>([]);
  photosRef.current = photos;
  const generatedPdfRef = useRef<GeneratedPdf | null>(null);
  generatedPdfRef.current = generatedPdf;

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage failures
    }
  }, [lang]);

  useEffect(() => {
    return () => {
      photosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      if (generatedPdfRef.current) {
        URL.revokeObjectURL(generatedPdfRef.current.url);
      }
    };
  }, []);

  const totalPhotoBytes = useMemo(
    () => photos.reduce((acc, item) => acc + item.sizeBytes, 0),
    [photos]
  );

  const handleFilesAdded = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMessage(null);
    setShareNotice(null);

    const incoming = Array.from(fileList);
    const validImages = incoming.filter((file) =>
      file.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(file.name)
    );

    if (validImages.length < incoming.length) {
      setErrorMessage(t.errorUnsupported);
    }
    if (validImages.length === 0) return;

    const newItems: PhotoItem[] = await Promise.all(
      validImages.map(async (file) => {
        const previewUrl = URL.createObjectURL(file);
        let width = 1200;
        let height = 1600;
        try {
          const dims = await readImageDimensions(file);
          width = dims.width;
          height = dims.height;
        } catch {
          // Keep safe defaults
        }
        return {
          id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
          file,
          name: file.name,
          sizeBytes: file.size,
          previewUrl,
          width,
          height,
          rotation: 0,
        };
      })
    );

    setPhotos((prev) => [...prev, ...newItems]);
  };

  const handleOpenPicker = () => {
    fileInputRef.current?.click();
  };

  const handleMovePhoto = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= photos.length) return;
    setPhotos((prev) => {
      const updated = [...prev];
      const [item] = updated.splice(index, 1);
      updated.splice(nextIndex, 0, item);
      return updated;
    });
  };

  const handleReorderPhoto = (fromIndex: number, toIndex: number) => {
    setPhotos((prev) => {
      const updated = [...prev];
      const [item] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, item);
      return updated;
    });
  };

  const handleRotatePhoto = (id: string) => {
    setPhotos((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, rotation: ((item.rotation + 90) % 360) as 0 | 90 | 180 | 270 }
          : item
      )
    );
  };

  const handleRotateAll = () => {
    setPhotos((prev) =>
      prev.map((item) => ({
        ...item,
        rotation: ((item.rotation + 90) % 360) as 0 | 90 | 180 | 270,
      }))
    );
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleClearAll = () => {
    photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPhotos([]);
    setErrorMessage(null);
  };

  const handleCreateAndSavePdf = async () => {
    if (photos.length === 0 || isGenerating) return;
    setIsGenerating(true);
    setErrorMessage(null);
    setShareNotice(null);

    try {
      const result = await generatePdfFromPhotos(photos, {
        fileName,
        pageSize,
        margin,
        quality,
      });

      if (generatedPdf) {
        URL.revokeObjectURL(generatedPdf.url);
      }
      setGeneratedPdf(result);

      // Immediately save to device Downloads folder
      triggerDownloadToDevice(result.url, result.fileName);

      // Persist recent metadata in localStorage
      const meta: RecentPdfMeta = {
        id: result.id,
        fileName: result.fileName,
        pageCount: result.pageCount,
        sizeBytes: result.sizeBytes,
        createdAt: result.createdAt,
      };
      setRecentExports((prev) => {
        const next = [meta, ...prev].slice(0, 5);
        try {
          localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        return next;
      });
    } catch {
      setErrorMessage(t.errorGenerate);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSharePdf = async (pdf: GeneratedPdf) => {
    setShareNotice(null);
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      (!navigator.canShare || navigator.canShare({ files: [pdf.file] }))
    ) {
      try {
        await navigator.share({
          files: [pdf.file],
          title: pdf.fileName,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    // Fallback if browser doesn't support native file sharing
    triggerDownloadToDevice(pdf.url, pdf.fileName);
    setShareNotice(t.shareCopiedFallback);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones, <= 56px height */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-13 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <a
            href="#top"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-base font-bold tracking-tight text-slate-900 sm:text-lg"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600 text-xs font-bold text-white">
              PDF
            </span>
            <span>{t.appName}</span>
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a
              href="#picker"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              {t.pickPhotos}
            </a>
            <a
              href="#settings"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              {t.settingsTitle}
            </a>
            <a
              href="#recent"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              {t.recentTitle}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton lang={lang} />
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <Languages className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span>{t.langSwitch}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hidden multi-image gallery input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp,image/*"
        multiple
        className="sr-only"
        onChange={(e) => {
          handleFilesAdded(e.target.files);
          e.target.value = '';
        }}
      />

      <main id="top" className="mx-auto max-w-6xl px-4 pt-6 pb-28 sm:px-6 sm:pt-8 sm:pb-12">
        {!isOnline && (
          <div className="mb-5 flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>{t.offlineNotice}</span>
          </div>
        )}

        {/* Hero Headline */}
        <section className="mb-6 sm:mb-8">
          <h1 className="max-w-2xl text-2xl font-bold tracking-tight text-slate-900 text-balance sm:text-3xl">
            {t.heroTitle}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            {t.heroSubtitle}
          </p>
        </section>

        {/* Responsive 2-column workspace on desktop, single-column thumb flow on mobile */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
          {/* Left Column: Gallery Picker + Reorderable List */}
          <section id="picker" className="space-y-4 lg:col-span-7">
            {/* Gallery Picker / Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFiles(true);
              }}
              onDragLeave={() => setIsDraggingFiles(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFiles(false);
                handleFilesAdded(e.dataTransfer.files);
              }}
              className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors sm:p-7 ${
                isDraggingFiles
                  ? 'border-red-500 bg-red-50/70'
                  : 'border-slate-300 bg-white'
              }`}
            >
              <button
                type="button"
                onClick={handleOpenPicker}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-red-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 active:scale-[0.98] sm:w-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <ImagePlus className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{photos.length > 0 ? t.addMorePhotos : t.pickPhotos}</span>
              </button>
              <p className="mt-3 text-xs text-slate-500">{t.dropHint}</p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
              >
                {errorMessage}
              </div>
            )}

            {/* Selected Photos Queue */}
            {photos.length > 0 ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                  <div className="text-xs font-medium text-slate-600 sm:text-sm">
                    <span className="font-semibold text-slate-900 font-mono-num">
                      {t.selectedCount(photos.length)}
                    </span>
                    <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                    <span className="font-mono-num">{formatBytes(totalPhotoBytes)}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRotateAll}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200/70 whitespace-nowrap"
                    >
                      <RotateCw className="h-4 w-4" aria-hidden="true" />
                      <span>{t.rotate}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 whitespace-nowrap"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>{t.clearAll}</span>
                    </button>
                  </div>
                </div>

                <p className="px-1 text-xs text-slate-500">{t.reorderHint}</p>

                <PhotoOrderList
                  photos={photos}
                  lang={lang}
                  onMove={handleMovePhoto}
                  onReorder={handleReorderPhoto}
                  onRotate={handleRotatePhoto}
                  onRemove={handleRemovePhoto}
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                  <FileText className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900">
                  {t.emptyStateTitle}
                </h2>
                <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500 sm:text-sm">
                  {t.emptyStateDesc}
                </p>
              </div>
            )}
          </section>

          {/* Right Column: Settings, Export Card & Recent History */}
          <aside className="space-y-5 lg:col-span-5 lg:sticky lg:top-20">
            {/* Generated PDF Success Card (Open / Share / Save Again) */}
            {generatedPdf && (
              <section
                aria-live="polite"
                className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                      {t.savedBannerTitle}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-600">{t.savedBannerSub}</p>
                    <p className="mt-2 truncate font-mono-num text-xs font-semibold text-slate-900">
                      {generatedPdf.fileName}
                    </p>
                    <p className="mt-0.5 font-mono-num text-xs text-slate-500">
                      {t.selectedCount(generatedPdf.pageCount)}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {formatBytes(generatedPdf.sizeBytes)}
                      {generatedPdf.originalSizeBytes > generatedPdf.sizeBytes && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="font-semibold text-emerald-700">
                            {t.savedReduction(
                              Math.round(
                                ((generatedPdf.originalSizeBytes - generatedPdf.sizeBytes) /
                                  generatedPdf.originalSizeBytes) *
                                  100
                              )
                            )}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {shareNotice && (
                  <p className="mt-3 rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-700">
                    {shareNotice}
                  </p>
                )}

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPreviewPdf(generatedPdf)}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 active:scale-[0.98] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                  >
                    <FolderOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.openPdf}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSharePdf(generatedPdf)}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 active:scale-[0.98] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                  >
                    <Share2 className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                    <span>{t.sharePdf}</span>
                  </button>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-3 pt-1">
                  <a
                    href={generatedPdf.url}
                    download={generatedPdf.fileName}
                    className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.downloadAgain}</span>
                  </a>
                  <a
                    href={generatedPdf.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-700"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.openPdf} (Viewer)</span>
                  </a>
                </div>
              </section>
            )}

            {/* PDF Settings Card */}
            <section
              id="settings"
              className="rounded-2xl border border-slate-200 bg-white p-5"
            >
              <h2 className="text-base font-bold text-slate-900">{t.settingsTitle}</h2>

              <div className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="pdf-filename"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {t.fileNameLabel}
                  </label>
                  <div className="mt-1.5 flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-red-600 focus-within:bg-white">
                    <input
                      id="pdf-filename"
                      type="text"
                      value={fileName}
                      onChange={(e) => setFileName(e.target.value)}
                      placeholder={t.fileNamePlaceholder}
                      className="h-11 w-full bg-transparent text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400"
                    />
                    <span className="font-mono-num text-xs font-semibold text-slate-400">
                      .pdf
                    </span>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700">
                    {t.pageSizeLabel}
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
                    {(['a4', 'fit', 'letter'] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setPageSize(option)}
                        className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          pageSize === option
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t.pageSizes[option]}
                      </button>
                    ))}
                  </div>
                </div>

                {pageSize !== 'fit' && (
                  <div>
                    <span className="block text-xs font-semibold text-slate-700">
                      {t.marginLabel}
                    </span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
                      {(['none', 'small', 'medium'] as const).map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setMargin(option)}
                          className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                            margin === option
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {t.margins[option]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <span className="block text-xs font-semibold text-slate-700">
                    {t.qualityLabel}
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
                    {(['compact', 'balanced', 'high'] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setQuality(option)}
                        className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          quality === option
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t.qualities[option]}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    {t.qualityHints[quality]}
                  </p>
                </div>

                {/* Desktop primary create CTA */}
                <button
                  type="button"
                  onClick={handleCreateAndSavePdf}
                  disabled={photos.length === 0 || isGenerating}
                  className="hidden h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 active:scale-[0.98] lg:flex focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>{t.creatingPdf}</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>{t.createPdf}</span>
                    </>
                  )}
                </button>
              </div>
            </section>

            {/* Recent Exports List */}
            {recentExports.length > 0 && (
              <section
                id="recent"
                className="rounded-2xl border border-slate-200 bg-white p-5"
              >
                <h2 className="text-sm font-bold text-slate-900">{t.recentTitle}</h2>
                <p className="mt-0.5 text-xs text-slate-500">{t.recentHint}</p>

                <ul className="mt-3 divide-y divide-slate-100">
                  {recentExports.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800">
                          {item.fileName}
                        </p>
                        <p className="mt-0.5 font-mono-num text-slate-500">
                          {t.selectedCount(item.pageCount)}
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          {formatBytes(item.sizeBytes)}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono-num text-[11px] text-slate-400">
                        {new Date(item.createdAt).toLocaleTimeString(
                          lang === 'bn' ? 'bn-BD' : 'en-US',
                          { hour: '2-digit', minute: '2-digit' }
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      </main>

      {/* Mobile Sticky Bottom CTA Bar (<= 15% combined viewport height with 52px header) */}
      {photos.length > 0 && !previewPdf && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 pt-2.5 pb-safe backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={handleCreateAndSavePdf}
            disabled={isGenerating}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 text-sm font-semibold text-white shadow-sm transition-transform hover:bg-red-700 disabled:bg-slate-300 active:scale-[0.98]"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{t.creatingPdf}</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>
                  {t.createPdf} ({photos.length})
                </span>
              </>
            )}
          </button>
        </div>
      )}

      {/* In-App PDF Viewer Modal */}
      <PdfPreviewModal
        pdf={previewPdf}
        lang={lang}
        onClose={() => setPreviewPdf(null)}
        onShare={handleSharePdf}
      />
    </div>
  );
}
