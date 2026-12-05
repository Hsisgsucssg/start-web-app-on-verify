import React, { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { Card, PrimaryButton, SectionTitle } from '../components/ui';
import { theme } from '../lib/theme';
import { useAppState } from '../store/appStore';
import { validatePresetDraft } from '../lib/imageUtils';
import type { OutputFormat, Preset } from '../lib/types';

const FORMATS: OutputFormat[] = ['jpeg', 'png', 'webp'];

export default function PresetsScreen() {
  const { presets, customPresets, removePreset, addPreset } = useAppState();
  const [name, setName] = useState('');
  const [maxKB, setMaxKB] = useState('');
  const [longEdge, setLongEdge] = useState('');
  const [format, setFormat] = useState<OutputFormat>('jpeg');
  const [error, setError] = useState<string | null>(null);

  function confirmDelete(p: Preset) {
    if (Platform.OS === 'web') {
      removePreset(p.id);
      return;
    }
    Alert.alert('Delete preset?', `“${p.name}” will be removed from this device.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => removePreset(p.id) },
    ]);
  }

  function onCreate() {
    const draft = validatePresetDraft({ name, maxKB, longEdge });
    if (!draft.ok) {
      setError(draft.error);
      return;
    }
    setError(null);
    addPreset({
      id: `custom-${Date.now()}`,
      name: draft.name,
      maxBytes: draft.maxBytes,
      maxDimension: draft.maxDimension,
      format,
      builtIn: false,
    });
    setName('');
    setMaxKB('');
    setLongEdge('');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <Stack.Screen
        options={{
          headerShown: true,
          headerTitle: 'Presets',
          headerStyle: { backgroundColor: theme.bg },
          headerTintColor: theme.text,
          headerTitleStyle: { color: theme.text },
          headerShadowVisible: false,
        }}
      />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <SectionTitle>New preset</SectionTitle>
        <Card>
          <Text style={styles.label}>Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Client portal hero"
            placeholderTextColor={theme.textMuted}
            style={styles.input}
            accessibilityLabel="Preset name"
            maxLength={40}
          />
          <View style={styles.row}>
            <View style={styles.half}>
              <Text style={styles.label}>Max size (KB)</Text>
              <TextInput
                value={maxKB}
                onChangeText={setMaxKB}
                placeholder="300"
                keyboardType="numeric"
                inputMode="numeric"
                placeholderTextColor={theme.textMuted}
                style={styles.input}
                accessibilityLabel="Maximum file size in kilobytes"
                maxLength={6}
              />
            </View>
            <View style={styles.half}>
              <Text style={styles.label}>Long edge (px)</Text>
              <TextInput
                value={longEdge}
                onChangeText={setLongEdge}
                placeholder="1280"
                keyboardType="numeric"
                inputMode="numeric"
                placeholderTextColor={theme.textMuted}
                style={styles.input}
                accessibilityLabel="Maximum long edge in pixels"
                maxLength={5}
              />
            </View>
          </View>
          <Text style={styles.label}>Format</Text>
          <View style={styles.row}>
            {FORMATS.map((f) => (
              <Pressable
                key={f}
                accessibilityRole="button"
                accessibilityState={{ selected: format === f }}
                onPress={() => setFormat(f)}
                style={[styles.segment, format === f && styles.segmentActive]}
              >
                <Text style={[styles.segmentLabel, format === f && styles.segmentLabelActive]}>{f.toUpperCase()}</Text>
              </Pressable>
            ))}
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.createBtn}>
            <PrimaryButton label="Add preset" onPress={onCreate} />
          </View>
        </Card>

        <SectionTitle>Your presets</SectionTitle>
        {customPresets.length === 0 ? (
          <Card>
            <Text style={styles.empty}>No custom presets yet. Save the sizes you use often — they appear on the home screen.</Text>
          </Card>
        ) : (
          customPresets.map((p) => (
            <Card key={p.id}>
              <View style={styles.rowBetween}>
                <Text style={styles.name}>{p.name}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${p.name}`}
                  onPress={() => confirmDelete(p)}
                  hitSlop={10}
                >
                  <Text style={styles.delete}>Delete</Text>
                </Pressable>
              </View>
              <Text style={styles.meta}>{describe(p)}</Text>
            </Card>
          ))
        )}

        <SectionTitle>Built-in presets</SectionTitle>
        {presets
          .filter((p) => p.builtIn)
          .map((p) => (
            <Card key={p.id}>
              <Text style={styles.name}>{p.name}</Text>
              <Text style={styles.meta}>{describe(p)}</Text>
            </Card>
          ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function describe(p: Preset): string {
  const parts: string[] = [];
  if (p.maxBytes) parts.push(`${Math.round(p.maxBytes / 1024)} KB max`);
  if (p.maxDimension) parts.push(`${p.maxDimension} px long edge`);
  if (p.format) parts.push(p.format.toUpperCase());
  return parts.join(' · ');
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
  row: { flexDirection: 'row', gap: theme.space.s },
  half: { flex: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: theme.space.s },
  label: { color: theme.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', marginTop: theme.space.m, marginBottom: theme.space.xs },
  input: {
    backgroundColor: theme.surfaceAlt,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    color: theme.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  segment: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: theme.surfaceAlt,
    alignItems: 'center',
    minHeight: 44,
    justifyContent: 'center',
  },
  segmentActive: { backgroundColor: theme.accent },
  segmentLabel: { color: theme.textMuted, fontWeight: '600', fontSize: 13 },
  segmentLabelActive: { color: '#06263B' },
  createBtn: { marginTop: theme.space.m },
  error: { color: theme.danger, fontSize: 14, marginTop: theme.space.s },
  name: { color: theme.text, fontWeight: '700', flex: 1 },
  meta: { color: theme.textMuted, fontSize: 13, marginTop: 4 },
  delete: { color: theme.danger, fontWeight: '700', fontSize: 13 },
  empty: { color: theme.textMuted, fontSize: 14, lineHeight: 20 },
});
