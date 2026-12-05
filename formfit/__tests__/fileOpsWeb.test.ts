import { createWebEngineDeps, resizePlan } from '../src/lib/fileOps.web';
import { processImage } from '../src/lib/imageEngine';
import type { WebCanvas, WebCanvasEnv, WebImage } from '../src/lib/fileOps.web';

let blobCounter = 0;

beforeEach(() => {
  blobCounter = 0;
  (URL as unknown as { createObjectURL: (blob: Blob) => string }).createObjectURL = jest.fn(
    () => `blob:mock-${++blobCounter}`,
  );
  (URL as unknown as { revokeObjectURL: (url: string) => void }).revokeObjectURL = jest.fn();
});

interface FakeCanvas extends WebCanvas {
  drawImage: jest.Mock;
  fillRect: jest.Mock;
  toBlob: jest.Mock;
  fillStyle: string;
}

function makeCanvas(blobType = 'image/jpeg', blobSize = 4321): FakeCanvas {
  const ctx = { fillStyle: '', fillRect: jest.fn(), drawImage: jest.fn() };
  const canvas = {
    width: 0,
    height: 0,
    getContext: jest.fn(() => ctx),
    toBlob: jest.fn(),
    drawImage: ctx.drawImage,
    fillRect: ctx.fillRect,
    get fillStyle() {
      return ctx.fillStyle;
    },
    set fillStyle(value: string) {
      ctx.fillStyle = value;
    },
  } as unknown as FakeCanvas;
  canvas.toBlob = jest.fn((callback: (blob: Blob | null) => void, type?: string, quality?: number) => {
    (canvas as unknown as { lastType?: string; lastQuality?: number }).lastType = type;
    (canvas as unknown as { lastQuality?: number }).lastQuality = quality;
    callback(new Blob([new Uint8Array(blobSize)], { type: blobType }));
  });
  return canvas;
}

function makeEnv(canvas: FakeCanvas, image: WebImage = { source: {} as CanvasImageSource, width: 1200, height: 900 }): WebCanvasEnv {
  return {
    loadImage: jest.fn(async () => image),
    createCanvas: jest.fn(() => canvas),
  };
}

describe('resizePlan', () => {
  it('uses the last resize action and never goes below one pixel', () => {
    expect(resizePlan([], 1200, 900)).toEqual({ width: 1200, height: 900 });
    expect(resizePlan([{ resize: { width: 600, height: 450 } }], 1200, 900)).toEqual({ width: 600, height: 450 });
    expect(resizePlan([{ resize: { width: 0.2, height: -3.2 } }], 1200, 900)).toEqual({ width: 1, height: 1 });
  });
});

describe('web engine adapter', () => {
  it('draws at the requested size and reports the encoded blob size', async () => {
    const canvas = makeCanvas('image/jpeg', 4321);
    const env = makeEnv(canvas);
    const deps = createWebEngineDeps(env);

    const out = await deps.manipulate('blob:source', [{ resize: { width: 600, height: 450 } }], {
      compress: 0.6,
      format: 'jpeg',
    });

    expect(env.createCanvas).toHaveBeenCalledWith(600, 450);
    expect(canvas.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 600, 450);
    expect((canvas as unknown as { lastQuality: number }).lastQuality).toBeCloseTo(0.6);
    expect(canvas.fillRect).toHaveBeenCalledWith(0, 0, 600, 450);
    expect(canvas.fillStyle).toBe('#FFFFFF');
    expect(out).toMatchObject({ width: 600, height: 450, sizeBytes: 4321 });
    expect(out.uri.startsWith('blob:')).toBe(true);
    URL.revokeObjectURL(out.uri);
  });

  it('keeps transparency for png and asks canvas for the matching mime type', async () => {
    const canvas = makeCanvas('image/png', 2048);
    const env = makeEnv(canvas);
    const deps = createWebEngineDeps(env);

    await deps.manipulate('blob:source', [{ resize: { width: 100, height: 100 } }], {
      compress: 1,
      format: 'png',
    });

    expect(canvas.fillRect).not.toHaveBeenCalled();
    expect((canvas as unknown as { lastType: string }).lastType).toBe('image/png');
  });

  it('rejects when the browser silently falls back to another format', async () => {
    const canvas = makeCanvas('image/png', 900);
    const deps = createWebEngineDeps(makeEnv(canvas));

    await expect(
      deps.manipulate('blob:source', [{ resize: { width: 100, height: 100 } }], { compress: 0.8, format: 'webp' }),
    ).rejects.toThrow(/cannot encode WEBP/i);
  });

  it('revokes blob urls when a temp result is released', () => {
    const deps = createWebEngineDeps(makeEnv(makeCanvas()));
    const revoke = jest.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const objectUrl = URL.createObjectURL(new Blob(['x']));

    deps.releaseTemp?.(objectUrl);
    deps.releaseTemp?.('file:///documents/keep.jpg');

    expect(revoke).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith(objectUrl);
    revoke.mockRestore();
  });

  it('drives the real compressor down the quality ladder until the target is met', async () => {
    // A canvas whose output shrinks with quality, like a real encoder.
    const canvas = makeCanvas('image/jpeg', 0);
    canvas.toBlob = jest.fn((callback: (blob: Blob | null) => void, type?: string, quality?: number) => {
      callback(new Blob([new Uint8Array(Math.round(400_000 * (quality ?? 1)))], { type }));
    });
    const deps = createWebEngineDeps(makeEnv(canvas));
    // Real picked files report their own size and dimensions.
    deps.getInfo = async () => ({ exists: true, size: 1_200_000, width: 1200, height: 900 });

    const out = await processImage({ uri: 'blob:source', format: 'jpeg', maxBytes: 200_000 }, deps);

    expect(out.sizeBytes).toBeLessThanOrEqual(200_000);
    expect(out.format).toBe('jpeg');
    expect(out.width).toBe(1200);
    expect(canvas.toBlob.mock.calls.length).toBeGreaterThan(1);
    URL.revokeObjectURL(out.uri);
  });

  it('reads the real byte size of a picked file', async () => {
    const deps = createWebEngineDeps(makeEnv(makeCanvas()));
    const body = new Blob([new Uint8Array(777)], { type: 'image/jpeg' });
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({ ok: true, blob: async () => body } as unknown as Response);

    await expect(deps.getInfo('blob:source')).resolves.toEqual({ exists: true, size: 777, width: 0, height: 0 });
    fetchMock.mockRestore();
  });
});
