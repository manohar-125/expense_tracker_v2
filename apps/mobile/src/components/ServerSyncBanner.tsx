import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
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
  let message = 'Local ledger mode';
  let tint = colors.brass;
  let bg = colors.brassLight;
  let showSpinner = false;

  if (syncState.syncing) {
    showSpinner = true;
    message = `Syncing ${syncState.pendingCount || ''} pending entry(s)...`;
    tint = colors.primaryInk;
    bg = colors.primaryLight;
  } else if (serverStatus === 'waking') {
    showSpinner = true;
    message =
      syncState.pendingCount > 0
        ? `Local mode (${syncState.pendingCount} pending) · Connecting...`
        : 'Local mode · Connecting to server...';
    tint = colors.primaryInk;
    bg = colors.primaryLight;
  } else if (serverStatus === 'offline') {
    iconName = 'cloud-offline-outline';
    message =
      syncState.pendingCount > 0
        ? `Offline · ${syncState.pendingCount} queued locally`
        : 'Offline · Saved locally';
    tint = colors.brass;
    bg = colors.brassLight;
  } else if (syncState.pendingCount > 0) {
    iconName = 'cloud-upload-outline';
    message = `${syncState.pendingCount} local change(s) ready to sync`;
    tint = colors.primaryInk;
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
      style={[styles.banner, { backgroundColor: bg, borderColor: colors.cardBorder }]}
      onPress={handleRetry}
      activeOpacity={0.85}
    >
      <View style={styles.left}>
        {showSpinner ? (
          <ActivityIndicator size="small" color={tint} />
        ) : (
          <Ionicons name={iconName} size={14} color={tint} />
        )}
        <Text style={[styles.text, { color: colors.text }]} numberOfLines={1} ellipsizeMode="tail">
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
  },
  left: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  text: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  retry: {
    fontSize: 11,
    fontWeight: '700',
    flexShrink: 0,
  },
});
