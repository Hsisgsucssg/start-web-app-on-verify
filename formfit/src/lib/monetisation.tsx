import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Ad + Pro licence scaffolding.
 *
 * The AdMob native module (react-native-google-mobile-ads or the Expo ad
 * config plugin) is intentionally NOT installed here: it needs real AdMob app
 * IDs and a Google Mobile Ads account before it can build. This module gives
 * the app the full gating logic now, so wiring the real ad component later is
 * a one-file change (see README "Monetisation").
 */

const PRO_KEY = 'formfit.pro.v1';

interface MonetisationState {
  isPro: boolean;
  /** Simulated rewarded-ad gate: call after a successful ad watch, or when Pro. */
  unlockRewarded: () => void;
  setPro: (pro: boolean) => void;
}

const Ctx = createContext<MonetisationState | null>(null);

export function MonetisationProvider({ children }: { children: React.ReactNode }) {
  const [isPro, setIsPro] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(PRO_KEY)
      .then((v) => setIsPro(v === '1'))
      .catch(() => undefined);
  }, []);

  return (
    <Ctx.Provider
      value={{
        isPro,
        unlockRewarded: () => undefined,
        setPro: (pro) => {
          setIsPro(pro);
          void AsyncStorage.setItem(PRO_KEY, pro ? '1' : '0');
        },
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useMonetisation(): MonetisationState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useMonetisation must be used inside MonetisationProvider');
  return ctx;
}

/** Ad unit placeholders — replace with real unit IDs from the AdMob console. */
export const AD_UNITS = {
  bannerHome: 'ca-app-pub-3940256099942544/6300978111', // Google test banner
  interstitialAfterBatch: 'ca-app-pub-3940256099942544/1033173712', // Google test interstitial
} as const;
