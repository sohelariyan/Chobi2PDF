import React from 'react';
import { Download, ExternalLink, Share2, X } from 'lucide-react';
import type { GeneratedPdf, Language } from '../types/pdf';
import { getCopy } from '../i18n/translations';
import { formatBytes } from '../utils/pdfGenerator';

interface PdfPreviewModalProps {
  pdf: GeneratedPdf | null;
  lang: Language;
  onClose: () => void;
  onShare: (pdf: GeneratedPdf) => void;
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  pdf,
  lang,
  onClose,
  onShare,
}) => {
  if (!pdf) return null;
  const t = getCopy(lang);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/70 backdrop-blur-sm sm:items-center sm:justify-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-preview-title"
    >
      <div className="flex h-full w-full flex-col bg-white sm:h-[88vh] sm:max-w-4xl sm:overflow-hidden sm:rounded-3xl sm:shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2 id="pdf-preview-title" className="truncate text-base font-bold text-slate-900">
              {pdf.fileName}
            </h2>
            <p className="font-mono-num text-xs text-slate-500">
              {t.selectedCount(pdf.pageCount)}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {formatBytes(pdf.sizeBytes)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative flex-1 bg-slate-100">
          <iframe
            src={pdf.url}
            title={pdf.fileName}
            className="h-full w-full border-0"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-white px-4 py-3 pb-safe sm:px-6">
          <a
            href={pdf.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span>{t.openPdf}</span>
          </a>
          <button
            type="button"
            onClick={() => onShare(pdf)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>{t.sharePdf}</span>
          </button>
          <a
            href={pdf.url}
            download={pdf.fileName}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{t.downloadAgain}</span>
          </a>
        </div>
      </div>
    </div>
  );
};
