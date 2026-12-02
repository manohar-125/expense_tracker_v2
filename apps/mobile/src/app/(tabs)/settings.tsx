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
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Category } from '@expense-tracker/shared';
import {
  AmountText,
  LedgerCard,
  LedgerRow,
  SectionHeader,
  theme,
  useTheme,
} from '../../theme';
import { useAuth } from '../../context/AuthContext';
import {
  getApiBaseUrl,
  clearApiCache,
  fetchFromApi,
  markApiCacheStale,
  notifyDataSynced,
  subscribeDataSync,
} from '../../services/api';
import {
  flushSyncQueue,
  subscribeSyncState,
  triggerServerWakeAndSync,
} from '../../services/syncQueue';
import { categoryService } from '../../services/categoryService';
import { budgetService } from '../../services/budgetService';
import { expenseService } from '../../features/expenses/expenseService';
import { BudgetPlannerSheet } from '../../components/BudgetPlannerSheet';
import { toLocalMonthKey } from '../../components/CalendarDatePickerModal';

const KeyboardAvoidingView = RNKeyboardAvoidingView as any;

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
  const [defaultBudget, setDefaultBudget] = useState<number | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newVendorName, setNewVendorName] = useState('');
  const [ledgerSaving, setLedgerSaving] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Diagnostics State (collapsible)
  const [showDiagnostics, setShowDiagnostics] = useState(false);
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
      setDefaultBudget(null);
      return;
    }
    try {
      const [cats, vens, budgetSummary] = await Promise.all([
        categoryService.getAll(),
        fetchFromApi<VendorRow[]>('/vendors'),
        budgetService.getBudget(toLocalMonthKey()).catch(() => null),
      ]);
      setCategories(cats);
      setVendors(vens);
      if (budgetSummary) {
        setDefaultBudget(budgetSummary.totalBudget ?? 50000);
      }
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
        Alert.alert('Welcome Back', `Signed in as ${trimmedEmail}`);
      } else {
        await register(trimmedEmail, password);
        try {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch {}
        Alert.alert('Account Created', `Registered and signed in as ${trimmedEmail}`);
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
    Alert.alert('Sign Out', 'Are you sure you want to sign out of this device?', [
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
    Alert.alert('Remove Category', `Remove "${cat.name}"?`, [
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
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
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
        'Home screen widgets work in your EAS APK or development build.',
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
          ? `Pushed ${result.synced} queued update(s).`
          : 'All entries are up to date.',
      );
    } else {
      Alert.alert('Sync Deferred', `${result.remaining} update(s) still queued.`);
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
        {/* 1. Sign Up / Login / Profile Card */}
        <LedgerCard style={styles.card}>
          <SectionHeader
            eyebrow="LEDGER VAULT"
            title={isAuthenticated ? 'Account Profile' : 'Sign In or Create Account'}
          />

          {isAuthenticated && user ? (
            <View style={styles.profileBox}>
              <View style={styles.profileTop}>
                <View style={[styles.avatarBox, { backgroundColor: colors.primary }]}>
                  <Text style={[styles.avatarText, { color: colors.onPrimary }]}>
                    {user.email ? user.email.slice(0, 2).toUpperCase() : 'ME'}
                  </Text>
                </View>
                <View style={styles.profileDetails}>
                  <Text
                    style={[styles.profileEmail, { color: colors.text }]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {user.email}
                  </Text>
                  <View style={[styles.verifiedBadge, { backgroundColor: colors.savingsLight }]}>
                    <Ionicons name="shield-checkmark" size={12} color={colors.savingsPrimary} />
                    <Text style={[styles.verifiedBadgeText, { color: colors.savingsPrimary }]}>
                      Private Ledger Active
                    </Text>
                  </View>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.logoutBtn, { borderColor: colors.border }]}
                onPress={handleLogout}
                activeOpacity={0.78}
              >
                <Ionicons name="log-out-outline" size={16} color={colors.outflow} />
                <Text style={[styles.logoutBtnText, { color: colors.outflow }]}>Sign Out</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.authBox}>
              <View
                style={[
                  styles.authModeTrack,
                  { backgroundColor: colors.cardElevated, borderColor: colors.borderLight },
                ]}
              >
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
                      { color: authMode === 'login' ? colors.primaryInk : colors.textSecondary },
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
                      {
                        color: authMode === 'register' ? colors.primaryInk : colors.textSecondary,
                      },
                    ]}
                  >
                    Sign Up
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
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <Text style={[styles.authSubmitText, { color: colors.onPrimary }]}>
                      {authMode === 'login' ? 'Sign In' : 'Create Account'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </LedgerCard>

        {/* 2. Theme Switcher */}
        <LedgerCard style={styles.card}>
          <SectionHeader eyebrow="APPEARANCE" title="Ledger Theme" />

          <View
            style={[
              styles.themeSegmentTrack,
              { backgroundColor: colors.cardElevated, borderColor: colors.borderLight },
            ]}
          >
            {(
              [
                { key: 'light', label: 'Light', icon: 'sunny-outline' },
                { key: 'dark', label: 'Dark', icon: 'moon-outline' },
                { key: 'system', label: 'System', icon: 'phone-portrait-outline' },
              ] as const
            ).map((opt) => {
              const isSel = themeMode === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.themeSegmentBtn, isSel && { backgroundColor: colors.card }]}
                  onPress={() => {
                    try {
                      Haptics.selectionAsync();
                    } catch {}
                    setThemeMode(opt.key);
                  }}
                >
                  <Ionicons
                    name={opt.icon}
                    size={14}
                    color={
                      isSel
                        ? opt.key === 'light'
                          ? colors.brass
                          : colors.primaryInk
                        : colors.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.themeSegmentText,
                      { color: isSel ? colors.text : colors.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </LedgerCard>

        {/* 3. Ledger Setup & 1-Tap CSV Export (Authenticated) */}
        {isAuthenticated ? (
          <LedgerCard style={styles.card}>
            <SectionHeader eyebrow="LEDGER SETUP" title="Budget, Directory & Export" />

            <View style={styles.ledgerRowsWrap}>
              <LedgerRow
                title="Default Monthly Budget"
                subtitle="Target cap & category allocations"
                left={
                  <View style={[styles.rowIconBox, { backgroundColor: colors.primaryLight }]}>
                    <Ionicons name="wallet-outline" size={17} color={colors.primaryInk} />
                  </View>
                }
                right={
                  defaultBudget !== null ? (
                    defaultBudget === 0 ? (
                      <Text style={[styles.noCapText, { color: colors.textMuted }]}>No Cap</Text>
                    ) : (
                      <AmountText amount={defaultBudget} size="sm" tone="primary" />
                    )
                  ) : (
                    <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                  )
                }
                showDivider
                onPress={() => setBudgetModalOpen(true)}
              />

              <LedgerRow
                title="Categories"
                subtitle={`${categories.length} active spending heads`}
                left={
                  <View style={[styles.rowIconBox, { backgroundColor: colors.cardElevated }]}>
                    <Ionicons name="pricetags-outline" size={17} color={colors.text} />
                  </View>
                }
                right={<Ionicons name="chevron-forward" size={16} color={colors.textMuted} />}
                showDivider
                onPress={() => setCategoriesModalOpen(true)}
              />

              <LedgerRow
                title="Vendors"
                subtitle={`${vendors.length} saved merchants & payees`}
                left={
                  <View style={[styles.rowIconBox, { backgroundColor: colors.cardElevated }]}>
                    <Ionicons name="storefront-outline" size={17} color={colors.text} />
                  </View>
                }
                right={<Ionicons name="chevron-forward" size={16} color={colors.textMuted} />}
                showDivider
                onPress={() => setVendorsModalOpen(true)}
              />

              <LedgerRow
                title={exportingCsv ? 'Preparing CSV...' : 'Export Monthly CSV'}
                subtitle={`1-tap export for ${toLocalMonthKey()}`}
                left={
                  <View style={[styles.rowIconBox, { backgroundColor: colors.brassLight }]}>
                    {exportingCsv ? (
                      <ActivityIndicator size="small" color={colors.brass} />
                    ) : (
                      <Ionicons name="download-outline" size={17} color={colors.brass} />
                    )}
                  </View>
                }
                right={<Ionicons name="share-outline" size={16} color={colors.brass} />}
                onPress={exportingCsv ? undefined : handleExportCsv}
                style={{ paddingBottom: 2 }}
              />
            </View>
          </LedgerCard>
        ) : null}

        {/* 4. Sync & Server Diagnostics (Collapsible) */}
        <LedgerCard style={styles.card}>
          <TouchableOpacity
            style={styles.diagToggleRow}
            onPress={() => setShowDiagnostics((prev) => !prev)}
            activeOpacity={0.75}
          >
            <View style={styles.diagToggleLeft}>
              <Ionicons name="cloud-done-outline" size={18} color={colors.primaryInk} />
              <View style={styles.diagToggleText}>
                <Text style={[styles.diagTitle, { color: colors.text }]} numberOfLines={1}>
                  Sync & Server Diagnostics
                </Text>
                <Text style={[styles.diagSub, { color: colors.textSecondary }]} numberOfLines={1}>
                  {syncState.pendingCount} pending · Auto-sync active
                </Text>
              </View>
            </View>
            <Ionicons
              name={showDiagnostics ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={colors.textMuted}
            />
          </TouchableOpacity>

          {showDiagnostics ? (
            <View style={[styles.diagBody, { borderTopColor: colors.divider }]}>
              <View style={styles.diagRow}>
                <Text style={[styles.diagLabel, { color: colors.textSecondary }]}>Endpoint</Text>
                <Text
                  style={[styles.diagValue, { color: colors.text }]}
                  numberOfLines={1}
                  ellipsizeMode="middle"
                >
                  {baseUrl}
                </Text>
              </View>
              <View style={styles.diagRow}>
                <Text style={[styles.diagLabel, { color: colors.textSecondary }]}>Queued</Text>
                <Text style={[styles.diagValue, { color: colors.text }]}>
                  {syncState.pendingCount} update(s)
                </Text>
              </View>

              <View style={styles.diagActionRow}>
                <TouchableOpacity
                  style={[
                    styles.pingBtn,
                    { backgroundColor: colors.primary },
                    testingPing && { opacity: 0.6 },
                  ]}
                  onPress={handlePing}
                  disabled={testingPing}
                >
                  {testingPing ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <Ionicons name="pulse-outline" size={15} color={colors.onPrimary} />
                  )}
                  <Text style={[styles.pingBtnText, { color: colors.onPrimary }]}>
                    {testingPing ? 'Pinging...' : 'Test Server'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.purgeBtn, { borderColor: colors.border }]}
                  onPress={handleManualSync}
                  disabled={syncState.syncing}
                >
                  <Text style={[styles.purgeBtnText, { color: colors.primaryInk }]}>
                    {syncState.syncing ? 'Syncing...' : 'Sync Now'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.purgeBtn, { borderColor: colors.border }]}
                  onPress={handleClearCache}
                >
                  <Text style={[styles.purgeBtnText, { color: colors.textSecondary }]}>
                    {cacheCleared ? 'Purged' : 'Clear Cache'}
                  </Text>
                </TouchableOpacity>
              </View>

              {pingResult.status === 'success' ? (
                <View style={[styles.diagStatusBox, { backgroundColor: colors.savingsLight }]}>
                  <Ionicons name="checkmark-circle" size={15} color={colors.savingsPrimary} />
                  <Text style={[styles.diagStatusText, { color: colors.savingsPrimary }]}>
                    {pingResult.message}
                  </Text>
                </View>
              ) : null}

              {pingResult.status === 'failed' ? (
                <View style={[styles.diagStatusBox, { backgroundColor: colors.outflowLight }]}>
                  <Ionicons name="alert-circle" size={15} color={colors.outflow} />
                  <Text style={[styles.diagStatusText, { color: colors.outflow }]}>
                    {pingResult.message}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </LedgerCard>

        {Platform.OS === 'android' ? (
          <LedgerCard style={styles.card}>
            <SectionHeader eyebrow="LAUNCHER" title="Quick Add Widget" />
            <TouchableOpacity
              style={[styles.authSubmitBtn, { backgroundColor: colors.primary }]}
              onPress={handlePinWidget}
              activeOpacity={0.85}
            >
              <Text style={[styles.authSubmitText, { color: colors.onPrimary }]}>
                Pin 1×1 Quick Add Widget
              </Text>
            </TouchableOpacity>
          </LedgerCard>
        ) : null}

        <View style={{ height: 24 }} />
      </ScrollView>

      <BudgetPlannerSheet
        visible={budgetModalOpen}
        month={toLocalMonthKey()}
        categories={categories}
        onClose={() => setBudgetModalOpen(false)}
        onBudgetUpdated={() => {
          markApiCacheStale();
          notifyDataSynced();
          void loadLedgerDirectory();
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
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.cardBorder },
            ]}
          >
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
                  {
                    color: colors.text,
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.inputBorder,
                  },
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
                <Text style={[styles.modalAddBtnText, { color: colors.onPrimary }]}>
                  {ledgerSaving ? '...' : 'Add'}
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
              {categories.length === 0 ? (
                <Text style={[styles.modalEmptyText, { color: colors.textMuted }]}>
                  No categories found yet.
                </Text>
              ) : (
                categories.map((cat) => (
                  <View
                    key={cat.id}
                    style={[styles.modalItemRow, { borderBottomColor: colors.divider }]}
                  >
                    <Text
                      style={[styles.modalItemName, { color: colors.text }]}
                      numberOfLines={1}
                      ellipsizeMode="tail"
                    >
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
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.cardBorder },
            ]}
          >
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
                  {
                    color: colors.text,
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.inputBorder,
                  },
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
                <Text style={[styles.modalAddBtnText, { color: colors.onPrimary }]}>
                  {ledgerSaving ? '...' : 'Add'}
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
              {vendors.length === 0 ? (
                <Text style={[styles.modalEmptyText, { color: colors.textMuted }]}>
                  No vendors added yet.
                </Text>
              ) : (
                vendors.map((v) => (
                  <View
                    key={v.id}
                    style={[styles.modalItemRow, { borderBottomColor: colors.divider }]}
                  >
                    <Text
                      style={[styles.modalItemName, { color: colors.text }]}
                      numberOfLines={1}
                      ellipsizeMode="tail"
                    >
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
  content: {
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  card: {
    gap: 12,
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
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '800',
  },
  profileDetails: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  profileEmail: {
    fontSize: 14,
    fontWeight: '700',
  },
  verifiedBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  verifiedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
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
    padding: 3,
    gap: 4,
  },
  authModeBtn: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    borderRadius: 6,
  },
  authModeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  authInputs: {
    gap: 8,
  },
  authInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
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
    paddingVertical: 10,
    fontSize: 13,
  },
  eyeBtn: {
    paddingLeft: 8,
    paddingVertical: 6,
  },
  authSubmitBtn: {
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 2,
  },
  authSubmitText: {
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
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 7,
    gap: 5,
  },
  themeSegmentText: {
    fontSize: 12,
    fontWeight: '700',
  },
  ledgerRowsWrap: {
    marginTop: -4,
  },
  rowIconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noCapText: {
    fontSize: 12,
    fontWeight: '600',
  },
  diagToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  diagToggleLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  diagToggleText: {
    flex: 1,
    minWidth: 0,
  },
  diagTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  diagSub: {
    fontSize: 11,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  diagBody: {
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 8,
  },
  diagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  diagLabel: {
    fontSize: 12,
    flexShrink: 0,
  },
  diagValue: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    flex: 1,
    textAlign: 'right',
  },
  diagActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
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
    fontSize: 12,
    fontWeight: '700',
  },
  purgeBtn: {
    paddingHorizontal: 11,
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
  diagStatusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: 8,
    marginTop: 2,
  },
  diagStatusText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
    fontVariant: ['tabular-nums'],
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 20, 23, 0.6)',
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
    gap: 10,
  },
  modalItemName: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: '600',
  },
});
