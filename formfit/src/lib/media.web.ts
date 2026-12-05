import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { ImageEngineError } from './types';
import { fetchBlob, resolveDisplayUri, storedFileInfo } from './fileOps.web';

export interface PickedImage {
  uri: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
}

export interface SaveResult {
  ok: boolean;
  message: string;
}

export { guardSupported } from './imageUtils';

function toPicked(asset: ImagePicker.ImagePickerAsset, fallbackName?: string): PickedImage {
  const file = (asset as { file?: File }).file;
  return {
    uri: asset.uri,
    fileName: asset.fileName ?? file?.name ?? fallbackName,
    mimeType: asset.mimeType ?? file?.type ?? undefined,
    sizeBytes: asset.fileSize ?? file?.size ?? undefined,
  };
}

export async function pickImagesFromLibrary(multiple = false): Promise<PickedImage[]> {
  // The browser asks for file access itself; there is no permission API to call here.
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: multiple,
    selectionLimit: multiple ? 10 : 1,
    quality: 1,
    exif: false,
  });
  if (result.canceled) return [];
  return result.assets.map((asset) => toPicked(asset));
}

export async function pickImageFromLibrary(): Promise<PickedImage | null> {
  const [first] = await pickImagesFromLibrary(false);
  return first ?? null;
}

export async function pickImageFromCamera(): Promise<PickedImage | null> {
  try {
    const result = await ImagePicker.launchCameraAsync({ quality: 1, exif: false });
    if (result.canceled || result.assets.length === 0) return null;
    return toPicked(result.assets[0], 'camera.jpg');
  } catch {
    throw new ImageEngineError(
      'This browser has no camera capture. Pick the photo from your device instead.',
      'PERMISSION_DENIED',
    );
  }
}

export async function pickDocument(): Promise<PickedImage | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'image/*',
    copyToCacheDirectory: false,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0] as DocumentPicker.DocumentPickerAsset & { file?: File };
  return {
    uri: asset.uri,
    fileName: asset.name,
    mimeType: asset.mimeType ?? asset.file?.type,
    sizeBytes: asset.size ?? asset.file?.size,
  };
}

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'application/pdf': 'pdf',
};

function extensionFor(mimeType: string | undefined): string {
  return (mimeType && MIME_EXTENSIONS[mimeType]) || 'bin';
}

async function download(uri: string, suggestedName?: string): Promise<string> {
  const [blob, info] = await Promise.all([fetchBlob(uri), storedFileInfo(uri).catch(() => null)]);
  const name =
    info?.name ?? suggestedName ?? `formfit-${Date.now()}.${extensionFor(info?.mimeType ?? blob.type)}`;
  const objectUrl = await resolveDisplayUri(uri);
  const href = objectUrl || URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (!objectUrl) URL.revokeObjectURL(href);
  return name;
}

export async function saveToLibrary(uri: string): Promise<SaveResult> {
  try {
    const name = await download(uri);
    return { ok: true, message: `Downloaded ${name}.` };
  } catch (err) {
    return {
      ok: false,
      message: `Could not download the file: ${err instanceof Error ? err.message : 'unknown error'}`,
    };
  }
}

export async function shareFile(uri: string, mimeType?: string): Promise<SaveResult> {
  const info = await storedFileInfo(uri).catch(() => null);
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const blob = await fetchBlob(uri);
      const file = new File([blob], info?.name ?? 'formfit.jpg', {
        type: mimeType ?? info?.mimeType ?? blob.type,
      });
      if (typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
        return { ok: true, message: 'Shared.' };
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return { ok: false, message: 'Sharing was cancelled.' };
    }
  }
  try {
    const name = await download(uri);
    return { ok: true, message: `Sharing is not available in this browser, so ${name} was downloaded instead.` };
  } catch (err) {
    return {
      ok: false,
      message: `Sharing failed: ${err instanceof Error ? err.message : 'unknown error'}`,
    };
  }
}

export function hapticLight(): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(10);
}
