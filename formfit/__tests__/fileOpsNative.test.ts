/* eslint-disable @typescript-eslint/no-explicit-any */
const mockGetInfoAsync = jest.fn();
const mockMoveAsync = jest.fn();
const mockCopyAsync = jest.fn();
const mockMakeDirectoryAsync = jest.fn();
const mockDeleteAsync = jest.fn();
const mockReadAsStringAsync = jest.fn();
const mockManipulateAsync = jest.fn();
const mockFileSize = jest.fn();

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///documents/',
  cacheDirectory: 'file:///cache/',
  EncodingType: { Base64: 'base64' },
  getInfoAsync: (...args: any[]) => mockGetInfoAsync(...args),
  moveAsync: (...args: any[]) => mockMoveAsync(...args),
  copyAsync: (...args: any[]) => mockCopyAsync(...args),
  makeDirectoryAsync: (...args: any[]) => mockMakeDirectoryAsync(...args),
  deleteAsync: (...args: any[]) => mockDeleteAsync(...args),
  readAsStringAsync: (...args: any[]) => mockReadAsStringAsync(...args),
}));

jest.mock('expo-file-system', () => ({
  File: class {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    get size() {
      return mockFileSize();
    }
  },
}));

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  manipulateAsync: (...args: any[]) => mockManipulateAsync(...args),
}));

import {
  deleteFile,
  engineDeps,
  readFileBase64,
  resolveDisplayUri,
  statFile,
  storeOutput,
} from '../src/lib/fileOps.native';

beforeEach(() => {
  jest.clearAllMocks();
  mockMakeDirectoryAsync.mockResolvedValue(undefined);
  mockMoveAsync.mockResolvedValue(undefined);
  mockCopyAsync.mockResolvedValue(undefined);
  mockDeleteAsync.mockResolvedValue(undefined);
  mockFileSize.mockReturnValue(1234);
});

describe('native file adapter', () => {
  it('reads size from legacy info when it is present', async () => {
    mockGetInfoAsync.mockResolvedValue({ exists: true, size: 2048, width: 100, height: 50 });

    await expect(statFile('file:///documents/a.jpg')).resolves.toEqual({
      exists: true,
      size: 2048,
      width: 100,
      height: 50,
    });
  });

  it('falls back to the new File API when legacy info omits size', async () => {
    mockGetInfoAsync.mockResolvedValue({ exists: true, width: 0, height: 0 });

    const stat = await statFile('file:///cache/out.jpg');

    expect(stat).toEqual({ exists: true, size: 1234, width: 0, height: 0 });
  });

  it('reports missing files as null instead of throwing', async () => {
    mockGetInfoAsync.mockResolvedValue({ exists: false });
    await expect(statFile('file:///cache/gone.jpg')).resolves.toBeNull();

    mockGetInfoAsync.mockRejectedValue(new Error('boom'));
    await expect(statFile('file:///cache/gone.jpg')).resolves.toBeNull();
  });

  it('maps the output format and returns the encoded size', async () => {
    mockManipulateAsync.mockResolvedValue({ uri: 'file:///cache/out.webp', width: 320, height: 240 });
    mockGetInfoAsync.mockResolvedValue({ exists: true, size: 900, width: 320, height: 240 });

    const out = await engineDeps.manipulate(
      'file:///documents/in.jpg',
      [{ resize: { width: 320, height: 240 } }],
      { compress: 0.75, format: 'webp' },
    );

    expect(mockManipulateAsync).toHaveBeenCalledWith(
      'file:///documents/in.jpg',
      [{ resize: { width: 320, height: 240 } }],
      { compress: 0.75, format: 'webp' },
    );
    expect(out).toEqual({ uri: 'file:///cache/out.webp', width: 320, height: 240, sizeBytes: 900 });
  });

  it('moves a temp output into the documents/formfit folder', async () => {
    mockGetInfoAsync.mockResolvedValue({ exists: true, size: 5000, width: 10, height: 10 });

    const stored = await storeOutput('file:///cache/tmp.jpg', 'My Photo.jpeg', 'jpg');

    expect(mockMakeDirectoryAsync).toHaveBeenCalledWith('file:///documents/formfit/', { intermediates: true });
    const moveArg = mockMoveAsync.mock.calls[0][0];
    expect(moveArg.from).toBe('file:///cache/tmp.jpg');
    expect(moveArg.to).toMatch(/^file:\/\/\/documents\/formfit\/\d+-My-Photo\.jpg$/);
    expect(stored).toEqual({ uri: moveArg.to, sizeBytes: 5000 });
  });

  it('copies when the temp file cannot be moved', async () => {
    mockMoveAsync.mockRejectedValue(new Error('cross-device'));
    mockGetInfoAsync.mockResolvedValue({ exists: true, size: 10, width: 1, height: 1 });

    await storeOutput('file:///cache/tmp.jpg', 'photo.jpg', 'jpg');

    expect(mockCopyAsync).toHaveBeenCalledTimes(1);
  });

  it('only deletes files inside the app folder', async () => {
    await deleteFile('file:///documents/formfit/123-photo.jpg');
    await deleteFile('file:///cache/tmp.jpg');

    expect(mockDeleteAsync).toHaveBeenCalledTimes(1);
    expect(mockDeleteAsync).toHaveBeenCalledWith('file:///documents/formfit/123-photo.jpg', { idempotent: true });
  });

  it('releases temp cache files but not documents', () => {
    engineDeps.releaseTemp?.('file:///cache/one.jpg');
    engineDeps.releaseTemp?.('file:///documents/formfit/two.jpg');

    expect(mockDeleteAsync).toHaveBeenCalledTimes(1);
    expect(mockDeleteAsync).toHaveBeenCalledWith('file:///cache/one.jpg', { idempotent: true });
  });

  it('reads base64 with the matching mime type', async () => {
    mockReadAsStringAsync.mockResolvedValue('AAAA');

    await expect(readFileBase64('file:///documents/formfit/a.png')).resolves.toEqual({
      data: 'AAAA',
      mimeType: 'image/png',
    });
  });

  it('returns native uris unchanged for display', async () => {
    await expect(resolveDisplayUri('file:///documents/formfit/a.jpg')).resolves.toBe(
      'file:///documents/formfit/a.jpg',
    );
  });
});
