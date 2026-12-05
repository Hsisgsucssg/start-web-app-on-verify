import AsyncStorage from '@react-native-async-storage/async-storage';
import type { HistoryEntry, Preset } from './types';
import { BUILT_IN_PRESETS } from './imageUtils';

const HISTORY_KEY = 'formfit.history.v1';
const PRESETS_KEY = 'formfit.presets.v1';

export async function loadHistory(): Promise<HistoryEntry[]> {
  const raw = await AsyncStorage.getItem(HISTORY_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveHistory(entries: HistoryEntry[]): Promise<void> {
  // Cap at 100 entries to keep storage bounded.
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, 100)));
}

export async function loadCustomPresets(): Promise<Preset[]> {
  const raw = await AsyncStorage.getItem(PRESETS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveCustomPresets(presets: Preset[]): Promise<void> {
  await AsyncStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
}

export function allPresets(custom: Preset[]): Preset[] {
  return [...custom, ...BUILT_IN_PRESETS];
}
