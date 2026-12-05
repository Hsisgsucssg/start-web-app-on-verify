import * as FileSystem from 'expo-file-system/legacy';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import * as Haptics from 'expo-haptics';
import { ImageEngineError } from './types';
import { isSupportedInput } from './imageUtils';

export interface PickedImage {
  uri: string;
  fileName?: string;
  mimeType?: string;
}

export interface SaveResult {
  ok: boolean;
  message: string;
}

function toPicked(asset: ImagePicker.ImagePickerAsset): PickedImage {
  return { uri: asset.uri, fileName: asset.fileName ?? undefined, mimeType: asset.mimeType ?? undefined };
}

export async function pickImagesFromLibrary(multiple = false): Promise<PickedImage[]> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new ImageEngineError('Photo library access was denied. Allow it in system settings.', 'PERMISSION_DENIED');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: multiple,
    selectionLimit: multiple ? 10 : 1,
    quality: 1,
    exif: false,
  });
  if (result.canceled) return [];
  return result.assets.map(toPicked);
}

export async function pickImageFromLibrary(): Promise<PickedImage | null> {
  const [first] = await pickImagesFromLibrary(false);
  return first ?? null;
}

export async function pickImageFromCamera(): Promise<PickedImage | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    throw new ImageEngineError('Camera access was denied. Allow it in system settings.', 'PERMISSION_DENIED');
  }
  const result = await ImagePicker.launchCameraAsync({ quality: 1, exif: false });
  if (result.canceled || result.assets.length === 0) return null;
  return toPicked(result.assets[0]);
}

export async function pickDocument(): Promise<PickedImage | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'image/*',
    copyToCacheDirectory: true,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  return { uri: asset.uri, fileName: asset.name, mimeType: asset.mimeType };
}

export async function saveToLibrary(uri: string): Promise<SaveResult> {
  const perm = await MediaLibrary.requestPermissionsAsync();
  if (!perm.granted) {
    return { ok: false, message: 'Gallery access was denied, so nothing was saved.' };
  }
  try {
    await MediaLibrary.Asset.create(uri);
    return { ok: true, message: 'Saved to your gallery.' };
  } catch (err) {
    return {
      ok: false,
      message: `Could not save to gallery: ${err instanceof Error ? err.message : 'unknown error'}`,
    };
  }
}

export async function shareFile(uri: string, mimeType?: string): Promise<SaveResult> {
  if (!(await Sharing.isAvailableAsync())) {
    return { ok: false, message: 'Sharing is not available on this device.' };
  }
  try {
    await Sharing.shareAsync(uri, mimeType ? { mimeType } : undefined);
    return { ok: true, message: 'Shared.' };
  } catch (err) {
    return {
      ok: false,
      message: `Sharing failed: ${err instanceof Error ? err.message : 'unknown error'}`,
    };
  }
}

/**
 * Destination for processed files. Documents (not cache) so history entries
 * survive the OS clearing cache, and so "share" still has a file to point at.
 */
export async function outputFileUri(fileName: string, format: string): Promise<string> {
  const dir = `${FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? ''}formfit/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
  const ext = format === 'jpeg' ? 'jpg' : format;
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 40) || 'image';
  return `${dir}${Date.now()}-${base}.${ext}`;
}

export async function fileSizeBytes(uri: string): Promise<number> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    return ('size' in info && typeof info.size === 'number') ? info.size : 0;
  } catch {
    return 0;
  }
}

export async function deleteFile(uri: string): Promise<void> {
  if (!uri.includes('/formfit/')) return;
  await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
}

export function guardSupported(fileName: string | undefined, mimeType: string | undefined): void {
  const name = fileName ?? 'image';
  if (!isSupportedInput(name, mimeType)) {
    throw new ImageEngineError(`“${name}” is not a supported image format.`, 'UNSUPPORTED_FORMAT');
  }
}

export function hapticLight(): void {
  void Haptics.selectionAsync().catch(() => undefined);
}
