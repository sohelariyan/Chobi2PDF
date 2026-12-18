import React, { useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, RotateCw, Trash2 } from 'lucide-react';
import type { Language, PhotoItem } from '../types/pdf';
import { getCopy } from '../i18n/translations';
import { formatBytes } from '../utils/pdfGenerator';

interface PhotoOrderListProps {
  photos: PhotoItem[];
  lang: Language;
  onMove: (index: number, direction: -1 | 1) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onRotate: (id: string) => void;
  onRemove: (id: string) => void;
}

export const PhotoOrderList: React.FC<PhotoOrderListProps> = ({
  photos,
  lang,
  onMove,
  onReorder,
  onRotate,
  onRemove,
}) => {
  const t = getCopy(lang);
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  const handleDragStart = (index: number) => {
    setDraggedIdx(index);
  };

  const handleDragOver = (e: React.DragEvent<HTMLLIElement>, index: number) => {
    e.preventDefault();
    if (dragOverIdx !== index) {
      setDragOverIdx(index);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLLIElement>, toIndex: number) => {
    e.preventDefault();
    if (draggedIdx !== null && draggedIdx !== toIndex) {
      onReorder(draggedIdx, toIndex);
    }
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const handleDragEnd = () => {
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  return (
    <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
      {photos.map((photo, index) => {
        const isFirst = index === 0;
        const isLast = index === photos.length - 1;
        const isDragging = draggedIdx === index;
        const isDropTarget = dragOverIdx === index && draggedIdx !== index;

        return (
          <li
            key={photo.id}
            draggable
            onDragStart={() => handleDragStart(index)}
            onDragOver={(e) => handleDragOver(e, index)}
            onDrop={(e) => handleDrop(e, index)}
            onDragEnd={handleDragEnd}
            className={`flex items-center gap-3 p-3 transition-colors sm:gap-4 sm:p-4 ${
              isDragging ? 'opacity-50 bg-slate-50' : ''
            } ${isDropTarget ? 'bg-red-50/70' : ''}`}
          >
            <div
              className="hidden cursor-grab text-slate-400 hover:text-slate-600 active:cursor-grabbing sm:flex sm:h-11 sm:w-8 sm:items-center sm:justify-center"
              aria-hidden="true"
            >
              <GripVertical className="h-5 w-5" />
            </div>

            <button
              type="button"
              onClick={() => onRotate(photo.id)}
              title={t.rotate}
              aria-label={`${t.rotate} (${photo.name})`}
              className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 sm:h-20 sm:w-20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <img
                src={photo.previewUrl}
                alt={photo.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-150"
                style={{ transform: `rotate(${photo.rotation}deg)` }}
              />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="font-mono-num text-xs font-semibold text-red-600">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  {t.pageLabel(index + 1)}
                </span>
              </div>
              <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                {photo.name}
              </p>
              <p className="mt-0.5 font-mono-num text-xs text-slate-500">
                {photo.width} × {photo.height}
                <span className="mx-1.5" aria-hidden="true">·</span>
                {formatBytes(photo.sizeBytes)}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => onMove(index, -1)}
                disabled={isFirst}
                title={t.moveUp}
                aria-label={`${t.moveUp} (${t.pageLabel(index + 1)})`}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-red-600"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onMove(index, 1)}
                disabled={isLast}
                title={t.moveDown}
                aria-label={`${t.moveDown} (${t.pageLabel(index + 1)})`}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-red-600"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onRotate(photo.id)}
                title={t.rotate}
                aria-label={`${t.rotate} (${photo.name})`}
                className="hidden h-11 w-11 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 active:scale-95 sm:flex focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-red-600"
              >
                <RotateCw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onRemove(photo.id)}
                title={t.remove}
                aria-label={`${t.remove} (${photo.name})`}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
};
