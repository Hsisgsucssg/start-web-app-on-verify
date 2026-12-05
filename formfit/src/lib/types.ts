export type OutputFormat = 'jpeg' | 'png' | 'webp';

export type ResizeMode =
  | { kind: 'exact'; width: number; height: number }
  | { kind: 'percentage'; percent: number }
  | { kind: 'longEdge'; edge: number }
  | { kind: 'preset'; presetId: string };

export interface ImageInfo {
  width: number;
  height: number;
  sizeBytes: number;
  uri: string;
  mimeType?: string;
  fileName?: string;
}

export interface CompressRequest {
  /** Original local file URI */
  uri: string;
  /** Target maximum size in bytes; omit to keep original */
  maxBytes?: number;
  format?: OutputFormat;
  resize?: ResizeMode;
  /** 0-100; default 80 when no maxBytes given */
  quality?: number;
  /** Strip metadata (image-manipulator strips EXIF by default when compressing) */
  stripMetadata?: boolean;
  /** Output pixel size cap — safety valve for absurd inputs */
  maxDimension?: number;
}

export interface ProcessedImage {
  uri: string;
  width: number;
  height: number;
  sizeBytes: number;
  format: OutputFormat;
  quality: number;
  original: ImageInfo;
}

export interface Preset {
  id: string;
  name: string;
  maxBytes?: number;
  format?: OutputFormat;
  maxDimension?: number;
  builtIn: boolean;
}

export interface HistoryEntry {
  id: string;
  timestamp: number;
  sourceName: string;
  originalBytes: number;
  resultBytes: number;
  format: OutputFormat;
  width: number;
  height: number;
  uri: string;
}

export class ImageEngineError extends Error {
  constructor(
    message: string,
    public readonly code:
      | 'IMPOSSIBLE_TARGET'
      | 'UNSUPPORTED_FORMAT'
      | 'INVALID_INPUT'
      | 'MANIPULATOR_FAILED'
      | 'OUTPUT_TOO_LARGE'
      | 'PERMISSION_DENIED',
  ) {
    super(message);
    this.name = 'ImageEngineError';
  }
}
