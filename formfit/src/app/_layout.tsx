import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { AppProvider } from '../store/appStore';
import { MonetisationProvider } from '../lib/monetisation';
import { theme } from '../lib/theme';

export default function RootLayout() {
  // Web: paint the document itself dark, so no light-on-white flash and the
  // page background matches what contrast tools measure.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.documentElement.style.backgroundColor = theme.bg;
    document.documentElement.style.colorScheme = 'dark';
    document.body.style.backgroundColor = theme.bg;
  }, []);

  return (
    <AppProvider>
      <MonetisationProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.bg },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="history" />
          <Stack.Screen name="presets" />
          <Stack.Screen name="pdf" />
        </Stack>
      </MonetisationProvider>
    </AppProvider>
  );
}
