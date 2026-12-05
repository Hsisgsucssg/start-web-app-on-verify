import {
  BUILT_IN_PRESETS,
  computeTargetDimensions,
  formatBytes,
  formatMinimumFileBytes,
  isSupportedInput,
  isTargetAchievable,
  ratioLabel,
  savingsLabel,
  getExtension,
  sizeOptionLabel,
  validatePresetDraft,
} from '../src/lib/imageUtils';
import { ImageEngineError } from '../src/lib/types';

describe('formatBytes', () => {
  it('formats bytes, KB and MB', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.00 MB');
    expect(formatBytes(-1)).toBe('—');
  });
});

describe('isSupportedInput', () => {
  it('accepts common image types by extension and mime', () => {
    expect(isSupportedInput('photo.jpg')).toBe(true);
    expect(isSupportedInput('photo.HEIC')).toBe(true);
    expect(isSupportedInput('screenshot.png')).toBe(true);
    expect(isSupportedInput('file.docx')).toBe(false);
    expect(isSupportedInput('blob', 'image/webp')).toBe(true);
    expect(isSupportedInput('blob', 'application/pdf')).toBe(false);
  });

  it('treats extensionless unknown files as unsupported', () => {
    expect(isSupportedInput('noext')).toBe(false);
  });
});

describe('computeTargetDimensions', () => {
  it('keeps dimensions when no resize is given', () => {
    expect(computeTargetDimensions({ width: 4000, height: 3000 })).toEqual({ width: 4000, height: 3000 });
  });

  it('scales by percentage with aspect preserved', () => {
    expect(
      computeTargetDimensions({ width: 1000, height: 500 }, { kind: 'percentage', percent: 50 }),
    ).toEqual({ width: 500, height: 250 });
  });

  it('honours exact dimensions', () => {
    expect(
      computeTargetDimensions({ width: 1000, height: 500 }, { kind: 'exact', width: 300, height: 300 }),
    ).toEqual({ width: 300, height: 300 });
  });

  it('applies preset maxDimension on the long edge', () => {
    expect(
      computeTargetDimensions({ width: 4000, height: 2000 }, { kind: 'preset', presetId: 'hd-1080' }),
    ).toEqual({ width: 1080, height: 540 });
  });

  it('clamps to maxDimension', () => {
    expect(computeTargetDimensions({ width: 9000, height: 1000 }, undefined, 3000)).toEqual({
      width: 3000,
      height: 333,
    });
  });

  it('throws on invalid input', () => {
    expect(() => computeTargetDimensions({ width: 10, height: 10 }, { kind: 'exact', width: 0, height: 5 })).toThrow(
      ImageEngineError,
    );
    expect(() => computeTargetDimensions({ width: 10, height: 10 }, { kind: 'percentage', percent: 0 })).toThrow(
      ImageEngineError,
    );
  });

  it('group sizes stay within the format floor', () => {
    for (const preset of BUILT_IN_PRESETS) {
      if (preset.maxBytes) {
        expect(preset.maxBytes).toBeGreaterThanOrEqual(formatMinimumFileBytes(preset.format!));
      }
    }
  });
});

describe('isTargetAchievable', () => {
  it('rejects impossible targets and accepts realistic ones', () => {
    expect(isTargetAchievable(1, 'jpeg')).toBe(false);
    expect(isTargetAchievable(399, 'jpeg')).toBe(false);
    expect(isTargetAchievable(400, 'jpeg')).toBe(true);
    expect(isTargetAchievable(100 * 1024, 'png')).toBe(true);
  });
});

describe('ratioLabel and savingsLabel', () => {
  it('reduces aspect ratios', () => {
    expect(ratioLabel(1920, 1080)).toBe('16:9');
    expect(ratioLabel(1000, 999)).toBe('1000:999'.replace('1000:999', (1000 / 999).toFixed(2) + ':1'));
  });

  it('reports savings', () => {
    const original = { sizeBytes: 1000, width: 1, height: 1, uri: '' };
    expect(savingsLabel(original, { sizeBytes: 250 })).toBe('75% smaller');
    expect(savingsLabel(original, { sizeBytes: 1500 })).toBe('no savings');
  });
});

describe('validatePresetDraft', () => {
  it('rejects a preset with no size and no long edge', () => {
    expect(validatePresetDraft({ name: 'Mine', maxKB: '', longEdge: '' })).toEqual({
      ok: false,
      error: 'Set a max file size, a long edge, or both.',
    });
  });

  it('rejects a long edge of 0 instead of saving an unconstrained preset', () => {
    expect(validatePresetDraft({ name: 'Mine', maxKB: '', longEdge: '0' })).toEqual({
      ok: false,
      error: 'Set a max file size, a long edge, or both.',
    });
  });

  it('rejects a non-numeric long edge when no size is given', () => {
    expect(validatePresetDraft({ name: 'Mine', maxKB: '', longEdge: 'abc' }).ok).toBe(false);
  });

  it('requires a name', () => {
    expect(validatePresetDraft({ name: '  ', maxKB: '100', longEdge: '' })).toEqual({
      ok: false,
      error: 'Give the preset a name.',
    });
  });

  it('accepts a size only, an edge only, or both', () => {
    expect(validatePresetDraft({ name: 'Size', maxKB: '100', longEdge: '' })).toEqual({
      ok: true,
      name: 'Size',
      maxBytes: 102400,
      maxDimension: undefined,
    });
    expect(validatePresetDraft({ name: 'Edge', maxKB: '', longEdge: '512' })).toEqual({
      ok: true,
      name: 'Edge',
      maxBytes: undefined,
      maxDimension: 512,
    });
    expect(validatePresetDraft({ name: 'Both', maxKB: '250', longEdge: '800' })).toEqual({
      ok: true,
      name: 'Both',
      maxBytes: 256000,
      maxDimension: 800,
    });
  });

  it('rejects a max size of 0', () => {
    expect(validatePresetDraft({ name: 'Mine', maxKB: '0', longEdge: '800' }).ok).toBe(false);
  });
});

describe('sizeOptionLabel', () => {
  it('shows kilobytes below 1024 and whole megabytes from 1024 up', () => {
    expect(sizeOptionLabel(50)).toBe('50 KB');
    expect(sizeOptionLabel(500)).toBe('500 KB');
    expect(sizeOptionLabel(1024)).toBe('1 MB');
    expect(sizeOptionLabel(1536)).toBe('1.5 MB');
    expect(sizeOptionLabel(2048)).toBe('2 MB');
  });
});

describe('getExtension', () => {
  it('returns lowercase extension without the dot', () => {
    expect(getExtension('a.b.Photo.JPG')).toBe('jpg');
    expect(getExtension('noext')).toBe('');
  });
});
