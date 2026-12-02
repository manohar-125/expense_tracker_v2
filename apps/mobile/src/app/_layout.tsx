import { useEffect } from 'react';
import { Stack as ExpoStack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider, useTheme } from '../theme';
import { AuthProvider } from '../context/AuthContext';
import { getApiBaseUrl, markApiCacheStale, notifyDataSynced } from '../services/api';
import { startAutoSync } from '../services/syncQueue';

const Stack = ExpoStack as any;

function RootNavigator() {
  const { colors, isDark } = useTheme();

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '700', fontSize: 16 },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="expense/[id]" options={{ title: 'Entry Details' }} />
        <Stack.Screen name="expense/[id]/edit" options={{ title: 'Edit Entry' }} />
        <Stack.Screen name="reports" options={{ title: 'Financial Reports' }} />
        <Stack.Screen name="+not-found" options={{ title: 'Not Found' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  useEffect(() => {
    return startAutoSync(getApiBaseUrl, () => {
      markApiCacheStale();
      notifyDataSynced();
    });
  }, []);

  return (
    <ThemeProvider>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </ThemeProvider>
  );
}
