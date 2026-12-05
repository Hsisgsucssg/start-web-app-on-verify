import * as FileSystem from 'expo-file-system/legacy';
import { File } from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import { Image as RNImage } from 'react-native';
import { ImageEngineError } from './types';
import type { CompressRequest, ImageInfo, OutputFormat, ProcessedImage } from './types';
import { FORMAT_MIME, computeTargetDimensions, isTargetAchievable } from './imageUtils';

export type ManipulateAsync = typeof ImageManipulator.manipulateAsync;
export type GetInfoAsync = typeof FileSystem.getInfoAsync;

export interface EngineDeps {
  manipulate: ManipulateAsync;
  getInfo: GetInfoAsync;
}

/**
 * Process one image against a CompressRequest.
 *
 * Strategy: if maxBytes is set, iterate a quality ladder then a downscale
 * ladder until the output fits, the floor is reached, or the target is
 * provably impossible (throws IMPOSSIBLE_TARGET for absurdly small targets,
 * OUTPUT_TOO_LARGE when the ladder is exhausted).
 */
export async function processImage(request: CompressRequest, deps: EngineDeps): Promise<ProcessedImage> {
  const format: OutputFormat = request.format ?? 'jpeg';
  if (!FORMAT_MIME[format]) {
    throw new ImageEngineError(`Unsupported output format: ${format}`, 'UNSUPPORTED_FORMAT');
  }

  const original = await withDimensions(request.uri, await readImageInfo(request.uri, deps.getInfo));
  const target = computeTargetDimensions(
    { width: original.width, height: original.height },
    request.resize,
    request.maxDimension,
  );

  if (request.maxBytes !== undefined) {
    if (!isTargetAchievable(request.maxBytes, format)) {
      throw new ImageEngineError(
        `Target of ${request.maxBytes} bytes is below the minimum possible ${format} file`,
        'IMPOSSIBLE_TARGET',
      );
    }
  }

  const baseActions: ImageManipulator.Action[] = [];
  const canResize = original.width > 0 && original.height > 0 && target.width > 0 && target.height > 0;
  if (canResize && (target.width !== original.width || target.height !== original.height)) {
    baseActions.push({ resize: { width: target.width, height: target.height } });
  }

  const hasSizeTarget = request.maxBytes !== undefined;
  let quality = request.quality ?? (hasSizeTarget ? 90 : 80);
  let width = canResize ? target.width : original.width;
  let height = canResize ? target.height : original.height;

  let result = await runManipulator(deps, request.uri, baseActions, format, quality);
  if (!width || !height) {
    width = result.width;
    height = result.height;
  }

  if (hasSizeTarget) {
    const maxBytes = request.maxBytes!;
    // Quality ladder, then progressive downscale ladder.
    const qualityLadder = [70, 50, 35, 20, 10];
    const scaleLadder = [0.85, 0.7, 0.55, 0.4];

    for (const q of qualityLadder) {
      if (result.sizeBytes <= maxBytes) break;
      quality = q;
      result = await runManipulator(deps, request.uri, baseActions, format, quality);
    }

    for (const scale of scaleLadder) {
      if (result.sizeBytes <= maxBytes) break;
      if (!canResize) break;
      width = Math.max(1, Math.round(target.width * scale));
      height = Math.max(1, Math.round(target.height * scale));
      const actions: ImageManipulator.Action[] = [{ resize: { width, height } }];
      result = await runManipulator(deps, request.uri, actions, format, quality);
    }

    if (result.sizeBytes > maxBytes) {
      throw new ImageEngineError(
        `Could not reach ${(maxBytes / 1024).toFixed(0)} KB without destroying the image`,
        'OUTPUT_TOO_LARGE',
      );
    }
  }

  return {
    uri: result.uri,
    width,
    height,
    sizeBytes: result.sizeBytes,
    format,
    quality,
    original,
  };
}

async function withDimensions(uri: string, info: ImageInfo): Promise<ImageInfo> {
  if (info.width > 0 && info.height > 0) return info;
  const measured = await measureImage(uri);
  if (measured) return { ...info, ...measured };
  return info;
}

/** SDK 58's getInfoAsync reports size but not pixel dimensions — ask the image loader. */
async function measureImage(uri: string): Promise<{ width: number; height: number } | null> {
  try {
    return await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), 5000);
      RNImage.getSize(
        uri,
        (width, height) => {
          clearTimeout(timer);
          resolve(width > 0 && height > 0 ? { width, height } : null);
        },
        () => {
          clearTimeout(timer);
          resolve(null);
        },
      );
    });
  } catch {
    return null;
  }
}

async function readImageInfo(uri: string, getInfo: GetInfoAsync): Promise<ImageInfo> {
  if (!uri || typeof uri !== 'string') {
    throw new ImageEngineError('A file URI is required', 'INVALID_INPUT');
  }
  const info = await getInfo(uri);
  if (!info || !('exists' in info) || !info.exists) {
    throw new ImageEngineError(`Cannot read file: ${uri}`, 'MANIPULATOR_FAILED');
  }
  const fi = info as { exists: true; size?: number; width?: number; height?: number };
  let sizeBytes = fi.size;
  if (sizeBytes === undefined) {
    // SDK 58: legacy getInfoAsync no longer returns size — use the new File API.
    try {
      const f = new File(uri.startsWith('file://') ? uri : `file://${uri}`);
      sizeBytes = f.size ?? 0;
    } catch {
      sizeBytes = 0;
    }
  }
  return {
    uri,
    width: fi.width ?? 0,
    height: fi.height ?? 0,
    sizeBytes,
  };
}

async function runManipulator(
  deps: EngineDeps,
  uri: string,
  actions: ImageManipulator.Action[],
  format: OutputFormat,
  quality: number,
): Promise<{ uri: string; sizeBytes: number; width: number; height: number }> {
  try {
    const out = await deps.manipulate(uri, actions, {
      compress: quality / 100,
      format: format === 'webp' ? ImageManipulator.SaveFormat.WEBP : format === 'png' ? ImageManipulator.SaveFormat.PNG : ImageManipulator.SaveFormat.JPEG,
    });
    let sizeBytes = 0;
    try {
      const info = await deps.getInfo(out.uri);
      sizeBytes = (info as { size?: number } | null)?.size ?? 0;
    } catch {
      sizeBytes = 0;
    }
    if (!sizeBytes) {
      try {
        sizeBytes = new File(out.uri).size ?? 0;
      } catch {
        sizeBytes = 0;
      }
    }
    return {
      uri: out.uri,
      sizeBytes,
      width: out.width,
      height: out.height,
    };
  } catch (err) {
    throw new ImageEngineError(
      `Image processing failed: ${err instanceof Error ? err.message : String(err)}`,
      'MANIPULATOR_FAILED',
    );
  }
}
