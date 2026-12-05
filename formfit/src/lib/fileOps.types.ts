import type { OutputFormat } from './types';

export interface FileStat {
  exists: boolean;
  size: number;
  /** 0 when the platform cannot report pixel dimensions; the engine measures them itself. */
  width: number;
  height: number;
}

export interface ResizeAction {
  resize: { width: number; height: number };
}

export interface ManipulateOptions {
  /** 0–1 */
  compress: number;
  format: OutputFormat;
}

export interface ManipulatedFile {
  uri: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export type ManipulateFn = (
  uri: string,
  actions: ResizeAction[],
  options: ManipulateOptions,
) => Promise<ManipulatedFile>;

export interface EngineDeps {
  manipulate: ManipulateFn;
  getInfo: (uri: string) => Promise<FileStat | null>;
  /** Free a temporary output the engine no longer needs (blob URL on web, cache file on native). */
  releaseTemp?: (uri: string) => void;
}

export interface StoredOutput {
  uri: string;
  sizeBytes: number;
}

/**
 * What each platform must provide. Native uses expo-file-system and
 * expo-image-manipulator; web uses File/Blob/ArrayBuffer, canvas and IndexedDB.
 * Screens talk to these functions only, so no native-only call can run on web.

 */
export interface PlatformFiles {
  engineDeps: EngineDeps;
  /** Move a processed temp file somewhere durable and return its address. */
  storeOutput: (tempUri: string, fileName: string, extension: string) => Promise<StoredOutput>;
  readFileBase64: (uri: string) => Promise<{ data: string; mimeType: string }>;
  fileSizeBytes: (uri: string) => Promise<number>;
  deleteFile: (uri: string) => Promise<void>;
  /** Native returns the uri unchanged; web resolves a stored blob to an object URL. */
  resolveDisplayUri: (uri: string) => Promise<string>;
  /** Fetch the bytes behind a stored uri (used by the web PDF builder and download/share). */
  fetchBlob: (uri: string) => Promise<Blob>;
  storedFileInfo: (uri: string) => Promise<{ name: string; mimeType: string; sizeBytes: number } | null>;
}
