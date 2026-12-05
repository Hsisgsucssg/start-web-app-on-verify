import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { HistoryEntry, Preset } from '../lib/types';
import { allPresets, loadCustomPresets, loadHistory, saveCustomPresets, saveHistory } from '../lib/storage';
import { deleteFile } from '../lib/fileOps';

interface AppState {
  history: HistoryEntry[];
  customPresets: Preset[];
  presets: Preset[];
  addHistory: (entry: HistoryEntry) => void;
  removeHistory: (id: string) => void;
  clearHistory: () => void;
  addPreset: (preset: Preset) => void;
  updatePreset: (preset: Preset) => void;
  removePreset: (id: string) => void;
  hydrated: boolean;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [customPresets, setCustomPresets] = useState<Preset[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    (async () => {
      const [h, p] = await Promise.all([loadHistory(), loadCustomPresets()]);
      setHistory(h);
      setCustomPresets(p);
      setHydrated(true);
    })();
  }, []);

  const value = useMemo<AppState>(
    () => ({
      history,
      customPresets,
      presets: allPresets(customPresets),
      hydrated,
      addHistory: (entry) => {
        setHistory((prev) => {
          const next = [entry, ...prev].slice(0, 100);
          void saveHistory(next);
          return next;
        });
      },
      clearHistory: () => {
        history.forEach((e) => void deleteFile(e.uri));
        setHistory([]);
        void saveHistory([]);
      },
      removeHistory: (id) => {
        const gone = history.find((e) => e.id === id);
        if (gone) void deleteFile(gone.uri);
        const next = history.filter((e) => e.id !== id);
        setHistory(next);
        void saveHistory(next);
      },
      addPreset: (preset) => {
        setCustomPresets((prev) => {
          const next = [preset, ...prev];
          void saveCustomPresets(next);
          return next;
        });
      },
      updatePreset: (preset) => {
        setCustomPresets((prev) => {
          const next = prev.map((p) => (p.id === preset.id ? preset : p));
          void saveCustomPresets(next);
          return next;
        });
      },
      removePreset: (id) => {
        setCustomPresets((prev) => {
          const next = prev.filter((p) => p.id !== id);
          void saveCustomPresets(next);
          return next;
        });
      },
    }),
    [history, customPresets, hydrated],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppState(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAppState must be used inside AppProvider');
  return ctx;
}
