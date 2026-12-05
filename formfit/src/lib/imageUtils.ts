import type { ImageInfo, OutputFormat, Preset, ResizeMode } from './types';
import { ImageEngineError } from './types';

export const BUILT_IN_PRESETS: Preset[] = [
  { id: 'whatsapp-photo', name: 'Messaging photo (100 KB)', maxBytes: 100 * 1024, format: 'jpeg', builtIn: true },
  { id: 'email-attachment', name: 'Email attachment (1 MB)', maxBytes: 1024 * 1024, format: 'jpeg', builtIn: true },
  { id: 'web-upload', name: 'Web upload (500 KB)', maxBytes: 500 * 1024, format: 'jpeg', builtIn: true },
  { id: 'passport-600', name: 'ID photo 600×600', format: 'jpeg', maxDimension: 600, builtIn: true },
  { id: 'avatar-256', name: 'Avatar 256×256', format: 'png', maxDimension: 256, builtIn: true },
  { id: 'hd-1080', name: 'HD 1080p long edge', format: 'jpeg', maxDimension: 1080, builtIn: true },
];

export const FORMAT_MIME: Record<OutputFormat, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export const SUPPORTED_INPUT_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/heic',
  'image/heif',
  'image/avif',
  'image/tiff',
]);

export const SUPPORTED_INPUT_EXT = new Set([
  'jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif', 'avif', 'tif', 'tiff',
]);

export const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  pdf: 'application/pdf',
};

/** MIME type from a file name or uri, defaulting to JPEG for extension-less images. */
export function mimeTypeForFile(fileNameOrUri: string): string {
  const clean = fileNameOrUri.split('?')[0];
  return MIME_BY_EXT[getExtension(clean)] ?? 'image/jpeg';
}

/** Refuse inputs the compressor cannot read, before any work is done. */
export function guardSupported(fileName: string | undefined, mimeType: string | undefined): void {
  const name = fileName ?? 'image';
  if (!isSupportedInput(name, mimeType)) {
    throw new ImageEngineError(`“${name}” is not a supported image format.`, 'UNSUPPORTED_FORMAT');
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Label for a target-size chip: whole megabytes from 1024 KB upward, kilobytes below. */
export function sizeOptionLabel(kb: number): string {
  if (!Number.isFinite(kb) || kb < 0) return '—';
  if (kb >= 1024) {
    const mb = kb / 1024;
    return `${Number.isInteger(mb) ? mb : Number(mb.toFixed(1))} MB`;
  }
  return `${kb} KB`;
}

export function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx + 1).toLowerCase() : '';
}

export function isSupportedInput(fileName: string, mimeType?: string): boolean {
  if (mimeType && SUPPORTED_INPUT_MIME.has(mimeType)) return true;
  return SUPPORTED_INPUT_EXT.has(getExtension(fileName));
}

/** Minimum bytes any real encoded file of this format occupies (headers, containers). */
export function formatMinimumFileBytes(format: OutputFormat): number {
  switch (format) {
    case 'jpeg':
      return 400;
    case 'webp':
      return 60;
    case 'png':
      return 70;
  }
}

/** Decide whether the requested size target can be met at all. A target below the format's minimum file overhead can never be met. */
export function isTargetAchievable(maxBytes: number, format: OutputFormat): boolean {
  return maxBytes >= formatMinimumFileBytes(format);
}

export interface PresetDraft {
  name: string;
  maxKB: string;
  longEdge: string;
}

export type PresetDraftResult =
  | { ok: true; name: string; maxBytes?: number; maxDimension?: number }
  | { ok: false; error: string };

/** Validate the new-preset form: a field that is filled in must parse to a positive number, and at least one constraint is required. */
export function validatePresetDraft(draft: PresetDraft): PresetDraftResult {
  const name = draft.name.trim();
  if (!name) return { ok: false, error: 'Give the preset a name.' };

  const hasSize = draft.maxKB.trim() !== '';
  const hasEdge = draft.longEdge.trim() !== '';
  const kb = Number(draft.maxKB.replace(/[^0-9.]/g, ''));
  const edge = Number(draft.longEdge.replace(/[^0-9]/g, ''));
  const sizeValid = hasSize && Number.isFinite(kb) && kb > 0;
  const edgeValid = hasEdge && Number.isFinite(edge) && edge > 0;

  if ((hasSize && !sizeValid) || (hasEdge && !edgeValid) || (!hasSize && !hasEdge)) {
    return { ok: false, error: 'Set a max file size, a long edge, or both.' };
  }

  return {
    ok: true,
    name: name.slice(0, 40),
    maxBytes: sizeValid ? Math.round(kb * 1024) : undefined,
    maxDimension: edgeValid ? Math.floor(edge) : undefined,
  };
}

/** Compute target dimensions for a resize mode, clamped to maxDimension and aspect-correct. */
export function computeTargetDimensions(
  original: { width: number; height: number },
  resize?: ResizeMode,
  maxDimension?: number,
): { width: number; height: number } {
  let { width, height } = original;

  if (resize) {
    switch (resize.kind) {
      case 'exact': {
        if (resize.width < 1 || resize.height < 1) {
          throw new ImageEngineError('Dimensions must be at least 1px', 'INVALID_INPUT');
        }
        width = resize.width;
        height = resize.height;
        break;
      }
      case 'percentage': {
        if (resize.percent <= 0 || resize.percent > 500) {
          throw new ImageEngineError('Percentage must be between 1 and 500', 'INVALID_INPUT');
        }
        const scale = resize.percent / 100;
        width = Math.max(1, Math.round(original.width * scale));
        height = Math.max(1, Math.round(original.height * scale));
        break;
      }
      case 'longEdge': {
        if (!Number.isFinite(resize.edge) || resize.edge < 1) {
          throw new ImageEngineError('The long edge must be at least 1px', 'INVALID_INPUT');
        }
        const scale = Math.min(1, resize.edge / Math.max(original.width, original.height));
        width = Math.max(1, Math.round(original.width * scale));
        height = Math.max(1, Math.round(original.height * scale));
        break;
      }
      case 'preset': {
        const preset = BUILT_IN_PRESETS.find((p) => p.id === resize.presetId);
        if (preset?.maxDimension && Math.max(width, height) > 0) {
          const scale = Math.min(1, preset.maxDimension / Math.max(width, height));
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }
        break;
      }
    }
  }

  if (maxDimension && Math.max(width, height) > maxDimension) {
    const scale = maxDimension / Math.max(width, height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }

  return { width: Math.round(width), height: Math.round(height) };
}

export function ratioLabel(width: number, height: number): string {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(width, height) || 1;
  const w = width / d;
  const h = height / d;
  if (w > 20 || h > 20) return (width / height).toFixed(2) + ':1';
  return `${w}:${h}`;
}

export function savingsLabel(original: ImageInfo, result: { sizeBytes: number }): string {
  const diff = original.sizeBytes - result.sizeBytes;
  if (diff <= 0) return 'no savings';
  const pct = Math.round((diff / original.sizeBytes) * 100);
  return `${pct}% smaller`;
}
