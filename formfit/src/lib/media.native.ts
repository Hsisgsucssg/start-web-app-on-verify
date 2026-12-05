import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import * as Haptics from 'expo-haptics';
import { ImageEngineError } from './types';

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

function toPicked(asset: ImagePicker.ImagePickerAsset, fallback?: string): PickedImage {
  return {
    uri: asset.uri,
    fileName: asset.fileName ?? fallback,
    mimeType: asset.mimeType ?? undefined,
    sizeBytes: asset.fileSize ?? undefined,
  };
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
  return result.assets.map((asset) => toPicked(asset));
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

export function hapticLight(): void {
  void Haptics.selectionAsync().catch(() => undefined);
}
