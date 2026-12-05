import React, { useMemo, useState } from 'react';
import { Alert, Image, Modal, Platform, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import {
  AppText,
  Button,
  Card,
  Divider,
  EmptyState,
  Icon,
  IconButton,
  Notice,
  PageScroll,
  Screen,
  SectionHeading,
  StatRow,
  TabBar,
  Thumb,
  TopBar,
  pathFor,
} from '../components/ui';
import { radius, space } from '../lib/theme';
import { useTheme } from '../lib/ThemeProvider';
import { formatBytes } from '../lib/imageUtils';
import { saveToLibrary, shareFile } from '../lib/media';
import { useDisplayUri } from '../lib/useDisplayUri';
import { useAppState } from '../store/appStore';
import type { HistoryEntry } from '../lib/types';

function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()} · ${hours}:${minutes}`;
}

export default function HistoryScreen() {
  const palette = useTheme();
  const { history, removeHistory, clearHistory } = useAppState();
  const [selected, setSelected] = useState<HistoryEntry | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const totals = useMemo(() => {
    const original = history.reduce((sum, entry) => sum + entry.originalBytes, 0);
    const result = history.reduce((sum, entry) => sum + entry.resultBytes, 0);
    return { original, result, saved: Math.max(0, original - result) };
  }, [history]);

  function confirmClear() {
    if (Platform.OS === 'web') {
      clearHistory();
      setNotice('History cleared.');
      return;
    }
    Alert.alert('Clear history?', 'The files themselves stay where you saved them.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: () => {
          clearHistory();
          setNotice('History cleared.');
        },
      },
    ]);
  }

  async function exportEntry(entry: HistoryEntry, action: 'save' | 'share') {
    const outcome =
      action === 'save'
        ? await saveToLibrary(entry.uri)
        : await shareFile(entry.uri, `image/${entry.format}`);
    setNotice(outcome.ok ? outcome.message : outcome.message);
    if (!outcome.ok) setSelected(null);
  }

  function deleteEntry(entry: HistoryEntry) {
    removeHistory(entry.id);
    setSelected(null);
    setNotice(`“${entry.sourceName}” removed from history.`);
  }

  return (
    <Screen>
      <TopBar
        title="History"
        subtitle="Fitted on this device"
        right={
          history.length > 0 ? (
            <IconButton name="trash-2" label="Clear history" onPress={confirmClear} tint={palette.textMuted} />
          ) : undefined
        }
      />
      <PageScroll>
        {notice ? (
          <View style={{ marginTop: space.sm }}>
            <Notice tone="success" title={notice} />
          </View>
        ) : null}

        {history.length === 0 ? (
          <EmptyState
            icon="clock"
            title="Nothing fitted yet"
            body="Every image you compress or resize shows up here with its measured output size. Files stay on this device."
            action={{ label: 'Fit an image', onPress: () => router.push('/') }}
          />
        ) : (
          <>
            <Card style={{ marginTop: space.lg, gap: space.md }}>
              <AppText variant="micro" tone="muted">
                All time
              </AppText>
              <StatRow
                items={[
                  { label: 'Results', value: String(history.length) },
                  { label: 'Original', value: formatBytes(totals.original) },
                  { label: 'Saved', value: formatBytes(totals.saved) },
                ]}
              />
            </Card>

            <SectionHeading title="Results" hint="Tap one to reopen, share or delete it" />
            <View style={{ gap: space.sm }}>
              {history.map((entry) => (
                <HistoryRow key={entry.id} entry={entry} onOpen={() => setSelected(entry)} />
              ))}
            </View>
          </>
        )}
        <View style={{ height: space.xxl }} />
      </PageScroll>

      <Modal visible={Boolean(selected)} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <View
          style={{
            flex: 1,
            backgroundColor: palette.scheme === 'dark' ? 'rgba(0,0,0,0.72)' : 'rgba(15,23,42,0.45)',
            justifyContent: 'center',
            padding: space.xl,
          }}
        >
          {selected ? (
            <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center' }}>
              <Card style={{ gap: space.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <AppText variant="h2" style={{ flex: 1 }} numberOfLines={2}>
                    {selected.sourceName}
                  </AppText>
                  <IconButton name="x" label="Close preview" onPress={() => setSelected(null)} />
                </View>
                <DetailPreview entry={selected} />
                <StatRow
                  items={[
                    { label: 'Result', value: formatBytes(selected.resultBytes) },
                    { label: 'From', value: formatBytes(selected.originalBytes) },
                    { label: 'Pixels', value: `${selected.width}×${selected.height}` },
                  ]}
                />
                <AppText variant="meta" tone="muted">
                  {formatDate(selected.timestamp)}
                </AppText>
                <Divider />
                <View style={{ flexDirection: 'row', gap: space.sm }}>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={Platform.OS === 'web' ? 'Download' : 'Save'}
                      icon="download"
                      fullWidth
                      onPress={() => void exportEntry(selected, 'save')}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      label="Share"
                      icon="share-2"
                      variant="secondary"
                      fullWidth
                      onPress={() => void exportEntry(selected, 'share')}
                    />
                  </View>
                </View>
                <Button
                  label="Remove from history"
                  icon="trash-2"
                  variant="ghost"
                  onPress={() => deleteEntry(selected)}
                />
              </Card>
            </View>
          ) : null}
        </View>
      </Modal>

      <TabBar
        active="history"
        onNavigate={(route) => {
          if (route !== 'history') router.push(pathFor(route));
        }}
      />
    </Screen>
  );
}

function HistoryRow({ entry, onOpen }: { entry: HistoryEntry; onOpen: () => void }) {
  const palette = useTheme();
  const uri = useDisplayUri(entry.uri);
  const saved = entry.originalBytes - entry.resultBytes;
  const percent = entry.originalBytes > 0 ? Math.round((saved / entry.originalBytes) * 100) : 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${entry.sourceName}, ${formatBytes(entry.resultBytes)}, ${formatDate(entry.timestamp)}`}
      accessibilityHint="Opens preview with save, share and delete"
      onPress={onOpen}
      style={({ pressed }) => [
        { opacity: pressed ? 0.75 : 1, borderRadius: radius.lg },
      ]}
    >
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }} padded>
        <Thumb uri={uri} size={52} label={entry.sourceName} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {entry.sourceName}
          </AppText>
          <AppText variant="meta" tone="muted" numberOfLines={1}>
            {formatBytes(entry.resultBytes)} · {entry.width}×{entry.height}
            {percent > 0 ? ` · ${percent}% smaller` : ''}
          </AppText>
          <AppText variant="meta" tone="subtle">
            {formatDate(entry.timestamp)}
          </AppText>
        </View>
        <Icon name="chevron-right" size={18} color={palette.textMuted} />
      </Card>
    </Pressable>
  );
}

function DetailPreview({ entry }: { entry: HistoryEntry }) {
  const palette = useTheme();
  const uri = useDisplayUri(entry.uri);
  return (
    <View
      style={{
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: palette.surfaceAlt,
        aspectRatio: 4 / 3,
      }}
    >
      <PreviewImage uri={uri} label={entry.sourceName} />
    </View>
  );
}

function PreviewImage({ uri, label }: { uri: string; label: string }) {
  const palette = useTheme();
  const [failed, setFailed] = useState(false);
  if (!uri || failed) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="image" size={26} color={palette.textSubtle} />
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      style={{ width: '100%', height: '100%' }}
      resizeMode="contain"
      accessibilityLabel={label}
      onError={() => setFailed(true)}
    />
  );
}
