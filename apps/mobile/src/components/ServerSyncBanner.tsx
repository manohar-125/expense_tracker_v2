import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import {
  getServerStatus,
  subscribeServerStatus,
  ServerConnectionStatus,
} from '../services/serverStatus';
import {
  subscribeSyncState,
  triggerServerWakeAndSync,
} from '../services/syncQueue';
import { getApiBaseUrl, markApiCacheStale, notifyDataSynced } from '../services/api';

export const ServerSyncBanner: React.FC = () => {
  const { colors } = useTheme();
  const [serverStatus, setServerStatus] = useState<ServerConnectionStatus>(getServerStatus());
  const [syncState, setSyncState] = useState<{
    pendingCount: number;
    lastSyncAt: string | null;
    syncing: boolean;
  }>({ pendingCount: 0, lastSyncAt: null, syncing: false });

  useEffect(() => {
    const unsubStatus = subscribeServerStatus(setServerStatus);
    const unsubSync = subscribeSyncState(setSyncState);
    return () => {
      unsubStatus();
      unsubSync();
    };
  }, []);

  if (serverStatus === 'online' && syncState.pendingCount === 0 && !syncState.syncing) {
    return null;
  }

  let iconName: any = 'cloud-offline-outline';
  let message = 'Running locally';
  let tint = colors.warning;
  let bg = colors.warningLight;
  let showSpinner = false;

  if (syncState.syncing) {
    showSpinner = true;
    message = `Syncing ${syncState.pendingCount || ''} local change(s) to server...`;
    tint = colors.primary;
    bg = colors.primaryLight;
  } else if (serverStatus === 'waking') {
    showSpinner = true;
    message =
      syncState.pendingCount > 0
        ? `Running locally (${syncState.pendingCount} pending) · Waking server...`
        : 'Running locally · Waking server in background...';
    tint = colors.primary;
    bg = colors.primaryLight;
  } else if (serverStatus === 'offline') {
    iconName = 'cloud-offline-outline';
    message =
      syncState.pendingCount > 0
        ? `Local mode · ${syncState.pendingCount} pending change(s) saved`
        : 'Local mode · Server sleeping or offline';
    tint = colors.warning;
    bg = colors.warningLight;
  } else if (syncState.pendingCount > 0) {
    iconName = 'cloud-upload-outline';
    message = `${syncState.pendingCount} local change(s) ready to sync`;
    tint = colors.primary;
    bg = colors.primaryLight;
  }

  const handleRetry = () => {
    void triggerServerWakeAndSync(
      getApiBaseUrl,
      () => {
        markApiCacheStale();
        notifyDataSynced();
      },
      true,
    );
  };

  return (
    <TouchableOpacity
      style={[styles.banner, { backgroundColor: bg, borderColor: colors.borderLight }]}
      onPress={handleRetry}
      activeOpacity={0.85}
    >
      <View style={styles.left}>
        {showSpinner ? (
          <ActivityIndicator size="small" color={tint} />
        ) : (
          <Ionicons name={iconName} size={15} color={tint} />
        )}
        <Text style={[styles.text, { color: colors.text }]} numberOfLines={1}>
          {message}
        </Text>
      </View>
      {!showSpinner ? (
        <Text style={[styles.retry, { color: tint }]}>Sync</Text>
      ) : null}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  text: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
  },
  retry: {
    fontSize: 11,
    fontWeight: '800',
  },
});
