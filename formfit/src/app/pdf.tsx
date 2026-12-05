import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Print from 'expo-print';
import * as FileSystem from 'expo-file-system/legacy';
import { Stack } from 'expo-router';
import { Card, PrimaryButton, SectionTitle } from '../components/ui';
import { theme } from '../lib/theme';
import { fileSizeBytes, hapticLight, pickImagesFromLibrary, shareFile } from '../lib/media';
import { formatBytes } from '../lib/imageUtils';

interface Picked {
  uri: string;
  fileName?: string;
  mimeType?: string;
}

export default function PdfScreen() {
  const [images, setImages] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdf, setPdf] = useState<{ uri: string; bytes: number } | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function addImages() {
    setError(null);
    setStatus(null);
    try {
      const picked = await pickImagesFromLibrary(true);
      if (picked.length === 0) return;
      setImages((prev) => [...prev, ...picked].slice(0, 20));
      setPdf(null);
      hapticLight();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  function removeAt(index: number) {
    setImages((prev) => prev.filter((_, i) => i !== index));
    setPdf(null);
  }

  function move(index: number, delta: number) {
    setImages((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setPdf(null);
  }

  async function makePdf() {
    if (images.length === 0) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    setPdf(null);
    try {
      const pages = await Promise.all(
        images.map(async (img) => {
          const b64 = await FileSystem.readAsStringAsync(img.uri, { encoding: FileSystem.EncodingType.Base64 });
          const mime = img.mimeType ?? 'image/jpeg';
          return `<div class="page"><img src="data:${mime};base64,${b64}" /></div>`;
        }),
      );
      const html = `<html><head><style>
        @page { size: A4; margin: 24pt; }
        * { box-sizing: border-box; }
        body { margin: 0; }
        .page { page-break-after: always; width: 100%; height: 100vh; display: flex; align-items: center; justify-content: center; }
        .page:last-child { page-break-after: auto; }
        img { max-width: 100%; max-height: 100%; object-fit: contain; }
      </style></head><body>${pages.join('')}</body></html>`;
      const { uri } = await Print.printToFileAsync({ html });
      const bytes = await fileSizeBytes(uri);
      const dest = `${FileSystem.documentDirectory ?? ''}formfit-documents/${Date.now()}.pdf`;
      await FileSystem.makeDirectoryAsync(`${FileSystem.documentDirectory ?? ''}formfit-documents`, {
        intermediates: true,
      }).catch(() => undefined);
      await FileSystem.moveAsync({ from: uri, to: dest });
      setPdf({ uri: dest, bytes });
      hapticLight();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function sharePdf() {
    if (!pdf) return;
    const result = await shareFile(pdf.uri, 'application/pdf');
    setStatus(result.message);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <Stack.Screen
        options={{
          headerShown: true,
          headerTitle: 'Images → PDF',
          headerStyle: { backgroundColor: theme.bg },
          headerTintColor: theme.text,
          headerTitleStyle: { color: theme.text },
          headerShadowVisible: false,
        }}
      />
      <ScrollView contentContainerStyle={styles.body}>
        <SectionTitle>Pages · {images.length}</SectionTitle>
        {images.length === 0 ? (
          <Text style={styles.empty}>Add up to 20 images — each becomes one A4 page, in the order shown.</Text>
        ) : (
          <View style={styles.grid}>
            {images.map((img, i) => (
              <View key={`${img.uri}-${i}`} style={styles.pageCard}>
                <Image
                  source={{ uri: img.uri }}
                  style={styles.thumb}
                  accessibilityLabel={`Page ${i + 1}${img.fileName ? `, ${img.fileName}` : ''}`}
                />
                <View style={styles.pageActions}>
                  <Pager label="‹" accessibilityLabel={`Move page ${i + 1} earlier`} disabled={i === 0} onPress={() => move(i, -1)} />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove page ${i + 1}`}
                    onPress={() => removeAt(i)}
                    hitSlop={8}
                    style={styles.remove}
                  >
                    <Text style={styles.removeLabel}>×</Text>
                  </Pressable>
                  <Pager
                    label="›"
                    accessibilityLabel={`Move page ${i + 1} later`}
                    disabled={i === images.length - 1}
                    onPress={() => move(i, 1)}
                  />
                </View>
              </View>
            ))}
          </View>
        )}

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}

        {pdf ? (
          <Card>
            <Text style={styles.done}>PDF ready · {images.length} pages · {formatBytes(pdf.bytes)}</Text>
            <PrimaryButton label="Share PDF" onPress={() => void sharePdf()} />
            {status ? (
              <Text style={styles.status} accessibilityLiveRegion="polite">
                {status}
              </Text>
            ) : null}
          </Card>
        ) : null}

        <PrimaryButton label="Add images" variant="secondary" onPress={() => void addImages()} />
        <PrimaryButton
          label={busy ? 'Building…' : 'Create PDF'}
          disabled={images.length === 0 || busy}
          onPress={() => void makePdf()}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function Pager({
  label,
  accessibilityLabel,
  disabled,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={[styles.pager, disabled && styles.pagerDisabled]}
    >
      <Text style={styles.pagerLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  body: {
    padding: theme.space.l,
    gap: theme.space.m,
    paddingBottom: theme.space.xl * 2,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.s },
  pageCard: { width: 104, gap: 6 },
  thumb: { width: 104, height: 104, borderRadius: 12, backgroundColor: theme.surfaceAlt },
  pageActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pager: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: theme.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pagerDisabled: { opacity: 0.35 },
  pagerLabel: { color: theme.text, fontSize: 18, lineHeight: 20, fontWeight: '700' },
  remove: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeLabel: { color: theme.danger, fontSize: 20, lineHeight: 22, fontWeight: '700' },
  empty: { color: theme.textMuted, lineHeight: 21, fontSize: 14 },
  error: { color: theme.danger, fontSize: 14, lineHeight: 20 },
  done: { color: theme.text, fontWeight: '700', marginBottom: theme.space.m, fontVariant: ['tabular-nums'] },
  status: { color: theme.textMuted, fontSize: 13, marginTop: theme.space.s, textAlign: 'center' },
});
