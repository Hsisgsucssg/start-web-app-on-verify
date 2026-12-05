import { Image as RNImage } from 'react-native';
import { ImageEngineError } from './types';
import type { CompressRequest, ImageInfo, OutputFormat, ProcessedImage } from './types';
import { computeTargetDimensions, isTargetAchievable } from './imageUtils';
import type { EngineDeps, FileStat, ManipulatedFile, ResizeAction } from './fileOps.types';

export type { EngineDeps } from './fileOps.types';

const QUALITY_START = 80;
const QUALITY_MIN = 30;
const QUALITY_STEP = 10;
const SCALE_STEPS = [0.85, 0.7, 0.55, 0.4];

const RESIZE_HINTS = ['Resizing the image first', 'Lowering the quality', 'Trying a smaller size'];

function dimensionsFrom(stat: FileStat | null, fallback: { width: number; height: number }) {
  if (stat && stat.width > 0 && stat.height > 0) return { width: stat.width, height: stat.height };
  return fallback;
}

function measureImage(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    RNImage.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      () => reject(new ImageEngineError('Could not read the image dimensions.', 'MANIPULATOR_FAILED')),
    );
  });
}

async function readImageInfo(uri: string, deps: EngineDeps): Promise<ImageInfo> {
  const stat = await deps.getInfo(uri);
  if (!stat || !stat.exists) {
    throw new ImageEngineError('That image is no longer available. Pick it again.', 'INVALID_INPUT');
  }
  const fallback =
    stat.width > 0 && stat.height > 0 ? { width: stat.width, height: stat.height } : await measureImage(uri);
  const { width, height } = dimensionsFrom(stat, fallback);
  return { uri, width, height, sizeBytes: stat.size };
}

async function runManipulator(
  deps: EngineDeps,
  uri: string,
  actions: ResizeAction[],
  format: OutputFormat,
  quality: number,
): Promise<ManipulatedFile> {
  try {
    const result = await deps.manipulate(uri, actions, { compress: quality / 100, format });
    if (typeof result.sizeBytes !== 'number' || Number.isNaN(result.sizeBytes)) {
      const stat = await deps.getInfo(result.uri);
      return { ...result, sizeBytes: stat?.size ?? 0 };
    }
    return result;
  } catch (error) {
    if (error instanceof ImageEngineError) throw error;
    const detail = error instanceof Error ? error.message : String(error);
    throw new ImageEngineError(`The image could not be re-encoded: ${detail}`, 'MANIPULATOR_FAILED');
  }
}

/** Drop an intermediate output so its temp file or blob URL does not leak. */
function release(deps: EngineDeps, uri: string | null): void {
  if (uri && deps.releaseTemp) deps.releaseTemp(uri);
}

export async function processImage(request: CompressRequest, deps: EngineDeps): Promise<ProcessedImage> {
  const { uri, format = 'jpeg' } = request;
  if (!uri) throw new ImageEngineError('Pick an image first.', 'INVALID_INPUT');
  if (request.maxBytes !== undefined && request.maxBytes <= 0) {
    throw new ImageEngineError('The size target must be a positive number of bytes.', 'INVALID_INPUT');
  }
  if (request.maxBytes !== undefined && !isTargetAchievable(request.maxBytes, format)) {
    throw new ImageEngineError(
      `No ${format.toUpperCase()} file can be as small as ${request.maxBytes} bytes.`,
      'IMPOSSIBLE_TARGET',
    );
  }

  const original = await readImageInfo(uri, deps);
  const target = computeTargetDimensions(original, request.resize, request.maxDimension);
  const actions: ResizeAction[] = [{ resize: { width: target.width, height: target.height } }];

  let quality = QUALITY_START;
  let finalWidth = target.width;
  let finalHeight = target.height;
  let result = await runManipulator(deps, uri, actions, format, quality);

  if (request.maxBytes !== undefined && result.sizeBytes > request.maxBytes) {
    const qualities = buildQualitySteps(QUALITY_START, QUALITY_MIN, QUALITY_STEP);
    for (const nextQuality of qualities) {
      const next = await runManipulator(deps, uri, actions, format, nextQuality);
      release(deps, result.uri);
      result = next;
      quality = nextQuality;
      if (result.sizeBytes <= request.maxBytes) break;
    }
  }

  if (request.maxBytes !== undefined && result.sizeBytes > request.maxBytes) {
    for (const scale of SCALE_STEPS) {
      const width = Math.max(1, Math.round(target.width * scale));
      const height = Math.max(1, Math.round(target.height * scale));
      const next = await runManipulator(
        deps,
        uri,
        [{ resize: { width, height } }],
        format,
        QUALITY_MIN + 20,
      );
      release(deps, result.uri);
      result = next;
      finalWidth = width;
      finalHeight = height;
      if (result.sizeBytes <= request.maxBytes) break;
    }
  }

  if (request.maxBytes !== undefined && result.sizeBytes > request.maxBytes) {
    release(deps, result.uri);
    throw new ImageEngineError(
      `Could not fit under ${request.maxBytes} bytes. ${RESIZE_HINTS.join('. ')}.`,
      'OUTPUT_TOO_LARGE',
    );
  }

  return {
    uri: result.uri,
    width: finalWidth,
    height: finalHeight,
    sizeBytes: result.sizeBytes,
    format,
    quality,
    original,
  };
}

function buildQualitySteps(start: number, min: number, step: number): number[] {
  const steps: number[] = [];
  for (let q = start - step; q >= min; q -= step) steps.push(q);
  return steps;
}
