import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Settings } from '@/types';
import { DEFAULT_SETTINGS, SETTINGS_KEY, mergeSettings, parseSettings, serializeSettings } from './settingsLogic';

interface SettingsContextValue {
  settings: Settings;
  update(patch: Partial<Settings>): void;
  /** true, sobald die gespeicherten Einstellungen gelesen wurden. */
  loaded: boolean;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  // Änderungen vor dem Laden nicht vom gespeicherten Stand überschreiben lassen.
  const touched = useRef(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(SETTINGS_KEY)
      .then((raw) => {
        if (cancelled || touched.current) return;
        setSettings(parseSettings(raw));
      })
      .catch(() => {
        // Speicher nicht lesbar → Standardwerte behalten.
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    touched.current = true;
    setSettings((current) => {
      const next = mergeSettings(current, patch);
      if (next.fontScale === current.fontScale && next.theme === current.theme) return current;
      AsyncStorage.setItem(SETTINGS_KEY, serializeSettings(next)).catch(() => {
        // Nicht speicherbar – die Änderung gilt trotzdem bis zum nächsten Start.
      });
      return next;
    });
  }, []);

  const value = useMemo(() => ({ settings, update, loaded }), [settings, update, loaded]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings muss innerhalb von <SettingsProvider> verwendet werden.');
  return ctx;
}
