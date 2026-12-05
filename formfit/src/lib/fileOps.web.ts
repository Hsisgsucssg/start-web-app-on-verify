import type {
  EngineDeps,
  FileStat,
  ManipulateOptions,
  PlatformFiles,
  ResizeAction,
} from './fileOps.types';
import { FORMAT_MIME, mimeTypeForFile } from './imageUtils';

/** Scheme for files kept in the browser's own storage (IndexedDB, not the native filesystem). */
export const CACHE_PREFIX = 'formfit-cache://';

const DB_NAME = 'formfit-files';
const DB_VERSION = 1;
const STORE = 'outputs';

export interface WebCanvas {
  width: number;
  height: number;
  getContext(id: '2d'): CanvasRenderingContext2D | null;
  toBlob(callback: (blob: Blob | null) => void, type?: string, quality?: number): void;
}

export interface WebImage {
  source: CanvasImageSource;
  width: number;
  height: number;
}

/** The browser bits the engine needs, injected so the adapter can be tested without a DOM. */
export interface WebCanvasEnv {
  loadImage(uri: string): Promise<WebImage>;
  createCanvas(width: number, height: number): WebCanvas;
}

export function resizePlan(
  actions: ResizeAction[],
  width: number,
  height: number,
): { width: number; height: number } {
  let finalWidth = width;
  let finalHeight = height;
  for (const action of actions) {
    finalWidth = Math.max(1, Math.round(action.resize.width));
    finalHeight = Math.max(1, Math.round(action.resize.height));
  }
  return { width: finalWidth, height: finalHeight };
}

function toBlob(canvas: WebCanvas, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export function createWebEngineDeps(env: WebCanvasEnv): EngineDeps {
  return {
    manipulate: async (uri: string, actions: ResizeAction[], options: ManipulateOptions) => {
      const image = await env.loadImage(uri);
      const target = resizePlan(actions, image.width || 1, image.height || 1);
      const canvas = env.createCanvas(target.width, target.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('This browser could not create a drawing surface.');

      if (options.format !== 'png') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, target.width, target.height);
      }
      ctx.drawImage(image.source, 0, 0, target.width, target.height);

      const mime = FORMAT_MIME[options.format];
      const blob = await toBlob(canvas, mime, options.compress);
      if (!blob) throw new Error('The browser could not encode this image.');
      if (blob.type && blob.type !== mime) {
        throw new Error(`This browser cannot encode ${options.format.toUpperCase()}. Try JPEG or PNG.`);
      }

      return {
        uri: URL.createObjectURL(blob),
        width: target.width,
        height: target.height,
        sizeBytes: blob.size,
      };
    },
    getInfo: statFile,
    releaseTemp: (uri: string) => {
      if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
    },
  };
}

async function statFile(uri: string): Promise<FileStat | null> {
  try {
    const res = await fetch(uri);
    if (!res.ok) return null;
    const blob = await res.blob();
    return { exists: true, size: blob.size, width: 0, height: 0 };
  } catch {
    return null;
  }
}

/* ---------- browser storage (IndexedDB) ---------- */

interface StoredRecord {
  key: string;
  blob: Blob;
  name: string;
  mimeType: string;
  createdAt: number;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser has no local file storage available.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open browser file storage.'));
  });
}

function runRequest<T>(
  mode: IDBTransactionMode,
  handle: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const request = handle(tx.objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('Browser file storage failed.'));
        tx.oncomplete = () => db.close();
      }),
  );
}

function cacheKey(uri: string): string | null {
  return uri.startsWith(CACHE_PREFIX) ? uri.slice(CACHE_PREFIX.length) : null;
}

export function isCacheUri(uri: string): boolean {
  return cacheKey(uri) !== null;
}

const displayUris = new Map<string, string>();

async function getRecord(uri: string): Promise<StoredRecord | null> {
  const key = cacheKey(uri);
  if (!key) return null;
  const record = await runRequest<StoredRecord | undefined>('readonly', (store) => store.get(key));
  return record ?? null;
}

export async function fetchBlob(uri: string): Promise<Blob> {
  if (isCacheUri(uri)) {
    const record = await getRecord(uri);
    if (!record) throw new Error('This file is no longer in browser storage.');
    return record.blob;
  }
  const res = await fetch(uri);
  if (!res.ok) throw new Error('Could not read this file.');
  return res.blob();
}

export async function storeOutput(tempUri: string, fileName: string, extension: string) {
  const blob = await fetchBlob(tempUri);
  const key = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const record: StoredRecord = {
    key,
    blob,
    name: fileName.replace(/\.[^.]+$/, '') + `.${extension}`,
    mimeType: blob.type || mimeTypeForFile(fileName),
    createdAt: Date.now(),
  };
  await runRequest('readwrite', (store) => store.put(record));
  if (tempUri.startsWith('blob:')) URL.revokeObjectURL(tempUri);
  return { uri: `${CACHE_PREFIX}${key}`, sizeBytes: blob.size };
}

export async function resolveDisplayUri(uri: string): Promise<string> {
  if (!isCacheUri(uri)) return uri;
  const existing = displayUris.get(uri);
  if (existing) return existing;
  const record = await getRecord(uri);
  if (!record) return '';
  const url = URL.createObjectURL(record.blob);
  displayUris.set(uri, url);
  return url;
}

export async function storedFileInfo(uri: string) {
  const record = await getRecord(uri);
  if (!record) return null;
  return { name: record.name, mimeType: record.mimeType, sizeBytes: record.blob.size };
}

export async function fileSizeBytes(uri: string): Promise<number> {
  return (await fetchBlob(uri)).size;
}

export async function deleteFile(uri: string): Promise<void> {
  const key = cacheKey(uri);
  if (!key) return;
  const display = displayUris.get(uri);
  if (display) {
    URL.revokeObjectURL(display);
    displayUris.delete(uri);
  }
  await runRequest('readwrite', (store) => store.delete(key)).catch(() => undefined);
}

export async function readFileBase64(uri: string): Promise<{ data: string; mimeType: string }> {
  const blob = await fetchBlob(uri);
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read this file.'));
    reader.readAsDataURL(blob);
  });
  const comma = dataUrl.indexOf(',');
  return { data: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl, mimeType: blob.type || mimeTypeForFile(uri) };
}

/* ---------- browser canvas environment ---------- */

async function loadImageElement(uri: string): Promise<WebImage> {
  const element = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This browser could not open this image.'));
    img.src = uri;
  });
  return {
    source: element,
    width: element.naturalWidth || element.width,
    height: element.naturalHeight || element.height,
  };
}

function createBrowserCanvas(width: number, height: number): WebCanvas {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export const browserCanvasEnv: WebCanvasEnv = {
  loadImage: loadImageElement,
  createCanvas: createBrowserCanvas,
};

export const engineDeps: EngineDeps = createWebEngineDeps(browserCanvasEnv);

/** Re-encode any stored image to JPEG — the PDF builder embeds JPEG pages. */
export async function imageToJpeg(
  uri: string,
  maxEdge: number,
  quality: number,
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const blob = await fetchBlob(uri);
  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = await browserCanvasEnv.loadImage(objectUrl);
    const scale = Math.min(1, maxEdge / Math.max(image.width, image.height || 1));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = createBrowserCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser could not create a drawing surface.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image.source, 0, 0, width, height);
    const jpeg = await toBlob(canvas, 'image/jpeg', quality);
    if (!jpeg) throw new Error('The browser could not encode this page.');
    const bytes = new Uint8Array(await jpeg.arrayBuffer());
    return { bytes, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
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
