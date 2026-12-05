import React, { useState } from 'react';
import { Alert, FlatList, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { PrimaryButton } from '../components/ui';
import { theme } from '../lib/theme';
import { formatBytes } from '../lib/imageUtils';
import { saveToLibrary, shareFile } from '../lib/media';
import { useDisplayUri } from '../lib/useDisplayUri';
import { useAppState } from '../store/appStore';
import type { HistoryEntry } from '../lib/types';

export default function HistoryScreen() {
  const { history, clearHistory, removeHistory } = useAppState();
  const [status, setStatus] = useState<string | null>(null);

  function confirmClear() {
    if (Platform.OS === 'web') {
      clearHistory();
      return;
    }
    Alert.alert('Clear history?', 'This removes every entry and its saved copy from this device.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => clearHistory() },
    ]);
  }

  async function onSave(item: HistoryEntry) {
    const result = await saveToLibrary(item.uri);
    setStatus(result.message);
  }

  async function onShare(item: HistoryEntry) {
    const result = await shareFile(item.uri, `image/${item.format === 'jpeg' ? 'jpeg' : item.format}`);
    setStatus(result.message);
  }

  function onDelete(item: HistoryEntry) {
    if (Platform.OS === 'web') {
      removeHistory(item.id);
      return;
    }
    Alert.alert('Delete entry?', `“${item.sourceName}” will be removed from history.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => removeHistory(item.id) },
    ]);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <Stack.Screen
        options={{
          headerShown: true,
          headerTitle: 'History',
          headerStyle: { backgroundColor: theme.bg },
          headerTintColor: theme.text,
          headerTitleStyle: { color: theme.text },
          headerShadowVisible: false,
        }}
      />
      <View style={styles.body}>
        {history.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyTitle}>Nothing fitted yet</Text>
            <Text style={styles.empty}>Pick an image on the home screen and it lands here, with its original and final size.</Text>
          </View>
        ) : (
          <FlatList
            data={history}
            keyExtractor={(item) => item.id}
            ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
            contentContainerStyle={styles.list}
            ListFooterComponent={
              <View style={styles.footer}>
                {status ? (
                  <Text style={styles.status} accessibilityLiveRegion="polite">
                    {status}
                  </Text>
                ) : null}
                <PrimaryButton label="Clear history" variant="danger" onPress={confirmClear} />
              </View>
            }
            renderItem={({ item }) => (
              <Entry item={item} onSave={() => void onSave(item)} onShare={() => void onShare(item)} onDelete={() => onDelete(item)} />
            )}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

function Entry({
  item,
  onSave,
  onShare,
  onDelete,
}: {
  item: HistoryEntry;
  onSave: () => void;
  onShare: () => void;
  onDelete: () => void;
}) {
  const pct =
    item.originalBytes > 0 ? Math.round(((item.originalBytes - item.resultBytes) / item.originalBytes) * 100) : 0;
  const when = new Date(item.timestamp).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const thumbUri = useDisplayUri(item.uri);
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <Image source={{ uri: thumbUri }} style={styles.thumb} accessibilityLabel={`Fitted image of ${item.sourceName}`} />
        <View style={styles.metaWrap}>
          <Text style={styles.name} numberOfLines={1}>
            {item.sourceName}
          </Text>
          <Text style={styles.meta}>
            {formatBytes(item.originalBytes)} → {formatBytes(item.resultBytes)} · {item.format.toUpperCase()} ·{' '}
            {item.width}×{item.height}
          </Text>
          <Text style={[styles.saving, pct < 0 && styles.grew]}>
            {pct > 0 ? `${pct}% smaller` : pct < 0 ? `${Math.abs(pct)}% larger` : 'same size'} · {when}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${item.sourceName}`} onPress={onDelete} hitSlop={10}>
          <Text style={styles.delete}>×</Text>
        </Pressable>
      </View>
      <View style={styles.actions}>
        <Action label="Save" onPress={onSave} />
        <Action label="Share" onPress={onShare} />
      </View>
    </View>
  );
}

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
    >
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  body: {
    flex: 1,
    paddingHorizontal: theme.space.l,
    paddingTop: theme.space.m,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  list: { paddingBottom: theme.space.l },
  emptyWrap: { paddingTop: theme.space.xl, gap: theme.space.s, paddingHorizontal: theme.space.m },
  emptyTitle: { color: theme.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  empty: { color: theme.textMuted, textAlign: 'center', lineHeight: 21, fontSize: 14 },
  card: {
    backgroundColor: theme.surface,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.border,
    padding: theme.space.m,
    gap: theme.space.m,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: theme.space.m },
  thumb: { width: 56, height: 56, borderRadius: 10, backgroundColor: theme.surfaceAlt },
  metaWrap: { flex: 1 },
  name: { color: theme.text, fontWeight: '700' },
  meta: { color: theme.textMuted, fontSize: 13, marginTop: 3, fontVariant: ['tabular-nums'] },
  saving: { color: theme.success, fontSize: 12, marginTop: 3, fontWeight: '600' },
  grew: { color: theme.danger },
  delete: { color: theme.textMuted, fontSize: 24, lineHeight: 26, paddingHorizontal: 4 },
  actions: { flexDirection: 'row', gap: theme.space.s },
  action: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: theme.surfaceAlt,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPressed: { opacity: 0.7 },
  actionLabel: { color: theme.accent, fontWeight: '700', fontSize: 14 },
  footer: { gap: theme.space.s, marginTop: theme.space.l },
  status: { color: theme.textMuted, fontSize: 13, textAlign: 'center' },
});
