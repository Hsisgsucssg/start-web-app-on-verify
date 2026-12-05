import React, { useMemo, useState } from 'react';
import { Image, Platform, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import {
  AppText,
  Button,
  CapacityMeter,
  Card,
  Chip,
  Divider,
  Field,
  Icon,
  Notice,
  PageScroll,
  ProgressBar,
  Screen,
  SectionHeading,
  Segmented,
  StatRow,
  TabBar,
  Thumb,
  TopBar,
  pathFor,
} from '../components/ui';
import { radius, space } from '../lib/theme';
import { useTheme } from '../lib/ThemeProvider';
import { formatBytes, sizeOptionLabel } from '../lib/imageUtils';
import { processImage } from '../lib/imageEngine';
import { engineDeps, storeOutput } from '../lib/fileOps';
import type { OutputFormat, Preset, ResizeMode } from '../lib/types';
import { ImageEngineError } from '../lib/types';
import {
  guardSupported,
  hapticLight,
  pickImageFromCamera,
  pickImagesFromLibrary,
  saveToLibrary,
  shareFile,
} from '../lib/media';
import { useDisplayUri } from '../lib/useDisplayUri';
import { useAppState } from '../store/appStore';

type Workflow = 'compress' | 'resize';
type ResizeKind = 'longEdge' | 'percentage' | 'exact';

const FORMATS: { value: OutputFormat; label: string }[] = [
  { value: 'jpeg', label: 'JPG' },
  { value: 'png', label: 'PNG' },
  { value: 'webp', label: 'WebP' },
];
const SIZE_CHIPS = [100, 250, 500, 1024, 2048];

interface Picked {
  uri: string;
  fileName?: string;
  mimeType?: string;
}

interface Result {
  id: string;
  name: string;
  originalUri: string;
  resultUri: string;
  before: number;
  after: number;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  format: OutputFormat;
  limit?: number;
}

const EXT: Record<OutputFormat, string> = { jpeg: 'jpg', png: 'png', webp: 'webp' };

function targetFromError(error: unknown, format: OutputFormat): string {
  if (error instanceof ImageEngineError) {
    switch (error.code) {
      case 'IMPOSSIBLE_TARGET':
        return `That target is too small for a ${format.toUpperCase()} file — the format itself needs more room. Choose a larger size.`;
      case 'OUTPUT_TOO_LARGE':
        return 'That size is out of reach without destroying the picture. Try a larger target, or resize it smaller first.';
      case 'INVALID_INPUT':
        return error.message;
      default:
        return `Could not process that image: ${error.message}`;
    }
  }
  return error instanceof Error ? error.message : String(error);
}

export default function HomeScreen() {
  const palette = useTheme();
  const { addHistory, presets, history } = useAppState();

  const [picked, setPicked] = useState<Picked[]>([]);
  const [workflow, setWorkflow] = useState<Workflow>('compress');
  const [targetKB, setTargetKB] = useState<number | null>(500);
  const [customKB, setCustomKB] = useState('');
  const [format, setFormat] = useState<OutputFormat>('jpeg');
  const [resizeKind, setResizeKind] = useState<ResizeKind>('longEdge');
  const [longEdge, setLongEdge] = useState('1600');
  const [percent, setPercent] = useState('50');
  const [exactW, setExactW] = useState('1080');
  const [exactH, setExactH] = useState('1080');
  const [activePreset, setActivePreset] = useState<Preset | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; name: string } | null>(null);
  const [error, setError] = useState<{ message: string; retry?: () => void } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [compare, setCompare] = useState<Record<string, boolean>>({});

  const presetsToShow = useMemo(() => presets.slice(0, 6), [presets]);
  const recent = history.slice(0, 3);

  const effectiveTargetKB = targetKB ?? (customKB ? Number(customKB.replace(/[^0-9.]/g, '')) : NaN);

  function applyPreset(preset: Preset) {
    if (activePreset?.id === preset.id) {
      setActivePreset(null);
      return;
    }
    setActivePreset(preset);
    if (preset.format) setFormat(preset.format);
    if (preset.maxBytes) {
      setWorkflow('compress');
      setTargetKB(null);
      setCustomKB(String(Math.round(preset.maxBytes / 1024)));
    }
    if (preset.maxDimension) {
      setResizeKind('longEdge');
      setLongEdge(String(preset.maxDimension));
    }
    hapticLight();
  }

  async function onPick(fromCamera: boolean) {
    setError(null);
    setStatus(null);
    try {
      const list = fromCamera
        ? [await pickImageFromCamera()].filter((item): item is Picked => item !== null)
        : await pickImagesFromLibrary(true);
      if (list.length === 0) return;
      const accepted: Picked[] = [];
      for (const item of list) {
        try {
          guardSupported(item.fileName ?? item.uri.split('/').pop(), item.mimeType);
          accepted.push(item);
        } catch (e) {
          setError({ message: e instanceof Error ? e.message : String(e) });
        }
      }
      if (accepted.length > 0) {
        setPicked((current) => [...current, ...accepted].slice(0, 10));
        setResults([]);
        hapticLight();
      }
    } catch (e) {
      setError({ message: e instanceof Error ? e.message : String(e) });
    }
  }

  function resizeRequest(): ResizeMode | undefined {
    if (workflow === 'resize') {
      if (resizeKind === 'longEdge') {
        const edge = Math.round(Number(longEdge.replace(/[^0-9]/g, '')));
        if (!Number.isFinite(edge) || edge < 16) throw new Error('Long edge must be at least 16 px.');
        return { kind: 'longEdge', edge };
      }
      if (resizeKind === 'percentage') {
        const value = Number(percent.replace(/[^0-9.]/g, ''));
        if (!Number.isFinite(value) || value <= 0 || value > 500) {
          throw new Error('Percentage must be between 1 and 500.');
        }
        return { kind: 'percentage', percent: value };
      }
      const width = Math.round(Number(exactW.replace(/[^0-9]/g, '')));
      const height = Math.round(Number(exactH.replace(/[^0-9]/g, '')));
      if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
        throw new Error('Width and height must be at least 1 px.');
      }
      return { kind: 'exact', width, height };
    }
    if (activePreset?.maxDimension && !activePreset.maxBytes) {
      return { kind: 'preset', presetId: activePreset.id };
    }
    return undefined;
  }

  async function run(images: Picked[]) {
    if (images.length === 0) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    setResults([]);

    let resize: ResizeMode | undefined;
    let maxBytes: number | undefined;
    try {
      resize = resizeRequest();
      if (workflow === 'compress') {
        if (!Number.isFinite(effectiveTargetKB) || effectiveTargetKB <= 0) {
          throw new Error('Enter a target size between 1 KB and 50 MB.');
        }
        if (effectiveTargetKB > 50 * 1024) throw new Error('Target size cannot exceed 50 MB.');
        maxBytes = Math.round(effectiveTargetKB * 1024);
      }
    } catch (e) {
      setError({ message: e instanceof Error ? e.message : String(e) });
      setBusy(false);
      return;
    }

    const collected: Result[] = [];
    const failures: string[] = [];
    for (let index = 0; index < images.length; index += 1) {
      const image = images[index];
      const name = image.fileName ?? `image-${index + 1}.${EXT[format]}`;
      setProgress({ done: index, total: images.length, name });
      try {
        const out = await processImage(
          { uri: image.uri, format, resize, maxBytes },
          engineDeps,
        );
        const dest = await storeOutput(out.uri, name, EXT[out.format]);
        await addHistory({
          id: `${Date.now()}-${index}`,
          timestamp: Date.now(),
          sourceName: name,
          originalBytes: out.original.sizeBytes,
          resultBytes: out.sizeBytes,
          format: out.format,
          width: out.width,
          height: out.height,
          uri: dest.uri,
        });
        collected.push({
          id: `${Date.now()}-${index}`,
          name,
          originalUri: image.uri,
          resultUri: dest.uri,
          before: out.original.sizeBytes,
          after: out.sizeBytes,
          width: out.width,
          height: out.height,
          originalWidth: out.original.width,
          originalHeight: out.original.height,
          format: out.format,
          limit: maxBytes,
        });
        setResults([...collected]);
      } catch (e) {
        failures.push(`${name}: ${targetFromError(e, format)}`);
      }
    }

    setProgress(null);
    setBusy(false);
    if (collected.length > 0) {
      hapticLight();
      setStatus(
        collected.length === 1
          ? 'Done. Saved to history on this device.'
          : `Done. ${collected.length} images fitted and saved to history.`,
      );
    }
    if (failures.length > 0) {
      setError({
        message: failures.join('\n'),
        retry: failures.length < images.length ? () => void run(images) : undefined,
      });
    }
  }

  async function onExport(result: Result, action: 'save' | 'share') {
    const outcome =
      action === 'save'
        ? await saveToLibrary(result.resultUri)
        : await shareFile(result.resultUri, `image/${result.format}`);
    setStatus(outcome.ok ? outcome.message : null);
    if (!outcome.ok) setError({ message: outcome.message });
    else hapticLight();
  }

  const canRun = picked.length > 0 && !busy;

  return (
    <Screen>
      <TopBar title="FormFit" subtitle="Fit any image to any limit" />
      <PageScroll footerSpace={space.xxl}>
        <View style={{ gap: space.xs, marginTop: space.sm }}>
          <AppText variant="micro" tone="accent">
            No account · nothing leaves this device
          </AppText>
          <AppText variant="display">Make it fit,{'\n'}first time.</AppText>
          <AppText variant="body" tone="muted" style={{ maxWidth: 430 }}>
            Compress to an exact size, resize to the right pixels, or turn a stack of images into one PDF.
          </AppText>
        </View>

        <Card style={{ marginTop: space.xl, gap: space.lg }} animate delay={40}>
          {picked.length === 0 ? (
            <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.lg }}>
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: radius.pill,
                  backgroundColor: palette.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="upload-cloud" size={26} color={palette.accentInk} />
              </View>
              <AppText variant="h2" style={{ textAlign: 'center' }}>
                Choose an image
              </AppText>
              <AppText variant="meta" tone="muted" style={{ textAlign: 'center' }}>
                JPG, PNG or WebP · one or many · up to 50 MB each
              </AppText>
              <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', justifyContent: 'center' }}>
                <Button label="Choose file" icon="folder" onPress={() => void onPick(false)} testID="pick-file" />
                <Button
                  label="Camera"
                  variant="secondary"
                  icon="camera"
                  onPress={() => void onPick(true)}
                />
              </View>
            </View>
          ) : (
            <View style={{ gap: space.md }}>
              {picked.map((image, index) => (
                <View key={`${image.uri}-${index}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                  <Thumb uri={image.uri} label={image.fileName ?? 'Selected image'} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {image.fileName ?? `Image ${index + 1} (${image.mimeType?.replace('image/', '') ?? 'image'})`}
                    </AppText>
                    <AppText variant="meta" tone="muted">
                      Ready to fit
                    </AppText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${image.fileName ?? `image ${index + 1}`}`}
                    hitSlop={8}
                    onPress={() => {
                      setPicked((current) => current.filter((_, i) => i !== index));
                      setResults([]);
                    }}
                    style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name="x" size={18} color={palette.textMuted} />
                  </Pressable>
                </View>
              ))}
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <Button label="Add more" variant="secondary" size="sm" icon="plus" onPress={() => void onPick(false)} />
                <Button
                  label="Clear"
                  variant="ghost"
                  size="sm"
                  onPress={() => {
                    setPicked([]);
                    setResults([]);
                  }}
                />
              </View>
            </View>
          )}
        </Card>

        <SectionHeading title="What do you need?" hint="One target, applied to every selected image" />
        <Segmented
          label="Workflow"
          value={workflow}
          onChange={(next) => {
            setWorkflow(next);
            setError(null);
          }}
          options={[
            { value: 'compress', label: 'Compress' },
            { value: 'resize', label: 'Resize' },
          ]}
        />

        {workflow === 'compress' ? (
          <Card style={{ marginTop: space.md, gap: space.lg }} tone="surface">
            <View style={{ gap: space.sm }}>
              <AppText variant="micro" tone="muted">
                Target size
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {SIZE_CHIPS.map((kb) => (
                  <Chip
                    key={kb}
                    label={sizeOptionLabel(kb)}
                    selected={targetKB === kb}
                    onPress={() => {
                      setTargetKB(kb);
                      setCustomKB('');
                      setActivePreset(null);
                      hapticLight();
                    }}
                  />
                ))}
              </View>
              <Field
                label="Or set a custom size"
                value={customKB}
                onChangeText={(text) => {
                  setCustomKB(text.replace(/[^0-9.]/g, ''));
                  setTargetKB(null);
                }}
                keyboardType="decimal-pad"
                placeholder="e.g. 180"
                suffix="KB"
                hint="Measured after encoding — the file you get is checked against this limit."
              />
            </View>

            <View style={{ gap: space.sm }}>
              <AppText variant="micro" tone="muted">
                File format
              </AppText>
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                {FORMATS.map((option) => (
                  <Chip
                    key={option.value}
                    label={option.label}
                    selected={format === option.value}
                    onPress={() => setFormat(option.value)}
                  />
                ))}
              </View>
              <AppText variant="meta" tone="subtle">
                {format === 'png'
                  ? 'PNG keeps transparency but compresses less — size targets are harder to hit.'
                  : 'Re-encoding removes EXIF and GPS data. Originals are never modified.'}
              </AppText>
            </View>
          </Card>
        ) : (
          <Card style={{ marginTop: space.md, gap: space.lg }}>
            <Segmented
              label="Resize by"
              value={resizeKind}
              onChange={setResizeKind}
              options={[
                { value: 'longEdge', label: 'Long edge' },
                { value: 'percentage', label: 'Percent' },
                { value: 'exact', label: 'Exact' },
              ]}
            />
            {resizeKind === 'longEdge' ? (
              <Field
                label="Longest side"
                value={longEdge}
                onChangeText={(text) => setLongEdge(text.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                suffix="px"
                hint="Aspect ratio is preserved, so portrait and landscape both stay true."
              />
            ) : resizeKind === 'percentage' ? (
              <Field
                label="Scale"
                value={percent}
                onChangeText={(text) => setPercent(text.replace(/[^0-9.]/g, ''))}
                keyboardType="decimal-pad"
                suffix="%"
              />
            ) : (
              <View style={{ flexDirection: 'row', gap: space.md }}>
                <View style={{ flex: 1 }}>
                  <Field
                    label="Width"
                    value={exactW}
                    onChangeText={(text) => setExactW(text.replace(/[^0-9]/g, ''))}
                    keyboardType="number-pad"
                    suffix="px"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Field
                    label="Height"
                    value={exactH}
                    onChangeText={(text) => setExactH(text.replace(/[^0-9]/g, ''))}
                    keyboardType="number-pad"
                    suffix="px"
                  />
                </View>
              </View>
            )}
            <View style={{ gap: space.sm }}>
              <AppText variant="micro" tone="muted">
                Format
              </AppText>
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                {FORMATS.map((option) => (
                  <Chip
                    key={option.value}
                    label={option.label}
                    selected={format === option.value}
                    onPress={() => setFormat(option.value)}
                  />
                ))}
              </View>
            </View>
          </Card>
        )}

        {presetsToShow.length > 0 ? (
          <>
            <SectionHeading
              title="Saved targets"
              action={{ label: 'Manage', onPress: () => router.push('/presets') }}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {presetsToShow.map((preset) => (
                <Chip
                  key={preset.id}
                  label={preset.name}
                  icon={activePreset?.id === preset.id ? 'check' : 'bookmark'}
                  selected={activePreset?.id === preset.id}
                  onPress={() => applyPreset(preset)}
                />
              ))}
            </View>
          </>
        ) : null}

        <View style={{ marginTop: space.xl, gap: space.md }}>
          <Button
            label={
              busy
                ? 'Fitting…'
                : picked.length > 1
                  ? `Fit ${picked.length} images`
                  : workflow === 'compress'
                    ? 'Compress image'
                    : 'Resize image'
            }
            icon="zap"
            loading={busy}
            disabled={!canRun}
            fullWidth
            onPress={() => void run(picked)}
            testID="fit-image"
          />
          {progress ? (
            <ProgressBar
              value={progress.done / Math.max(1, progress.total)}
              label={`${progress.name} · ${Math.min(progress.done + 1, progress.total)} of ${progress.total}`}
            />
          ) : null}
          {status ? <Notice tone="success" title={status} /> : null}
          {error ? (
            <Notice
              tone="error"
              title="That one did not fit"
              detail={error.message}
              action={error.retry ? { label: 'Try again', onPress: error.retry } : undefined}
            />
          ) : null}
        </View>

        {results.length > 0 ? (
          <>
            <SectionHeading title="Result" hint="Measured, not estimated" />
            {results.map((result) => (
              <ResultCard
                key={result.id}
                result={result}
                showOriginal={Boolean(compare[result.id])}
                onToggle={() =>
                  setCompare((current) => ({ ...current, [result.id]: !current[result.id] }))
                }
                onSave={() => void onExport(result, 'save')}
                onShare={() => void onExport(result, 'share')}
              />
            ))}
          </>
        ) : null}

        <SectionHeading
          title="Recent"
          action={recent.length > 0 ? { label: 'See all', onPress: () => router.push('/history') } : undefined}
        />
        {recent.length === 0 ? (
          <Card tone="alt">
            <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
              <Icon name="clock" size={18} color={palette.textMuted} />
              <AppText variant="meta" tone="muted" style={{ flex: 1 }}>
                Finished images land here. Nothing is uploaded, and nothing is kept after you delete it.
              </AppText>
            </View>
          </Card>
        ) : (
          <View style={{ gap: space.sm }}>
            {recent.map((entry) => (
              <RecentRow
                key={entry.id}
                uri={entry.uri}
                name={entry.sourceName}
                meta={`${formatBytes(entry.resultBytes)} · ${entry.width}×${entry.height}`}
                onPress={() => router.push('/history')}
              />
            ))}
          </View>
        )}

        <View style={{ marginTop: space.xxl }}>
          <Button
            label="Build a PDF from images"
            variant="secondary"
            icon="file-text"
            fullWidth
            onPress={() => router.push('/pdf')}
          />
        </View>
      </PageScroll>
      <TabBar
        active="index"
        onNavigate={(route) => {
          if (route !== 'index') router.push(pathFor(route));
        }}
      />
    </Screen>
  );
}

function ResultCard({
  result,
  showOriginal,
  onToggle,
  onSave,
  onShare,
}: {
  result: Result;
  showOriginal: boolean;
  onToggle: () => void;
  onSave: () => void;
  onShare: () => void;
}) {
  const palette = useTheme();
  const shownUri = useDisplayUri(showOriginal ? result.originalUri : result.resultUri);
  const saved = result.before - result.after;
  const percent = result.before > 0 ? Math.round((saved / result.before) * 100) : 0;

  return (
    <Card style={{ gap: space.md, marginBottom: space.lg }} animate>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm }}>
        <AppText variant="title" numberOfLines={1} style={{ flex: 1 }}>
          {result.name}
        </AppText>
        <Chip label={showOriginal ? 'Before' : 'After'} icon="repeat" onPress={onToggle} />
      </View>
      <View
        style={{
          borderRadius: radius.md,
          overflow: 'hidden',
          backgroundColor: palette.surfaceAlt,
          aspectRatio: 4 / 3,
        }}
      >
        {shownUri ? (
          <Image
            source={{ uri: shownUri }}
            style={{ width: '100%', height: '100%' }}
            resizeMode="contain"
            accessibilityLabel={showOriginal ? 'Original image' : 'Compressed result'}
          />
        ) : null}
      </View>
      <StatRow
        items={[
          { label: 'Original', value: formatBytes(result.before) },
          { label: 'Result', value: formatBytes(result.after) },
          { label: 'Pixels', value: `${result.width}×${result.height}` },
        ]}
      />
      {result.limit ? (
        <CapacityMeter
          used={result.after}
          limit={result.limit}
          label={`${percent}% smaller · ${Math.round((result.after / result.limit) * 100)}% of the ${formatBytes(
            result.limit,
          )} limit`}
        />
      ) : (
        <AppText variant="meta" tone="muted">
          {result.originalWidth}×{result.originalHeight} → {result.width}×{result.height} · EXIF removed
        </AppText>
      )}
      <Divider />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Button label={Platform.OS === 'web' ? 'Download' : 'Save'} icon="download" fullWidth onPress={onSave} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="Share" icon="share-2" variant="secondary" fullWidth onPress={onShare} />
        </View>
      </View>
    </Card>
  );
}

function RecentRow({
  uri,
  name,
  meta,
  onPress,
}: {
  uri: string;
  name: string;
  meta: string;
  onPress: () => void;
}) {
  const palette = useTheme();
  const displayUri = useDisplayUri(uri);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${meta}`}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }} padded>
        <Thumb uri={displayUri} size={44} label={name} />
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {name}
          </AppText>
          <AppText variant="meta" tone="muted">
            {meta}
          </AppText>
        </View>
        <Icon name="chevron-right" size={18} color={palette.textMuted} />
      </Card>
    </Pressable>
  );
}
