import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Card, PrimaryButton, SectionTitle } from '../components/ui';
import { theme } from '../lib/theme';
import { FORMAT_MIME, formatBytes, sizeOptionLabel } from '../lib/imageUtils';
import { processImage } from '../lib/imageEngine';
import { engineDeps, storeOutput } from '../lib/fileOps';
import type { OutputFormat, Preset, ResizeMode } from '../lib/types';
import { ImageEngineError } from '../lib/types';
import {
  guardSupported,
  hapticLight,
  pickImageFromCamera,
  pickImageFromLibrary,
  saveToLibrary,
  shareFile,
} from '../lib/media';
import { useDisplayUri } from '../lib/useDisplayUri';
import { useAppState } from '../store/appStore';

const FORMATS: OutputFormat[] = ['jpeg', 'png', 'webp'];
const SIZE_CHIPS = [50, 100, 200, 500, 1024];

interface Processed {
  outUri: string;
  before: number;
  after: number;
  width: number;
  height: number;
  format: OutputFormat;
}

export default function HomeScreen() {
  const { addHistory, presets } = useAppState();
  const [picked, setPicked] = useState<{ uri: string; fileName?: string; mimeType?: string } | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<Preset | null>(null);
  const [format, setFormat] = useState<OutputFormat>('jpeg');
  const [qualityMode, setQualityMode] = useState<'size' | 'quality'>('size');
  const [customKB, setCustomKB] = useState('200');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Processed | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function onPick(fromCamera: boolean) {
    setError(null);
    setStatus(null);
    setDone(null);
    try {
      const res = fromCamera ? await pickImageFromCamera() : await pickImageFromLibrary();
      if (!res) return;
      guardSupported(res.fileName ?? res.uri.split('/').pop(), res.mimeType);
      setPicked(res);
      hapticLight();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  function onSelectPreset(p: Preset) {
    if (selectedPreset?.id === p.id) {
      setSelectedPreset(null);
      return;
    }
    setSelectedPreset(p);
    if (p.format) setFormat(p.format);
    if (p.maxBytes) {
      setQualityMode('size');
      setCustomKB(String(Math.round(p.maxBytes / 1024)));
    }
    hapticLight();
  }

  function buildResize(): ResizeMode | undefined {
    if (selectedPreset?.maxDimension) return { kind: 'preset', presetId: selectedPreset.id };
    return undefined;
  }

  function parsedKB(): number | null {
    const kb = Number(customKB.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(kb) || kb <= 0) return null;
    return Math.min(50 * 1024, Math.round(kb));
  }

  async function onProcess() {
    if (!picked) return;
    const kb = parsedKB();
    if (qualityMode === 'size' && kb === null) {
      setError('Enter a target size between 1 KB and 50 MB.');
      return;
    }
    setBusy(true);
    setError(null);
    setStatus(null);
    setDone(null);
    try {
      const out = await processImage(
        {
          uri: picked.uri,
          format,
          resize: buildResize(),
          maxBytes: qualityMode === 'size' && kb !== null ? kb * 1024 : undefined,
          quality: qualityMode === 'quality' ? 80 : undefined,
        },
        engineDeps,
      );
      const outName = picked.fileName ?? 'image.jpg';
      const dest = await storeOutput(out.uri, outName, out.format === 'jpeg' ? 'jpg' : out.format);
      await addHistory({
        id: `${Date.now()}`,
        timestamp: Date.now(),
        sourceName: outName,
        originalBytes: out.original.sizeBytes,
        resultBytes: out.sizeBytes,
        format: out.format,
        width: out.width,
        height: out.height,
        uri: dest.uri,
      });
      setDone({
        outUri: dest.uri,
        before: out.original.sizeBytes,
        after: out.sizeBytes,
        width: out.width,
        height: out.height,
        format: out.format,
      });
      setShowOriginal(false);
      hapticLight();
    } catch (e) {
      if (e instanceof ImageEngineError) {
        setError(
          e.code === 'IMPOSSIBLE_TARGET'
            ? `That target size is too small for a ${format.toUpperCase()} file. Try a larger size.`
            : e.code === 'OUTPUT_TOO_LARGE'
              ? 'Could not reach that size without destroying the image. Try a larger size or a lower-resolution preset.'
              : e.message,
        );
      } else {
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      setBusy(false);
    }
  }

  async function onSave() {
    if (!done) return;
    const result = await saveToLibrary(done.outUri);
    setStatus(result.message);
    if (result.ok) hapticLight();
  }

  async function onShare() {
    if (!done) return;
    const result = await shareFile(done.outUri, FORMAT_MIME[done.format]);
    setStatus(result.message);
  }

  function resetAll() {
    setPicked(null);
    setDone(null);
    setError(null);
    setStatus(null);
    setSelectedPreset(null);
  }

  const savedPercent = done && done.before > 0 ? Math.round((1 - done.after / done.before) * 100) : 0;
  const doneDisplayUri = useDisplayUri(done?.outUri);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>FormFit</Text>
        <Text style={styles.subtitle}>Fit any image to any requirement — offline, in seconds.</Text>

        <SectionTitle>1. Choose an image</SectionTitle>
        <Card>
          <View style={styles.row}>
            <View style={styles.btnHalf}>
              <PrimaryButton label="Photo library" variant="secondary" onPress={() => void onPick(false)} />
            </View>
            <View style={styles.btnHalf}>
              <PrimaryButton label="Camera" variant="secondary" onPress={() => void onPick(true)} />
            </View>
          </View>
          {picked ? (
            <View style={styles.previewRow}>
              <Image source={{ uri: picked.uri }} style={styles.preview} accessibilityLabel="Selected image preview" />
              <View style={styles.previewMeta}>
                <Text style={styles.metaTitle} numberOfLines={1}>
                  {picked.fileName ?? 'Selected image'}
                </Text>
                <Text style={styles.metaSub}>Ready to process</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Remove selected image" onPress={resetAll} hitSlop={12}>
                <Text style={styles.clear}>Change</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={styles.hint}>Pick a photo or take one — nothing leaves your device.</Text>
          )}
        </Card>

        <SectionTitle>2. Target</SectionTitle>
        <Card>
          <View style={styles.segmentRow}>
            <Segment active={qualityMode === 'size'} label="Max file size" onPress={() => setQualityMode('size')} />
            <Segment active={qualityMode === 'quality'} label="Fixed quality" onPress={() => setQualityMode('quality')} />
          </View>

          {qualityMode === 'size' ? (
            <>
              <View style={styles.chipWrap}>
                {SIZE_CHIPS.map((kb) => (
                  <Chip
                    key={kb}
                    active={customKB === String(kb)}
                    label={sizeOptionLabel(kb)}
                    onPress={() => {
                      setCustomKB(String(kb));
                      setSelectedPreset(null);
                    }}
                  />
                ))}
              </View>
              <View style={styles.inputRow}>
                <TextInput
                  value={customKB}
                  onChangeText={(v) => {
                    setCustomKB(v);
                    setSelectedPreset(null);
                  }}
                  keyboardType="numeric"
                  inputMode="numeric"
                  placeholder="200"
                  placeholderTextColor={theme.textMuted}
                  style={styles.input}
                  accessibilityLabel="Target file size in kilobytes"
                  maxLength={6}
                />
                <Text style={styles.inputSuffix}>KB</Text>
                <Text style={styles.inputNote}>
                  {(() => {
                    const kb = parsedKB();
                    if (kb === null) return 'Enter 1 KB – 50 MB';
                    return `≈ ${formatBytes(kb * 1024)} limit`;
                  })()}
                </Text>
              </View>
            </>
          ) : (
            <Text style={styles.hint}>Re-encodes at quality 80 and keeps the original resolution.</Text>
          )}

          <Text style={styles.groupLabel}>Presets</Text>
          <View style={styles.chipWrap}>
            {presets.map((p) => (
              <Chip key={p.id} active={selectedPreset?.id === p.id} label={p.name} onPress={() => onSelectPreset(p)} />
            ))}
          </View>
        </Card>

        <SectionTitle>3. Output format</SectionTitle>
        <Card>
          <View style={styles.segmentRow}>
            {FORMATS.map((f) => (
              <Segment key={f} active={format === f} label={f.toUpperCase()} onPress={() => setFormat(f)} />
            ))}
          </View>
        </Card>

        {error ? (
          <View style={styles.errorBox} accessibilityLiveRegion="polite">
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {done ? (
          <Card>
            <View style={styles.doneHead}>
              <Text style={styles.doneTitle}>
                {formatBytes(done.before)} → {formatBytes(done.after)}
              </Text>
              <Text style={[styles.doneDelta, savedPercent >= 0 ? styles.doneGood : styles.doneWarn]}>
                {savedPercent >= 0 ? `−${savedPercent}%` : `+${Math.abs(savedPercent)}%`}
              </Text>
            </View>
            <Text style={styles.doneMeta}>
              {done.width} × {done.height} px · {format.toUpperCase()}
            </Text>

            <View style={styles.compareFrame}>
              <Image
                source={{ uri: showOriginal ? picked?.uri ?? doneDisplayUri : doneDisplayUri }}
                style={styles.compareImage}
                resizeMode="contain"
                accessibilityLabel={showOriginal ? 'Original image' : 'Fitted image'}
              />
            </View>
            <View style={styles.segmentRow}>
              <Segment active={!showOriginal} label={`Fitted · ${formatBytes(done.after)}`} onPress={() => setShowOriginal(false)} />
              <Segment active={showOriginal} label={`Original · ${formatBytes(done.before)}`} onPress={() => setShowOriginal(true)} />
            </View>

            <View style={[styles.row, styles.doneActions]}>
              <View style={styles.btnHalf}>
                <PrimaryButton
                  label="Save"
                  accessibilityLabel="Save to gallery"
                  variant="secondary"
                  onPress={() => void onSave()}
                />
              </View>
              <View style={styles.btnHalf}>
                <PrimaryButton label="Share" variant="secondary" onPress={() => void onShare()} />
              </View>
            </View>
            {status ? (
              <Text style={styles.status} accessibilityLiveRegion="polite">
                {status}
              </Text>
            ) : null}
          </Card>
        ) : null}

        <PrimaryButton label={busy ? 'Processing…' : 'Fit image'} disabled={!picked || busy} onPress={() => void onProcess()} />

        <View style={styles.links}>
          <Pressable onPress={() => router.push('/history')} accessibilityRole="button">
            <Text style={styles.link}>History</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/presets')} accessibilityRole="button">
            <Text style={styles.link}>Presets</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/pdf')} accessibilityRole="button">
            <Text style={styles.link}>Images → PDF</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Segment({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.segment, active && styles.segmentActive]}
    >
      <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function Chip({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipLabel, active && styles.chipLabelActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  container: {
    padding: theme.space.l,
    gap: theme.space.m,
    paddingBottom: theme.space.xl * 2,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  title: { color: theme.text, fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { color: theme.textMuted, fontSize: 15, marginTop: -theme.space.s, marginBottom: theme.space.s, lineHeight: 21 },
  row: { flexDirection: 'row', gap: theme.space.s },
  btnHalf: { flex: 1 },
  hint: { color: theme.textMuted, fontSize: 13, lineHeight: 19, marginTop: theme.space.m },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.m, marginTop: theme.space.m },
  preview: { width: 64, height: 64, borderRadius: 12, backgroundColor: theme.surfaceAlt },
  previewMeta: { flex: 1 },
  metaTitle: { color: theme.text, fontWeight: '600' },
  metaSub: { color: theme.textMuted, fontSize: 13 },
  clear: { color: theme.accent, fontWeight: '600', fontSize: 13 },
  segmentRow: { flexDirection: 'row', gap: theme.space.s },
  segment: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: theme.surfaceAlt,
    alignItems: 'center',
    minHeight: 44,
    justifyContent: 'center',
  },
  segmentActive: { backgroundColor: theme.accent },
  segmentLabel: { color: theme.textMuted, fontWeight: '600', fontSize: 13 },
  segmentLabelActive: { color: '#06263B' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.s, marginTop: theme.space.s },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: theme.surfaceAlt,
    borderWidth: 1,
    borderColor: theme.border,
    maxWidth: '100%',
    minHeight: 40,
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: '#123A5C', borderColor: theme.accent },
  chipLabel: { color: theme.text, fontSize: 13 },
  chipLabelActive: { color: theme.accent, fontWeight: '700' },
  groupLabel: { color: theme.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', marginTop: theme.space.m },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.s, marginTop: theme.space.m },
  input: {
    backgroundColor: theme.surfaceAlt,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    color: theme.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    minWidth: 96,
    fontVariant: ['tabular-nums'],
  },
  inputSuffix: { color: theme.textMuted, fontWeight: '700' },
  inputNote: { color: theme.textMuted, fontSize: 12, flex: 1, textAlign: 'right' },
  errorBox: { borderLeftWidth: 3, borderLeftColor: theme.danger, paddingLeft: theme.space.m, paddingVertical: theme.space.xs },
  errorText: { color: theme.danger, fontSize: 14, lineHeight: 20 },
  doneHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: theme.space.s },
  doneTitle: { color: theme.text, fontWeight: '700', fontSize: 16, fontVariant: ['tabular-nums'] },
  doneDelta: { fontWeight: '800', fontSize: 16, fontVariant: ['tabular-nums'] },
  doneGood: { color: theme.success },
  doneWarn: { color: theme.danger },
  doneMeta: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  compareFrame: {
    marginTop: theme.space.m,
    marginBottom: theme.space.s,
    borderRadius: theme.radius,
    overflow: 'hidden',
    backgroundColor: theme.surfaceAlt,
    height: 220,
  },
  compareImage: { width: '100%', height: '100%' },
  doneActions: { marginTop: theme.space.m },
  status: { color: theme.textMuted, fontSize: 13, marginTop: theme.space.s, lineHeight: 19 },
  links: { flexDirection: 'row', justifyContent: 'space-around', marginTop: theme.space.s },
  link: { color: '#E0F2FE', fontWeight: '700', fontSize: 15 },
});
