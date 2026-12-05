import React, { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  Icon,
  IconButton,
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
import { createPdfFromImages } from '../lib/pdfExport';
import type { PdfPageLayout } from '../lib/pdfExport.types';
import { guardSupported, hapticLight, pickImagesFromLibrary, saveToLibrary, shareFile } from '../lib/media';
import { formatBytes } from '../lib/imageUtils';

const MAX_PAGES = 20;

interface Picked {
  uri: string;
  fileName?: string;
  mimeType?: string;
}

export default function PdfScreen() {
  const palette = useTheme();
  const [images, setImages] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdf, setPdf] = useState<{ uri: string; bytes: number } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [size, setSize] = useState<PdfPageLayout['size']>('a4');
  const [orientation, setOrientation] = useState<PdfPageLayout['orientation']>('portrait');

  async function addImages() {
    setError(null);
    setStatus(null);
    try {
      const picked = await pickImagesFromLibrary(true);
      if (picked.length === 0) return;
      const accepted: Picked[] = [];
      for (const item of picked) {
        try {
          guardSupported(item.fileName ?? item.uri.split('/').pop(), item.mimeType);
          accepted.push(item);
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e));
        }
      }
      if (accepted.length === 0) return;
      setImages((prev) => {
        const room = MAX_PAGES - prev.length;
        if (room <= 0) {
          setError(`A PDF holds up to ${MAX_PAGES} pages.`);
          return prev;
        }
        return [...prev, ...accepted.slice(0, room)];
      });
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
      const layout: PdfPageLayout = { size, orientation };
      const result = await createPdfFromImages(
        images.map((img) => ({ uri: img.uri, mimeType: img.mimeType })),
        layout,
      );
      setPdf({ uri: result.uri, bytes: result.bytes });
      setStatus(`PDF ready · ${images.length} ${images.length === 1 ? 'page' : 'pages'}`);
      hapticLight();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function exportPdf(action: 'save' | 'share') {
    if (!pdf) return;
    const outcome =
      action === 'save' ? await saveToLibrary(pdf.uri) : await shareFile(pdf.uri, 'application/pdf');
    if (!outcome.ok) setError(outcome.message);
    else setStatus(outcome.message);
  }

  return (
    <Screen>
      <TopBar title="Images → PDF" subtitle="One document, in order" />
      <PageScroll>
        <AppText variant="body" tone="muted" style={{ marginTop: space.sm }}>
          Add up to {MAX_PAGES} images, put them in order, and export a single PDF. Pages are re-encoded so
          photos keep their orientation and metadata is dropped.
        </AppText>

        <Card style={{ marginTop: space.xl, gap: space.md }}>
          {images.length === 0 ? (
            <EmptyState
              icon="file-plus"
              title="No pages yet"
              body="Pick a few images and they become pages, in the order you choose."
              action={{ label: 'Choose images', onPress: () => void addImages() }}
            />
          ) : (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <AppText variant="title">
                  {images.length} {images.length === 1 ? 'page' : 'pages'}
                </AppText>
                <Button label="Add" size="sm" variant="secondary" icon="plus" onPress={() => void addImages()} />
              </View>
              {images.map((image, index) => (
                <View
                  key={`${image.uri}-${index}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}
                >
                  <View style={{ width: 26, alignItems: 'center' }}>
                    <AppText variant="metaStrong" tone="muted">
                      {index + 1}
                    </AppText>
                  </View>
                  <Thumb uri={image.uri} size={48} label={image.fileName ?? `Page ${index + 1}`} />
                  <AppText variant="meta" numberOfLines={1} style={{ flex: 1 }}>
                    {image.fileName ?? `Image ${index + 1}`}
                  </AppText>
                  <View style={{ flexDirection: 'row' }}>
                    <IconButton
                      name="chevron-up"
                      label={`Move page ${index + 1} up`}
                      size={34}
                      disabled={index === 0}
                      tint={palette.textMuted}
                      onPress={() => move(index, -1)}
                    />
                    <IconButton
                      name="chevron-down"
                      label={`Move page ${index + 1} down`}
                      size={34}
                      disabled={index === images.length - 1}
                      tint={palette.textMuted}
                      onPress={() => move(index, 1)}
                    />
                    <IconButton
                      name="x"
                      label={`Remove page ${index + 1}`}
                      size={34}
                      tint={palette.textMuted}
                      onPress={() => removeAt(index)}
                    />
                  </View>
                </View>
              ))}
            </>
          )}
        </Card>

        <SectionHeading title="Page layout" />
        <Card style={{ gap: space.lg }}>
          <View style={{ gap: space.sm }}>
            <AppText variant="micro" tone="muted">
              Paper size
            </AppText>
            <Segmented
              label="Paper size"
              value={size}
              onChange={setSize}
              options={[
                { value: 'a4', label: 'A4' },
                { value: 'letter', label: 'Letter' },
              ]}
            />
          </View>
          <View style={{ gap: space.sm }}>
            <AppText variant="micro" tone="muted">
              Orientation
            </AppText>
            <Segmented
              label="Orientation"
              value={orientation}
              onChange={setOrientation}
              options={[
                { value: 'portrait', label: 'Portrait' },
                { value: 'landscape', label: 'Landscape' },
              ]}
            />
          </View>
          <AppText variant="meta" tone="subtle">
            Each image is fitted inside its page without cropping.
          </AppText>
        </Card>

        <View style={{ marginTop: space.xl, gap: space.md }}>
          <Button
            label={busy ? 'Building PDF…' : 'Create PDF'}
            icon="file-text"
            fullWidth
            loading={busy}
            disabled={images.length === 0 || busy}
            onPress={() => void makePdf()}
          />
          {busy ? <ProgressBar value={0.6} label="Encoding pages…" /> : null}
          {status && !pdf ? <Notice tone="success" title={status} /> : null}
          {error ? <Notice tone="error" title="Could not build the PDF" detail={error} /> : null}
        </View>

        {pdf ? (
          <Card style={{ marginTop: space.lg, gap: space.md }} animate>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: radius.sm,
                  backgroundColor: palette.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="check" size={20} color={palette.accentInk} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="title">Document ready</AppText>
                <AppText variant="meta" tone="muted">
                  {images.length} {images.length === 1 ? 'page' : 'pages'} · measured bytes
                </AppText>
              </View>
            </View>
            <StatRow
              items={[
                { label: 'Size', value: formatBytes(pdf.bytes) },
                { label: 'Paper', value: size.toUpperCase() },
                { label: 'Layout', value: orientation === 'portrait' ? 'Portrait' : 'Landscape' },
              ]}
            />
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <Button
                  label={Platform.OS === 'web' ? 'Download' : 'Save'}
                  icon="download"
                  fullWidth
                  onPress={() => void exportPdf('save')}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label="Share"
                  icon="share-2"
                  variant="secondary"
                  fullWidth
                  onPress={() => void exportPdf('share')}
                />
              </View>
            </View>
          </Card>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to image fitting"
          onPress={() => router.push('/')}
          style={{ marginTop: space.xxl, minHeight: 44, justifyContent: 'center' }}
        >
          <AppText variant="metaStrong" tone="accent" style={{ textAlign: 'center' }}>
            ← Back to image fitting
          </AppText>
        </Pressable>
        <View style={{ height: space.xxl }} />
      </PageScroll>
      <TabBar
        active="pdf"
        onNavigate={(route) => {
          if (route !== 'pdf') router.push(pathFor(route));
        }}
      />
    </Screen>
  );
}
