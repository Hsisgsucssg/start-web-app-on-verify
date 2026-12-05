import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import React from 'react';
import { View } from 'react-native';
import { AppProvider } from '../store/appStore';
import { MonetisationProvider } from '../lib/monetisation';
import { ThemeProvider, useTheme, useThemeContext } from '../lib/ThemeProvider';
import { fontFiles } from '../lib/theme';

function RootStack() {
  const palette = useTheme();
  const { scheme } = useThemeContext();
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="history" />
        <Stack.Screen name="presets" />
        <Stack.Screen name="pdf" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontFiles);

  if (!fontsLoaded && !fontError) {
    // The web document is already painted dark by +html.tsx, so this is a blank
    // frame rather than a white flash while the two font families load.
    return <View style={{ flex: 1, backgroundColor: '#080F19' }} />;
  }

  return (
    <ThemeProvider>
      <AppProvider>
        <MonetisationProvider>
          <RootStack />
        </MonetisationProvider>
      </AppProvider>
    </ThemeProvider>
  );
}
