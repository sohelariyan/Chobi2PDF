export type Language = 'bn' | 'en';

export type PageSizeOption = 'a4' | 'letter' | 'fit';
export type MarginOption = 'none' | 'small' | 'medium';
export type QualityOption = 'compact' | 'balanced' | 'high';

export interface PhotoItem {
  id: string;
  file: File;
  name: string;
  sizeBytes: number;
  previewUrl: string;
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
}

export interface PdfGenerationOptions {
  fileName: string;
  pageSize: PageSizeOption;
  margin: MarginOption;
  quality: QualityOption;
}

export interface GeneratedPdf {
  id: string;
  fileName: string;
  pageCount: number;
  sizeBytes: number;
  originalSizeBytes: number;
  createdAt: number;
  blob: Blob;
  url: string;
  file: File;
}

export interface RecentPdfMeta {
  id: string;
  fileName: string;
  pageCount: number;
  sizeBytes: number;
  createdAt: number;
}
