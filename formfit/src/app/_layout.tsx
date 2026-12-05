import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppProvider } from '../store/appStore';
import { MonetisationProvider } from '../lib/monetisation';
import { theme } from '../lib/theme';

export default function RootLayout() {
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
