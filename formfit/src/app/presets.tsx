import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  AppText,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Icon,
  Notice,
  PageScroll,
  Screen,
  SectionHeading,
  Segmented,
  TabBar,
  TopBar,
  pathFor,
} from '../components/ui';
import { radius, space } from '../lib/theme';
import { useTheme } from '../lib/ThemeProvider';
import { formatBytes, sizeOptionLabel, validatePresetDraft } from '../lib/imageUtils';
import type { OutputFormat, Preset } from '../lib/types';
import { hapticLight } from '../lib/media';
import { useAppState } from '../store/appStore';

function presetMeta(preset: Preset): string {
  const parts: string[] = [];
  if (preset.maxBytes) parts.push(`max ${formatBytes(preset.maxBytes)}`);
  if (preset.maxDimension) parts.push(`long edge ${preset.maxDimension}px`);
  parts.push((preset.format ?? 'jpeg').toUpperCase());
  return parts.join(' · ');
}

export default function PresetsScreen() {
  const palette = useTheme();
  const { presets, addPreset, removePreset, updatePreset } = useAppState();

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [maxKB, setMaxKB] = useState('500');
  const [longEdge, setLongEdge] = useState('');
  const [format, setFormat] = useState<OutputFormat>('jpeg');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const builtIn = presets.filter((preset) => preset.builtIn);
  const custom = presets.filter((preset) => !preset.builtIn);

  function resetForm() {
    setFormOpen(false);
    setEditingId(null);
    setName('');
    setMaxKB('500');
    setLongEdge('');
    setFormat('jpeg');
    setError(null);
  }

  function startEdit(preset: Preset) {
    setFormOpen(true);
    setEditingId(preset.id);
    setName(preset.name);
    setMaxKB(preset.maxBytes ? String(Math.round(preset.maxBytes / 1024)) : '');
    setLongEdge(preset.maxDimension ? String(preset.maxDimension) : '');
    setFormat(preset.format ?? 'jpeg');
    setError(null);
    setStatus(null);
  }

  function save() {
    const draft = validatePresetDraft({ name, maxKB, longEdge });
    if (!draft.ok) {
      setError(draft.error);
      return;
    }
    const next: Preset = {
      id: editingId ?? `custom-${Date.now()}`,
      name: draft.name,
      maxBytes: draft.maxBytes,
      maxDimension: draft.maxDimension,
      format,
      builtIn: false,
    };
    if (editingId) updatePreset(next);
    else addPreset(next);
    setStatus(editingId ? 'Preset updated.' : `“${draft.name}” saved.`);
    hapticLight();
    resetForm();
  }

  return (
    <Screen>
      <TopBar title="Presets" subtitle="Reusable fit targets" />
      <PageScroll>
        <AppText variant="body" tone="muted" style={{ marginTop: space.sm }}>
          Set the target once and apply it from the Fit screen in a single tap.
        </AppText>

        {status ? (
          <View style={{ marginTop: space.lg }}>
            <Notice tone="success" title={status} />
          </View>
        ) : null}

        <SectionHeading title="Built in" hint="Tuned for the places images usually go" />
        <View style={{ gap: space.sm }}>
          {builtIn.map((preset) => (
            <Card key={preset.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: radius.sm,
                  backgroundColor: palette.surfaceAlt,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="bookmark" size={16} color={palette.textMuted} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {preset.name}
                </AppText>
                <AppText variant="meta" tone="muted">
                  {presetMeta(preset)}
                </AppText>
              </View>
              <Button
                label="Use"
                size="sm"
                variant="secondary"
                onPress={() => router.push({ pathname: '/', params: { preset: preset.id } })}
              />
            </Card>
          ))}
        </View>

        <SectionHeading
          title="Your presets"
          action={{
            label: formOpen ? 'Close' : 'New preset',
            onPress: () => (formOpen ? resetForm() : (setFormOpen(true), setStatus(null))),
          }}
        />

        {formOpen ? (
          <Card style={{ gap: space.lg, marginBottom: space.lg }}>
            <AppText variant="title">{editingId ? 'Edit preset' : 'New preset'}</AppText>
            <Field
              label="Name"
              value={name}
              onChangeText={setName}
              placeholder="e.g. Visa photo 240 KB"
              maxLength={40}
              autoFocus
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {[100, 250, 500, 1024].map((kb) => (
                <Chip
                  key={kb}
                  label={sizeOptionLabel(kb)}
                  selected={maxKB === String(kb)}
                  onPress={() => setMaxKB(String(kb))}
                />
              ))}
            </View>
            <Field
              label="Max file size"
              value={maxKB}
              onChangeText={(text) => setMaxKB(text.replace(/[^0-9.]/g, ''))}
              keyboardType="decimal-pad"
              suffix="KB"
              hint="Leave empty to constrain by pixels only."
            />
            <Field
              label="Long edge"
              value={longEdge}
              onChangeText={(text) => setLongEdge(text.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              suffix="px"
              hint="Optional. Keeps the aspect ratio, caps the longest side."
            />
            <View style={{ gap: space.sm }}>
              <AppText variant="metaStrong" tone="muted">
                Format
              </AppText>
              <Segmented
                label="Format"
                value={format}
                onChange={setFormat}
                options={[
                  { value: 'jpeg', label: 'JPG' },
                  { value: 'png', label: 'PNG' },
                  { value: 'webp', label: 'WebP' },
                ]}
              />
            </View>
            {error ? <Notice tone="error" title="Check the preset" detail={error} /> : null}
            <Button label={editingId ? 'Save changes' : 'Save preset'} icon="check" onPress={save} fullWidth />
          </Card>
        ) : null}

        {custom.length === 0 && !formOpen ? (
          <Card tone="alt">
            <EmptyState
              icon="bookmark"
              title="No presets yet"
              body="Save the targets you use often — a 240 KB visa photo, a 1080 px long edge, a 2 MB portfolio image."
              action={{ label: 'Create a preset', onPress: () => setFormOpen(true) }}
            />
          </Card>
        ) : (
          <View style={{ gap: space.sm }}>
            {custom.map((preset) => (
              <Card key={preset.id} style={{ gap: space.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: radius.sm,
                      backgroundColor: palette.accentSoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon name="bookmark" size={16} color={palette.accentInk} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {preset.name}
                    </AppText>
                    <AppText variant="meta" tone="muted">
                      {presetMeta(preset)}
                    </AppText>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: space.sm }}>
                  <View style={{ flex: 1 }}>
                    <Button
                      label="Use"
                      size="sm"
                      icon="zap"
                      fullWidth
                      onPress={() => router.push({ pathname: '/', params: { preset: preset.id } })}
                    />
                  </View>
                  <Button label="Edit" size="sm" variant="secondary" icon="edit-2" onPress={() => startEdit(preset)} />
                  <Button
                    label="Delete"
                    size="sm"
                    variant="danger"
                    icon="trash-2"
                    accessibilityHint={`Delete ${preset.name}`}
                    onPress={() => {
                      removePreset(preset.id);
                      setStatus(`“${preset.name}” deleted.`);
                    }}
                  />
                </View>
              </Card>
            ))}
          </View>
        )}
        <View style={{ height: space.xxl }} />
      </PageScroll>
      <TabBar
        active="presets"
        onNavigate={(route) => {
          if (route !== 'presets') router.push(pathFor(route));
        }}
      />
    </Screen>
  );
}
