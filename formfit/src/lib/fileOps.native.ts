import * as FileSystem from 'expo-file-system/legacy';
import { File } from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import type { EngineDeps, FileStat, ManipulateOptions, PlatformFiles, ResizeAction } from './fileOps.types';
import type { OutputFormat } from './types';
import { mimeTypeForFile } from './imageUtils';

const SAVE_FORMAT: Record<OutputFormat, ImageManipulator.SaveFormat> = {
  jpeg: ImageManipulator.SaveFormat.JPEG,
  png: ImageManipulator.SaveFormat.PNG,
  webp: ImageManipulator.SaveFormat.WEBP,
};

const FORM_FIT_DIR = 'formfit/';

function toFileUrl(uri: string): string {
  return uri.startsWith('file://') ? uri : `file://${uri}`;
}

export async function statFile(uri: string): Promise<FileStat | null> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info || !('exists' in info) || !info.exists) return null;
    const known = info as { exists: true; size?: number; width?: number; height?: number };
    let size = known.size;
    if (typeof size !== 'number') {
      // SDK 58: legacy getInfoAsync no longer returns size — use the new File API.
      try {
        size = new File(toFileUrl(uri)).size ?? 0;
      } catch {
        size = 0;
      }
    }
    return { exists: true, size, width: known.width ?? 0, height: known.height ?? 0 };
  } catch {
    return null;
  }
}

async function manipulate(
  uri: string,
  actions: ResizeAction[],
  options: ManipulateOptions,
) {
  const out = await ImageManipulator.manipulateAsync(uri, actions, {
    compress: options.compress,
    format: SAVE_FORMAT[options.format],
  });
  const stat = await statFile(out.uri);
  return { uri: out.uri, width: out.width, height: out.height, sizeBytes: stat?.size ?? 0 };
}

export const engineDeps: EngineDeps = {
  manipulate,
  getInfo: statFile,
  releaseTemp: (uri) => {
    if (!FileSystem.cacheDirectory || !uri.startsWith(FileSystem.cacheDirectory)) return;
    void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
  },
};

function targetDirectory(): string {
  return `${FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? ''}${FORM_FIT_DIR}`;
}

function safeBaseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 40) || 'image';
}

export async function storeOutput(tempUri: string, fileName: string, extension: string) {
  const dir = targetDirectory();
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
  const dest = `${dir}${Date.now()}-${safeBaseName(fileName)}.${extension}`;
  try {
    await FileSystem.moveAsync({ from: tempUri, to: dest });
  } catch {
    await FileSystem.copyAsync({ from: tempUri, to: dest });
  }
  const stat = await statFile(dest);
  return { uri: dest, sizeBytes: stat?.size ?? 0 };
}

export async function readFileBase64(uri: string): Promise<{ data: string; mimeType: string }> {
  const data = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  return { data, mimeType: mimeTypeForFile(uri) };
}

export async function fileSizeBytes(uri: string): Promise<number> {
  return (await statFile(uri))?.size ?? 0;
}

export async function deleteFile(uri: string): Promise<void> {
  if (!uri.includes(`/${FORM_FIT_DIR}`)) return;
  await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
}

export async function resolveDisplayUri(uri: string): Promise<string> {
  return uri;
}

export async function fetchBlob(uri: string): Promise<Blob> {
  const res = await fetch(uri);
  if (!res.ok) throw new Error(`Cannot read ${uri}`);
  return res.blob();
}

export async function storedFileInfo(uri: string) {
  const sizeBytes = await fileSizeBytes(uri);
  return { name: uri.split('/').pop() ?? 'image', mimeType: mimeTypeForFile(uri), sizeBytes };
}

export const platformFiles: PlatformFiles = {
  engineDeps,
  storeOutput,
  readFileBase64,
  fileSizeBytes,
  deleteFile,
  resolveDisplayUri,
  fetchBlob,
  storedFileInfo,
};
