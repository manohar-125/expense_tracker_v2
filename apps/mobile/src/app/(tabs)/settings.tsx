import { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView as RNKeyboardAvoidingView,
  Platform,
} from 'react-native';

const KeyboardAvoidingView = RNKeyboardAvoidingView as any;
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Category } from '@expense-tracker/shared';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import {
  getApiBaseUrl,
  clearApiCache,
  fetchFromApi,
  markApiCacheStale,
  notifyDataSynced,
  subscribeDataSync,
} from '../../services/api';
import { flushSyncQueue, subscribeSyncState, triggerServerWakeAndSync } from '../../services/syncQueue';
import { categoryService } from '../../services/categoryService';
import { expenseService } from '../../features/expenses/expenseService';
import { BudgetPlannerSheet } from '../../components/BudgetPlannerSheet';
import { toLocalMonthKey } from '../../components/CalendarDatePickerModal';

interface VendorRow {
  id: string;
  name: string;
}

export default function SettingsScreen() {
  const { colors, themeMode, setThemeMode } = useTheme();
  const { user, isAuthenticated, login, register, logout } = useAuth();

  // Auth Form State
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const passwordInputRef = useRef<any>(null);
  const confirmPasswordInputRef = useRef<any>(null);

  // Ledger Management State
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);
  const [vendorsModalOpen, setVendorsModalOpen] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newVendorName, setNewVendorName] = useState('');
  const [ledgerSaving, setLedgerSaving] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Diagnostics State
  const [testingPing, setTestingPing] = useState(false);
  const [pingResult, setPingResult] = useState<{
    status: 'idle' | 'success' | 'failed';
    ms?: number;
    message?: string;
  }>({ status: 'idle' });
  const [cacheCleared, setCacheCleared] = useState(false);
  const [syncState, setSyncState] = useState<{
    pendingCount: number;
    lastSyncAt: string | null;
    syncing: boolean;
  }>({ pendingCount: 0, lastSyncAt: null, syncing: false });

  useEffect(() => {
    return subscribeSyncState(setSyncState);
  }, []);

  const loadLedgerDirectory = useCallback(async () => {
    if (!isAuthenticated || !user?.id) {
      setCategories([]);
      setVendors([]);
      return;
    }
    try {
      const [cats, vens] = await Promise.all([
        categoryService.getAll(),
        fetchFromApi<VendorRow[]>('/vendors'),
      ]);
      setCategories(cats);
      setVendors(vens);
    } catch {
      // Directory refreshes silently on next open
    }
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    void loadLedgerDirectory();
  }, [loadLedgerDirectory]);

  useEffect(() => {
    return subscribeDataSync(() => {
      void loadLedgerDirectory();
    });
  }, [loadLedgerDirectory]);

  const baseUrl = getApiBaseUrl();

  const handleAuthSubmit = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      Alert.alert('Required', 'Please enter your email and password.');
      return;
    }
    if (!/\S+@\S+\.\S+/.test(trimmedEmail)) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }
    if (authMode === 'register' && password.length < 6) {
      Alert.alert('Weak Password', 'Password must be at least 6 characters.');
      return;
    }
    if (authMode === 'register' && password !== confirmPassword) {
      Alert.alert('Password Mismatch', 'Password and Confirm Password must match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      if (authMode === 'login') {
        await login(trimmedEmail, password);
        try {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch {}
        Alert.alert('Welcome Back', `Logged in as ${trimmedEmail}`);
      } else {
        await register(trimmedEmail, password);
        try {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch {}
        Alert.alert('Account Created', `Registered and logged in as ${trimmedEmail}`);
      }
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
    } catch (e: any) {
      Alert.alert('Authentication Failed', e.message || 'Please check your credentials.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = () => {
    const performLogout = async () => {
      await logout();
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } catch {}
    };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Sign out of this device?')) {
        void performLogout();
      }
      return;
    }
    Alert.alert('Sign Out', 'Are you sure you want to log out of this device?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: () => void performLogout(),
      },
    ]);
  };

  const handleCreateCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      Alert.alert('Required', 'Enter a category name.');
      return;
    }
    setLedgerSaving(true);
    try {
      await categoryService.createCategory({ name: trimmed });
      setNewCategoryName('');
      markApiCacheStale('/categories');
      notifyDataSynced();
      await loadLedgerDirectory();
    } catch (e: any) {
      Alert.alert('Category Error', e?.message || 'Could not add category.');
    } finally {
      setLedgerSaving(false);
    }
  };

  const handleDeleteCategory = (cat: Category) => {
    const performDelete = async () => {
      try {
        await categoryService.deleteCategory(cat.id);
        markApiCacheStale();
        notifyDataSynced();
        await loadLedgerDirectory();
      } catch (e: any) {
        Alert.alert('Cannot Remove Category', e?.message || 'Could not remove category.');
      }
    };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Remove "${cat.name}"?`)) {
        void performDelete();
      }
      return;
    }
    Alert.alert('Remove Category', `Archive or delete "${cat.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void performDelete() },
    ]);
  };

  const handleCreateVendor = async () => {
    const trimmed = newVendorName.trim();
    if (!trimmed) {
      Alert.alert('Required', 'Enter a vendor or merchant name.');
      return;
    }
    setLedgerSaving(true);
    try {
      await fetchFromApi<VendorRow>('/vendors', {
        method: 'POST',
        body: JSON.stringify({ name: trimmed }),
      });
      setNewVendorName('');
      markApiCacheStale('/vendors');
      notifyDataSynced();
      await loadLedgerDirectory();
    } catch (e: any) {
      Alert.alert('Vendor Error', e?.message || 'Could not add vendor.');
    } finally {
      setLedgerSaving(false);
    }
  };

  const handleDeleteVendor = (vendor: VendorRow) => {
    const performDelete = async () => {
      try {
        await fetchFromApi(`/vendors/${vendor.id}`, { method: 'DELETE' });
        markApiCacheStale('/vendors');
        notifyDataSynced();
        await loadLedgerDirectory();
      } catch (e: any) {
        Alert.alert('Cannot Remove Vendor', e?.message || 'Could not remove vendor.');
      }
    };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Delete vendor "${vendor.name}"?`)) {
        void performDelete();
      }
      return;
    }
    Alert.alert('Delete Vendor', `Remove "${vendor.name}" from your directory?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void performDelete() },
    ]);
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      await expenseService.shareCsv(toLocalMonthKey());
    } catch (e: any) {
      Alert.alert('Export Failed', e?.message || 'Could not export monthly CSV.');
    } finally {
      setExportingCsv(false);
    }
  };

  const handlePing = async () => {
    setTestingPing(true);
    setPingResult({ status: 'idle' });
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}

    const startTime = Date.now();
    try {
      await fetchFromApi('/health', { skipCache: true, timeoutMs: 45000 });
      const duration = Date.now() - startTime;
      setPingResult({
        status: 'success',
        ms: duration,
        message: `Connected in ${duration}ms`,
      });
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}
    } catch (err: any) {
      setPingResult({
        status: 'failed',
        message: err.message || 'Connection failed',
      });
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } catch {}
    } finally {
      setTestingPing(false);
    }
  };

  const handleClearCache = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    clearApiCache(undefined, true);
    setCacheCleared(true);
    setTimeout(() => setCacheCleared(false), 2500);
  };

  const handlePinWidget = async () => {
    try {
      const { requestPinWidget } = require('react-native-android-widget');
      const accepted = await requestPinWidget({ widgetName: 'QuickAddWidget' });
      if (!accepted) {
        Alert.alert(
          'Add from Launcher',
          'Long-press your Android home screen, tap Widgets, and drag "Quick Add (+)" onto your screen.',
        );
      }
    } catch {
      Alert.alert(
        'Development / APK Build Required',
        'Home screen widgets work in your EAS APK or development build (not Expo Go). Long-press your home screen to add "Quick Add (+)".',
      );
    }
  };

  const handleManualSync = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    await triggerServerWakeAndSync(
      getApiBaseUrl,
      () => {
        markApiCacheStale();
        notifyDataSynced();
      },
      true,
    );
    const result = await flushSyncQueue(getApiBaseUrl, () => {
      markApiCacheStale();
      notifyDataSynced();
    });
    if (result.remaining === 0) {
      Alert.alert(
        'Cloud Sync Complete',
        result.synced > 0
          ? `Pushed ${result.synced} queued update(s) to Neon DB.`
          : 'All entries are already up to date in Neon DB.',
      );
    } else {
      Alert.alert(
        'Sync Deferred',
        `${result.remaining} update(s) still queued and will auto-retry every 3 hours.`,
      );
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
      {/* 1. Account & Authentication Card */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
        <View style={styles.cardHeader}>
          <Ionicons name="person-circle-outline" size={20} color={colors.primary} />
          <Text style={[styles.cardTitle, { color: colors.text }]}>Ledger Account & Vault</Text>
        </View>

        {isAuthenticated && user ? (
          <View style={styles.profileBox}>
            <View style={styles.profileTop}>
              <View style={[styles.avatarBox, { backgroundColor: colors.primary }]}>
                <Text style={styles.avatarText}>
                  {user.email ? user.email.slice(0, 2).toUpperCase() : 'ME'}
                </Text>
              </View>
              <View style={styles.profileDetails}>
                <Text style={[styles.profileEmail, { color: colors.text }]} numberOfLines={1}>
                  {user.email}
                </Text>
                <View style={styles.badgeRow}>
                  <View style={[styles.verifiedBadge, { backgroundColor: colors.successLight }]}>
                    <Ionicons name="shield-checkmark" size={12} color={colors.success} />
                    <Text style={[styles.verifiedBadgeText, { color: colors.success }]}>
                      Encrypted Vault Active
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.logoutBtn, { borderColor: colors.border }]}
              onPress={handleLogout}
            >
              <Ionicons name="log-out-outline" size={16} color={colors.danger} />
              <Text style={[styles.logoutBtnText, { color: colors.danger }]}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.authBox}>
            <View style={[styles.authModeTrack, { backgroundColor: colors.cardElevated, borderColor: colors.borderLight }]}>
              <TouchableOpacity
                style={[
                  styles.authModeBtn,
                  authMode === 'login' && { backgroundColor: colors.card },
                ]}
                onPress={() => {
                  setAuthMode('login');
                  setPassword('');
                  setConfirmPassword('');
                }}
              >
                <Text
                  style={[
                    styles.authModeText,
                    { color: authMode === 'login' ? colors.primary : colors.textSecondary },
                  ]}
                >
                  Sign In
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.authModeBtn,
                  authMode === 'register' && { backgroundColor: colors.card },
                ]}
                onPress={() => {
                  setAuthMode('register');
                  setPassword('');
                  setConfirmPassword('');
                }}
              >
                <Text
                  style={[
                    styles.authModeText,
                    { color: authMode === 'register' ? colors.primary : colors.textSecondary },
                  ]}
                >
                  Create Account
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.authInputs}>
              <TextInput
                style={[
                  styles.authInput,
                  {
                    color: colors.text,
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.inputBorder,
                  },
                ]}
                placeholder="Email address"
                placeholderTextColor={colors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                returnKeyType="next"
                onSubmitEditing={() => passwordInputRef.current?.focus()}
                value={email}
                onChangeText={setEmail}
              />
              <View
                style={[
                  styles.passwordRow,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.inputBorder,
                  },
                ]}
              >
                <TextInput
                  ref={passwordInputRef}
                  style={[styles.passwordInput, { color: colors.text }]}
                  placeholder="Password"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={!showPassword}
                  returnKeyType={authMode === 'register' ? 'next' : 'done'}
                  onSubmitEditing={() => {
                    if (authMode === 'register') confirmPasswordInputRef.current?.focus();
                    else void handleAuthSubmit();
                  }}
                  value={password}
                  onChangeText={setPassword}
                />
                <TouchableOpacity
                  style={styles.eyeBtn}
                  onPress={() => setShowPassword((prev) => !prev)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>
              </View>

              {authMode === 'register' ? (
                <TextInput
                  ref={confirmPasswordInputRef}
                  style={[
                    styles.authInput,
                    {
                      color: colors.text,
                      backgroundColor: colors.inputBackground,
                      borderColor: colors.inputBorder,
                    },
                  ]}
                  placeholder="Confirm password"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={!showPassword}
                  returnKeyType="done"
                  onSubmitEditing={() => void handleAuthSubmit()}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                />
              ) : null}

              <TouchableOpacity
                style={[styles.authSubmitBtn, { backgroundColor: colors.primary }]}
                onPress={handleAuthSubmit}
                disabled={authSubmitting}
                activeOpacity={0.85}
              >
                {authSubmitting ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.authSubmitText}>
                    {authMode === 'login' ? 'Sign In to Ledger' : 'Create Encrypted Vault'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {/* 2. Appearance & Classical Theme Toggle */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
        <View style={styles.cardHeader}>
          <Ionicons name="color-palette-outline" size={20} color={colors.primary} />
          <Text style={[styles.cardTitle, { color: colors.text }]}>Appearance & Theme</Text>
        </View>

        <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>
          Classical Financial Ledger Styling
        </Text>

        <View style={[styles.themeSegmentTrack, { backgroundColor: colors.cardElevated, borderColor: colors.borderLight }]}>
          <TouchableOpacity
            style={[
              styles.themeSegmentBtn,
              themeMode === 'light' && { backgroundColor: colors.card },
            ]}
            onPress={() => {
              try {
                Haptics.selectionAsync();
              } catch {}
              setThemeMode('light');
            }}
          >
            <Ionicons
              name="sunny"
              size={14}
              color={themeMode === 'light' ? colors.gold : colors.textSecondary}
            />
            <Text
              style={[
                styles.themeSegmentText,
                { color: themeMode === 'light' ? colors.text : colors.textSecondary },
              ]}
            >
              Light (Passbook)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.themeSegmentBtn,
              themeMode === 'dark' && { backgroundColor: colors.card },
            ]}
            onPress={() => {
              try {
                Haptics.selectionAsync();
              } catch {}
              setThemeMode('dark');
            }}
          >
            <Ionicons
              name="moon"
              size={14}
              color={themeMode === 'dark' ? colors.primary : colors.textSecondary}
            />
            <Text
              style={[
                styles.themeSegmentText,
                { color: themeMode === 'dark' ? colors.text : colors.textSecondary },
              ]}
            >
              Dark (Midnight)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.themeSegmentBtn,
              themeMode === 'system' && { backgroundColor: colors.card },
            ]}
            onPress={() => {
              try {
                Haptics.selectionAsync();
              } catch {}
              setThemeMode('system');
            }}
          >
            <Ionicons
              name="phone-portrait-outline"
              size={14}
              color={themeMode === 'system' ? colors.text : colors.textSecondary}
            />
            <Text
              style={[
                styles.themeSegmentText,
                { color: themeMode === 'system' ? colors.text : colors.textSecondary },
              ]}
            >
              System
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 3. LAN & Server Diagnostics */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
        <View style={styles.cardHeader}>
          <Ionicons name="wifi-outline" size={20} color={colors.primary} />
          <Text style={[styles.cardTitle, { color: colors.text }]}>LAN & Server Diagnostics</Text>
        </View>

        <View style={styles.diagInfo}>
          <View style={styles.diagRow}>
            <Text style={[styles.diagLabel, { color: colors.textSecondary }]}>Active Endpoint</Text>
            <Text style={[styles.diagValue, { color: colors.text }]} numberOfLines={1}>
              {baseUrl}
            </Text>
          </View>
          <View style={styles.diagRow}>
            <Text style={[styles.diagLabel, { color: colors.textSecondary }]}>TCP Timeout</Text>
            <Text style={[styles.diagValue, { color: colors.text }]}>45.0s (Cold-Start Safe)</Text>
          </View>
          <View style={styles.diagRow}>
            <Text style={[styles.diagLabel, { color: colors.textSecondary }]}>Database</Text>
            <Text style={[styles.diagValue, { color: colors.text }]}>PostgreSQL (Neon Cloud)</Text>
          </View>
          <View style={styles.diagRow}>
            <Text style={[styles.diagLabel, { color: colors.textSecondary }]}>Auto-Sync Interval</Text>
            <Text style={[styles.diagValue, { color: colors.text }]}>
              Every 3h ({syncState.pendingCount} pending)
            </Text>
          </View>

          <View style={styles.diagActionRow}>
            <TouchableOpacity
              style={[styles.pingBtn, { backgroundColor: colors.primary }, testingPing && { opacity: 0.6 }]}
              onPress={handlePing}
              disabled={testingPing}
            >
              {testingPing ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="pulse" size={15} color="#fff" />
              )}
              <Text style={styles.pingBtnText}>
                {testingPing ? 'Pinging...' : 'Test Server'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.purgeBtn, { borderColor: colors.border }]}
              onPress={handleManualSync}
              disabled={syncState.syncing}
            >
              <Text style={[styles.purgeBtnText, { color: colors.primary }]}>
                {syncState.syncing ? 'Syncing...' : 'Sync Now'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.purgeBtn, { borderColor: colors.border }]}
              onPress={handleClearCache}
            >
              <Text style={[styles.purgeBtnText, { color: colors.textSecondary }]}>
                {cacheCleared ? 'Purged!' : 'Purge Cache'}
              </Text>
            </TouchableOpacity>
          </View>

          {pingResult.status === 'success' ? (
            <View style={[styles.diagStatusSuccess, { backgroundColor: colors.successLight }]}>
              <Ionicons name="checkmark-circle" size={15} color={colors.success} />
              <Text style={[styles.diagStatusSuccessText, { color: colors.success }]}>
                {pingResult.message}
              </Text>
            </View>
          ) : null}

          {pingResult.status === 'failed' ? (
            <View style={[styles.diagStatusFailed, { backgroundColor: colors.dangerLight }]}>
              <Ionicons name="alert-circle" size={15} color={colors.danger} />
              <Text style={[styles.diagStatusFailedText, { color: colors.danger }]}>
                {pingResult.message}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* 4. Ledger Controls (Authenticated) */}
      {isAuthenticated ? (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.cardHeader}>
            <Ionicons name="book-outline" size={20} color={colors.primary} />
            <Text style={[styles.cardTitle, { color: colors.text }]}>Ledger Controls</Text>
          </View>
          <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>
            Configure monthly spending caps, categories, merchants, and CSV backups.
          </Text>

          <View style={styles.controlList}>
            <TouchableOpacity
              style={[styles.controlRow, { borderColor: colors.borderLight, backgroundColor: colors.cardElevated }]}
              onPress={() => setBudgetModalOpen(true)}
              activeOpacity={0.8}
            >
              <View style={styles.controlLeft}>
                <Ionicons name="wallet-outline" size={18} color={colors.primary} />
                <View>
                  <Text style={[styles.controlTitle, { color: colors.text }]}>Monthly Budget Planner</Text>
                  <Text style={[styles.controlSub, { color: colors.textSecondary }]}>
                    Set total or category caps (0 = no cap)
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.controlRow, { borderColor: colors.borderLight, backgroundColor: colors.cardElevated }]}
              onPress={() => setCategoriesModalOpen(true)}
              activeOpacity={0.8}
            >
              <View style={styles.controlLeft}>
                <Ionicons name="pricetags-outline" size={18} color={colors.primary} />
                <View>
                  <Text style={[styles.controlTitle, { color: colors.text }]}>Categories ({categories.length})</Text>
                  <Text style={[styles.controlSub, { color: colors.textSecondary }]}>
                    Add or remove custom spending heads
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.controlRow, { borderColor: colors.borderLight, backgroundColor: colors.cardElevated }]}
              onPress={() => setVendorsModalOpen(true)}
              activeOpacity={0.8}
            >
              <View style={styles.controlLeft}>
                <Ionicons name="storefront-outline" size={18} color={colors.primary} />
                <View>
                  <Text style={[styles.controlTitle, { color: colors.text }]}>Vendors Directory ({vendors.length})</Text>
                  <Text style={[styles.controlSub, { color: colors.textSecondary }]}>
                    Manage saved merchants & payees
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.controlRow, { borderColor: colors.borderLight, backgroundColor: colors.cardElevated }]}
              onPress={handleExportCsv}
              disabled={exportingCsv}
              activeOpacity={0.8}
            >
              <View style={styles.controlLeft}>
                <Ionicons name="download-outline" size={18} color={colors.primary} />
                <View>
                  <Text style={[styles.controlTitle, { color: colors.text }]}>
                    {exportingCsv ? 'Preparing CSV...' : 'Export Monthly CSV'}
                  </Text>
                  <Text style={[styles.controlSub, { color: colors.textSecondary }]}>
                    Share or download {toLocalMonthKey()} expenses
                  </Text>
                </View>
              </View>
              <Ionicons name="share-outline" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* 5. Android Home Screen Widget */}
      {Platform.OS === 'android' ? (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.cardHeader}>
            <Ionicons name="apps-outline" size={20} color={colors.primary} />
            <Text style={[styles.cardTitle, { color: colors.text }]}>Home Screen Quick Widget</Text>
          </View>
          <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>
            Pin the 1×1 + quick-add button directly to your Android home screen (EAS APK / dev build).
          </Text>
          <TouchableOpacity
            style={[styles.authSubmitBtn, { backgroundColor: colors.primary }]}
            onPress={handlePinWidget}
            activeOpacity={0.85}
          >
            <Text style={styles.authSubmitText}>Pin Quick Add Widget</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={{ height: 40 }} />
      </ScrollView>

      <BudgetPlannerSheet
        visible={budgetModalOpen}
        month={toLocalMonthKey()}
        categories={categories}
        onClose={() => setBudgetModalOpen(false)}
        onBudgetUpdated={() => {
          markApiCacheStale();
          notifyDataSynced();
        }}
      />

      {/* Categories Directory Modal */}
      <Modal
        visible={categoriesModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCategoriesModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Categories</Text>
              <TouchableOpacity onPress={() => setCategoriesModalOpen(false)}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalAddRow}>
              <TextInput
                style={[
                  styles.modalAddInput,
                  { color: colors.text, backgroundColor: colors.inputBackground, borderColor: colors.inputBorder },
                ]}
                placeholder="New category name..."
                placeholderTextColor={colors.textMuted}
                value={newCategoryName}
                onChangeText={setNewCategoryName}
                onSubmitEditing={() => void handleCreateCategory()}
                returnKeyType="done"
              />
              <TouchableOpacity
                style={[styles.modalAddBtn, { backgroundColor: colors.primary }]}
                onPress={() => void handleCreateCategory()}
                disabled={ledgerSaving}
              >
                <Text style={styles.modalAddBtnText}>{ledgerSaving ? '...' : 'Add'}</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
              {categories.length === 0 ? (
                <Text style={[styles.modalEmptyText, { color: colors.textMuted }]}>
                  No categories found yet.
                </Text>
              ) : (
                categories.map((cat) => (
                  <View key={cat.id} style={[styles.modalItemRow, { borderBottomColor: colors.borderLight }]}>
                    <Text style={[styles.modalItemName, { color: colors.text }]} numberOfLines={1}>
                      {cat.name}
                    </Text>
                    <TouchableOpacity onPress={() => handleDeleteCategory(cat)}>
                      <Ionicons name="trash-outline" size={16} color={colors.danger} />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Vendors Directory Modal */}
      <Modal
        visible={vendorsModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setVendorsModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Vendors Directory</Text>
              <TouchableOpacity onPress={() => setVendorsModalOpen(false)}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalAddRow}>
              <TextInput
                style={[
                  styles.modalAddInput,
                  { color: colors.text, backgroundColor: colors.inputBackground, borderColor: colors.inputBorder },
                ]}
                placeholder="New merchant or payee..."
                placeholderTextColor={colors.textMuted}
                value={newVendorName}
                onChangeText={setNewVendorName}
                onSubmitEditing={() => void handleCreateVendor()}
                returnKeyType="done"
              />
              <TouchableOpacity
                style={[styles.modalAddBtn, { backgroundColor: colors.primary }]}
                onPress={() => void handleCreateVendor()}
                disabled={ledgerSaving}
              >
                <Text style={styles.modalAddBtnText}>{ledgerSaving ? '...' : 'Add'}</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
              {vendors.length === 0 ? (
                <Text style={[styles.modalEmptyText, { color: colors.textMuted }]}>
                  No vendors added yet.
                </Text>
              ) : (
                vendors.map((v) => (
                  <View key={v.id} style={[styles.modalItemRow, { borderBottomColor: colors.borderLight }]}>
                    <Text style={[styles.modalItemName, { color: colors.text }]} numberOfLines={1}>
                      {v.name}
                    </Text>
                    <TouchableOpacity onPress={() => handleDeleteVendor(v)}>
                      <Ionicons name="trash-outline" size={16} color={colors.danger} />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 14, gap: 14 },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  sectionSubtitle: {
    fontSize: 12,
    marginBottom: 10,
  },
  profileBox: {
    gap: 12,
  },
  profileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  profileDetails: {
    flex: 1,
  },
  profileEmail: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 3,
  },
  badgeRow: {
    flexDirection: 'row',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  verifiedBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 4,
  },
  logoutBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  authBox: {
    gap: 10,
  },
  authModeTrack: {
    flexDirection: 'row',
    borderRadius: 8,
    borderWidth: 1,
    padding: 2,
    gap: 4,
  },
  authModeBtn: {
    flex: 1,
    paddingVertical: 6,
    alignItems: 'center',
    borderRadius: 6,
  },
  authModeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  authInputs: {
    gap: 8,
    marginTop: 4,
  },
  authInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  authSubmitBtn: {
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 2,
  },
  authSubmitText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  themeSegmentTrack: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  themeSegmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 8,
    gap: 5,
  },
  themeSegmentText: {
    fontSize: 11,
    fontWeight: '700',
  },
  diagInfo: {
    gap: 8,
  },
  diagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  diagLabel: {
    fontSize: 12,
  },
  diagValue: {
    fontSize: 12,
    fontWeight: '700',
    maxWidth: '55%',
    textAlign: 'right',
  },
  diagActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  pingBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 8,
  },
  pingBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  purgeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  purgeBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  diagStatusSuccess: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: 6,
    marginTop: 4,
  },
  diagStatusSuccessText: {
    fontSize: 12,
    fontWeight: '600',
  },
  diagStatusFailed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: 6,
    marginTop: 4,
  },
  diagStatusFailedText: {
    fontSize: 11,
    fontWeight: '500',
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
  },
  passwordInput: {
    flex: 1,
    paddingVertical: 9,
    fontSize: 13,
  },
  eyeBtn: {
    paddingLeft: 8,
    paddingVertical: 6,
  },
  controlList: {
    gap: 8,
    marginTop: 2,
  },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  controlLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  controlTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  controlSub: {
    fontSize: 11,
    marginTop: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(31, 21, 18, 0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    maxHeight: '75%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  modalAddRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  modalAddInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
  },
  modalAddBtn: {
    borderRadius: 8,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalAddBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  modalList: {
    maxHeight: 280,
  },
  modalEmptyText: {
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 18,
  },
  modalItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  modalItemName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    marginRight: 10,
  },
});
