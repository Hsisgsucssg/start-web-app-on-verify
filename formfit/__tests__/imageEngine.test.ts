import { processImage } from '../src/lib/imageEngine';
import { ImageEngineError } from '../src/lib/types';

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
}));

jest.mock('expo-file-system/legacy', () => ({
  getInfoAsync: jest.fn(),
}));

import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'react-native';

const manipulate = ImageManipulator.manipulateAsync as jest.Mock;
const getInfo = FileSystem.getInfoAsync as jest.Mock;

type ManipResult = { uri: string; width: number; height: number };

function fakeManipulator(
  results: Array<Partial<ManipResult> & { sizeBytes?: number }>,
) {
  let call = 0;
  manipulate.mockImplementation(async () => {
    const r = results[Math.min(call, results.length - 1)];
    call++;
    return { uri: `file:///out-${call}.jpg`, width: r.width ?? 100, height: r.height ?? 100 };
  });
  getInfo.mockImplementation(async (uri: string) => {
    const idx = Math.min(parseInt(uri.match(/out-(\d+)/)?.[1] ?? '1', 10) - 1, results.length - 1);
    const r = results[Math.max(0, idx)];
    return { exists: true, size: r.sizeBytes ?? 1000, width: r.width, height: r.height };
  });
  return () => call;
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('processImage', () => {
  it('returns the first result when it already fits the target', async () => {
    const reset = fakeManipulator([{ width: 800, height: 600, sizeBytes: 50_000 }]);
    await processImage(
      { uri: 'file:///in.jpg', maxBytes: 100 * 1024 },
      { manipulate, getInfo },
    );
    expect(reset()).toBe(1);
  });

  it('walks the quality ladder when output is too big', async () => {
    const reset = fakeManipulator([
      { width: 800, height: 600, sizeBytes: 500_000 },
      { width: 800, height: 600, sizeBytes: 300_000 },
      { width: 800, height: 600, sizeBytes: 90_000 },
    ]);
    const out = await processImage(
      { uri: 'file:///in.jpg', maxBytes: 100 * 1024 },
      { manipulate, getInfo },
    );
    expect(reset()).toBe(3);
    expect(out.sizeBytes).toBe(90_000);
    expect(out.width).toBe(800);
  });

  it('downscales when the quality ladder is exhausted', async () => {
    fakeManipulator([
      { width: 800, height: 600, sizeBytes: 900_000 },
      { width: 800, height: 600, sizeBytes: 800_000 },
      { width: 800, height: 600, sizeBytes: 700_000 },
      { width: 800, height: 600, sizeBytes: 600_000 },
      { width: 800, height: 600, sizeBytes: 500_000 },
      { width: 800, height: 600, sizeBytes: 400_000 },
      { width: 680, height: 510, sizeBytes: 50_000 },
    ]);
    const out = await processImage(
      { uri: 'file:///in.jpg', maxBytes: 100 * 1024 },
      { manipulate, getInfo },
    );
    expect(out.width).toBe(680);
    expect(out.sizeBytes).toBe(50_000);
  });

  it('throws IMPOSSIBLE_TARGET for absurdly small maxBytes', async () => {
    await expect(
      processImage({ uri: 'file:///in.jpg', maxBytes: 2 }, { manipulate, getInfo }),
    ).rejects.toMatchObject({ code: 'IMPOSSIBLE_TARGET' });
  });

  it('throws OUTPUT_TOO_LARGE when ladders are exhausted', async () => {
    fakeManipulator(
      Array.from({ length: 20 }, () => ({ width: 800, height: 600, sizeBytes: 10_000_000 })),
    );
    await expect(
      processImage({ uri: 'file:///in.jpg', maxBytes: 1024 }, { manipulate, getInfo }),
    ).rejects.toMatchObject({ code: 'OUTPUT_TOO_LARGE' });
  });

  it('throws INVALID_INPUT for a missing uri', async () => {
    await expect(
      processImage({ uri: '' }, { manipulate, getInfo }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('wraps manipulator failures as MANIPULATOR_FAILED', async () => {
    manipulate.mockRejectedValueOnce(new Error('boom'));
    await expect(
      processImage({ uri: 'file:///in.jpg' }, { manipulate, getInfo }),
    ).rejects.toMatchObject({ code: 'MANIPULATOR_FAILED' });
  });

  it('passes resize actions through for exact dimensions', async () => {
    fakeManipulator([{ width: 800, height: 600, sizeBytes: 20_000 }]);
    const out = await processImage(
      { uri: 'file:///in.jpg', resize: { kind: 'exact', width: 300, height: 300 } },
      { manipulate, getInfo },
    );
    expect(out.width).toBe(300);
    const actions = manipulate.mock.calls[0][1];
    expect(actions).toEqual([{ resize: { width: 300, height: 300 } }]);
  });

  it('measures pixel dimensions itself when the file info omits them', async () => {
    fakeManipulator([{ width: 800, height: 600, sizeBytes: 20_000 }]);
    getInfo.mockImplementation(async () => ({ exists: true, size: 500_000 }));
    const spy = jest
      .spyOn(Image, 'getSize')
      .mockImplementation(((_uri: string, ok: (w: number, h: number) => void) => ok(800, 600)) as never);

    try {
      const out = await processImage(
        { uri: 'file:///in.jpg', resize: { kind: 'preset', presetId: 'avatar-256' } },
        { manipulate, getInfo },
      );

      expect(spy).toHaveBeenCalled();
      expect(manipulate.mock.calls[0][1]).toEqual([{ resize: { width: 256, height: 192 } }]);
      expect(out.width).toBe(256);
    } finally {
      spy.mockRestore();
    }
  });
});
