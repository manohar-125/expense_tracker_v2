import { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView as RNKeyboardAvoidingView,
  Keyboard,
  Platform,
} from 'react-native';

const KeyboardAvoidingView = RNKeyboardAvoidingView as any;
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Category, AssetType } from '@expense-tracker/shared';
import { ExpenseForm } from '../../features/expenses/ExpenseForm';
import { expenseService } from '../../features/expenses/expenseService';
import { savingsService } from '../../services/savingsService';
import { categoryService } from '../../services/categoryService';
import { investmentService } from '../../services/investmentService';
import { HierarchicalCategoryPicker } from '../../components/HierarchicalCategoryPicker';
import { CelebrationToast } from '../../components/CelebrationToast';
import { SignInPromptCard } from '../../components/SignInPromptCard';
import { ServerSyncBanner } from '../../components/ServerSyncBanner';
import { parseAmountInput, subscribeDataSync } from '../../services/api';
import {
  CalendarDatePickerModal,
  formatReadableDate,
  toIsoDateString,
} from '../../components/CalendarDatePickerModal';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';

const TEMPTATION_PRESETS = [
  { label: 'Cooked at Home', icon: 'restaurant-outline' },
  { label: 'Skipped Impulse', icon: 'cart-outline' },
  { label: 'Public Transit', icon: 'bus-outline' },
  { label: 'Cancelled Sub', icon: 'close-circle-outline' },
  { label: 'Got Deal/Offer', icon: 'pricetag-outline' },
  { label: 'Waited 48 Hours', icon: 'time-outline' },
];

const PLATFORM_PRESETS = ['Zerodha', 'Groww', 'HDFC Bank', 'SBI', 'MMTC-PAMP', 'RBI / SGB', 'Wint Wealth'];

export default function AddScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const [mode, setMode] = useState<'expense' | 'saved' | 'investment'>('expense');

  // Categories for Savings
  const [categories, setCategories] = useState<Category[]>([]);
  const [savedCategoryId, setSavedCategoryId] = useState('');
  const [savedSubCategoryId, setSavedSubCategoryId] = useState<string | null>(null);

  const savedScrollRef = useRef<any>(null);
  const investScrollRef = useRef<any>(null);
  const [calendarTarget, setCalendarTarget] = useState<'saved' | 'invested' | 'maturity' | null>(null);

  // Saved Form Fields
  const [savedAmount, setSavedAmount] = useState('');
  const [savedTitle, setSavedTitle] = useState('');
  const [temptationSource, setTemptationSource] = useState('Cooked at Home');
  const [savedDate, setSavedDate] = useState(toIsoDateString(new Date()));
  const [savedNotes, setSavedNotes] = useState('');
  const [savingLoading, setSavingLoading] = useState(false);

  // Investment Form Fields
  const [assetType, setAssetType] = useState<AssetType>('STOCK');
  const [platformName, setPlatformName] = useState('Zerodha');
  const [planName, setPlanName] = useState('');
  const [investedAmount, setInvestedAmount] = useState('');
  const [currentValuation, setCurrentValuation] = useState('');
  const [interestOrRate, setInterestOrRate] = useState('');
  const [unitLabel, setUnitLabel] = useState('');
  const [investedDate, setInvestedDate] = useState(toIsoDateString(new Date()));
  const [maturityDate, setMaturityDate] = useState('');
  const [investmentNotes, setInvestmentNotes] = useState('');
  const [investmentLoading, setInvestmentLoading] = useState(false);

  // Celebration Toast State
  const [celebrationVisible, setCelebrationVisible] = useState(false);
  const [celebrationAmount, setCelebrationAmount] = useState(0);
  const [celebrationTitle, setCelebrationTitle] = useState('');
  const [monthlySavedTotal, setMonthlySavedTotal] = useState(0);

  const loadCategories = useCallback(() => {
    if (!isAuthenticated || !user?.id) {
      setCategories([]);
      setSavedCategoryId('');
      setSavedSubCategoryId(null);
      return;
    }
    categoryService
      .getAll()
      .then((cats) => {
        setCategories(cats);
        if (cats.length > 0) {
          setSavedCategoryId((prev) => {
            const matched = prev ? cats.find((c) => c.id === prev) : undefined;
            const target = matched || cats[0];
            const subs = target.subCategories || [];
            const gen = subs.find((s) => s.name.toLowerCase() === 'general');
            const fallbackSubId = gen?.id || subs[0]?.id || null;
            setSavedSubCategoryId((prevSub) =>
              prevSub && subs.some((s) => s.id === prevSub) ? prevSub : fallbackSubId,
            );
            return target.id;
          });
        }
      })
      .catch(() => {});
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useFocusEffect(
    useCallback(() => {
      loadCategories();
    }, [loadCategories]),
  );

  useEffect(() => {
    return subscribeDataSync(() => {
      loadCategories();
    });
  }, [loadCategories]);

  const promptSignIn = () => {
    Alert.alert(
      'Sign In Required',
      'Sign in from the Settings tab to save personal expenses, wins, or investments.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Go to Settings', onPress: () => router.push('/(tabs)/settings') },
      ],
    );
  };

  const handleModeSwitch = (newMode: 'expense' | 'saved' | 'investment') => {
    try {
      Haptics.selectionAsync();
    } catch {}
    setMode(newMode);
  };

  const handleCreateExpense = async (values: any) => {
    if (!isAuthenticated) {
      promptSignIn();
      return;
    }
    await expenseService.create(values);
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}
    Alert.alert('Success', 'Expense logged successfully!');
    router.replace('/(tabs)/expenses');
  };

  const handleSaveMindfulWin = async () => {
    if (!isAuthenticated) {
      promptSignIn();
      return;
    }
    const amt = parseAmountInput(savedAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid amount you resisted spending.');
      return;
    }
    if (amt > 100_000_000) {
      Alert.alert('Amount Too Large', 'Please verify the saved amount is under ₹10,00,00,000.');
      return;
    }
    if (!savedCategoryId) {
      Alert.alert('Required', 'Please select the category where you avoided this spend.');
      return;
    }

    setSavingLoading(true);
    try {
      const title = savedTitle.trim() || `${temptationSource} Win`;
      await savingsService.create({
        amount: Math.round((amt + Number.EPSILON) * 100) / 100,
        title,
        temptationSource,
        categoryId: savedCategoryId,
        subCategoryId: savedSubCategoryId || undefined,
        savedAt: savedDate || undefined,
        notes: savedNotes.trim() || undefined,
      });

      const stats = await savingsService.getStats();
      setMonthlySavedTotal(stats.totalSaved);
      setCelebrationAmount(amt);
      setCelebrationTitle(title);
      setCelebrationVisible(true);

      setSavedAmount('');
      setSavedTitle('');
      setSavedNotes('');
      setSavedDate(toIsoDateString(new Date()));
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to record mindful win.');
    } finally {
      setSavingLoading(false);
    }
  };

  const handleSaveInvestment = async () => {
    if (!isAuthenticated) {
      promptSignIn();
      return;
    }
    const amt = parseAmountInput(investedAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid positive principal investment amount.');
      return;
    }
    if (amt > 1_000_000_000) {
      Alert.alert('Amount Too Large', 'Please verify the principal investment amount.');
      return;
    }
    if (!planName.trim()) {
      Alert.alert('Required', 'Please enter the plan / asset name (e.g. Nifty 50, SGB 2026).');
      return;
    }

    let curVal = amt;
    if (currentValuation.trim()) {
      const parsedCur = parseAmountInput(currentValuation);
      if (!Number.isFinite(parsedCur) || parsedCur < 0) {
        Alert.alert('Invalid Valuation', 'Current value must be a valid non-negative number.');
        return;
      }
      curVal = parsedCur;
    }

    let parsedRate: number | undefined;
    if (interestOrRate.trim()) {
      const rate = parseAmountInput(interestOrRate);
      if (!Number.isFinite(rate) || rate < 0 || rate > 1000) {
        Alert.alert('Invalid Rate', 'Interest or XIRR rate must be between 0 and 1000.');
        return;
      }
      parsedRate = rate;
    }

    if (maturityDate.trim() && investedDate && maturityDate.trim() < investedDate) {
      Alert.alert('Invalid Dates', 'Maturity date cannot be earlier than the investment date.');
      return;
    }

    setInvestmentLoading(true);
    try {
      await investmentService.create({
        assetType,
        platformName: platformName.trim() || 'Direct',
        planName: planName.trim(),
        investedAmount: Math.round((amt + Number.EPSILON) * 100) / 100,
        currentValue: Math.round((curVal + Number.EPSILON) * 100) / 100,
        interestOrRate: parsedRate,
        unitLabel: unitLabel.trim() || undefined,
        investedDate,
        maturityDate: maturityDate.trim() || undefined,
        notes: investmentNotes.trim() || undefined,
      });

      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}

      Alert.alert('Asset Recorded', 'Your investment has been added to your portfolio!', [
        {
          text: 'View Portfolio',
          onPress: () => router.replace('/(tabs)/portfolio'),
        },
      ]);

      // Reset
      setPlanName('');
      setInvestedAmount('');
      setCurrentValuation('');
      setInterestOrRate('');
      setUnitLabel('');
      setMaturityDate('');
      setInvestmentNotes('');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to save investment.');
    } finally {
      setInvestmentLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      {/* Classical 3-Way Mode Switcher */}
      <View style={{ paddingHorizontal: 14, paddingTop: 6 }}>
        <ServerSyncBanner />
      </View>
      {!authLoading && !isAuthenticated ? (
        <View style={{ paddingHorizontal: 14, paddingTop: 10 }}>
          <SignInPromptCard
            title="Sign in to save entries"
            subtitle="Sign in from Settings before logging expenses, mindful savings, or investments."
          />
        </View>
      ) : (
        <>
          <View style={[styles.segmentContainer, { backgroundColor: colors.background }]}>
        <View style={[styles.segmentTrack, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <TouchableOpacity
            style={[
              styles.segmentBtn,
              mode === 'expense' && { backgroundColor: colors.outflow },
            ]}
            onPress={() => handleModeSwitch('expense')}
            activeOpacity={0.8}
          >
            <Ionicons
              name="card"
              size={14}
              color={mode === 'expense' ? '#ffffff' : colors.textSecondary}
            />
            <Text
              style={[
                styles.segmentText,
                { color: mode === 'expense' ? '#ffffff' : colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              Expense
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.segmentBtn,
              mode === 'saved' && { backgroundColor: colors.savingsPrimary },
            ]}
            onPress={() => handleModeSwitch('saved')}
            activeOpacity={0.8}
          >
            <Ionicons
              name="sparkles"
              size={14}
              color={mode === 'saved' ? '#ffffff' : colors.savingsGold}
            />
            <Text
              style={[
                styles.segmentText,
                { color: mode === 'saved' ? '#ffffff' : colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              Saved ✨
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.segmentBtn,
              mode === 'investment' && { backgroundColor: colors.primary },
            ]}
            onPress={() => handleModeSwitch('investment')}
            activeOpacity={0.8}
          >
            <Ionicons
              name="trending-up"
              size={14}
              color={mode === 'investment' ? '#ffffff' : colors.primary}
            />
            <Text
              style={[
                styles.segmentText,
                { color: mode === 'investment' ? '#ffffff' : colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              Invest
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Mode Views */}
      {mode === 'expense' ? (
        <ExpenseForm onSubmit={handleCreateExpense} submitLabel="Save Expense" />
      ) : mode === 'saved' ? (
        <View style={styles.savedWrapper}>
          <ScrollView
            ref={savedScrollRef}
            style={styles.savedScroll}
            contentContainerStyle={styles.savedContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets
            showsVerticalScrollIndicator={false}
          >
            <View style={[styles.savedAmountCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
              <Text style={[styles.savedAmountLabel, { color: colors.textMuted }]}>MONEY RESISTED</Text>
              <View style={styles.savedAmountInputRow}>
                <Text style={[styles.savedCurrencySymbol, { color: colors.savingsPrimary }]}>₹</Text>
                <TextInput
                  style={[
                    styles.savedAmountInput,
                    { color: colors.text },
                    savedAmount.length > 8 && { fontSize: 26 },
                    savedAmount.length > 6 && savedAmount.length <= 8 && { fontSize: 32 },
                  ]}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  value={savedAmount}
                  onChangeText={setSavedAmount}
                />
              </View>

              {/* Quick Preset Buttons */}
              <View style={styles.presetRow}>
                {[100, 250, 500, 1000, 2000].map((val) => (
                  <TouchableOpacity
                    key={val}
                    style={[styles.presetChip, { backgroundColor: colors.cardElevated, borderColor: colors.borderLight }]}
                    onPress={() => {
                      try {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      } catch {}
                      const parsed = parseAmountInput(savedAmount);
                      const cur = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
                      setSavedAmount(String(cur + val));
                    }}
                  >
                    <Text style={[styles.presetChipText, { color: colors.textSecondary }]}>+₹{val}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Mindful Details Card */}
            <View style={[styles.savedCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>AVOIDED TEMPTATION</Text>
              <View style={styles.temptationGrid}>
                {TEMPTATION_PRESETS.map((p) => {
                  const isSel = temptationSource === p.label;
                  return (
                    <TouchableOpacity
                      key={p.label}
                      style={[
                        styles.temptationChip,
                        {
                          backgroundColor: isSel ? colors.savingsPrimary : colors.cardElevated,
                          borderColor: isSel ? colors.savingsPrimary : colors.border,
                        },
                      ]}
                      onPress={() => {
                        try {
                          Haptics.selectionAsync();
                        } catch {}
                        setTemptationSource(p.label);
                      }}
                    >
                      <Ionicons
                        name={p.icon as any}
                        size={15}
                        color={isSel ? '#ffffff' : colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.temptationChipText,
                          { color: isSel ? '#ffffff' : colors.textSecondary },
                        ]}
                      >
                        {p.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: 14 }]}>
                CATEGORY SAVED IN
              </Text>
              <HierarchicalCategoryPicker
                categories={categories}
                selectedCategoryId={savedCategoryId}
                selectedSubCategoryId={savedSubCategoryId}
                onSelect={(catId, subId) => {
                  setSavedCategoryId(catId);
                  setSavedSubCategoryId(subId);
                }}
              />

              <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: 14 }]}>
                ITEM / REFLECTION
              </Text>
              <TextInput
                style={[
                  styles.savedInput,
                  { color: colors.text, backgroundColor: colors.inputBackground, borderColor: colors.inputBorder },
                ]}
                placeholder="e.g. Skipped takeout, brewed coffee at desk"
                placeholderTextColor={colors.textMuted}
                value={savedTitle}
                onChangeText={setSavedTitle}
                onFocus={() => setTimeout(() => savedScrollRef.current?.scrollToEnd({ animated: true }), 180)}
              />

              <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: 14 }]}>
                DATE SAVED
              </Text>
              <TouchableOpacity
                style={[
                  styles.datePickerTrigger,
                  { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder },
                ]}
                onPress={() => {
                  Keyboard.dismiss();
                  setCalendarTarget('saved');
                }}
                activeOpacity={0.75}
              >
                <Ionicons name="calendar-outline" size={16} color={colors.accent} />
                <Text style={[styles.datePickerTriggerText, { color: colors.text }]}>
                  {formatReadableDate(savedDate)}
                </Text>
                <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </ScrollView>

          <View style={[styles.stickySavingsBar, { backgroundColor: colors.background, borderTopColor: colors.cardBorder }]}>
            <TouchableOpacity
              style={[styles.claimWinBtn, { backgroundColor: colors.savingsPrimary }]}
              onPress={handleSaveMindfulWin}
              disabled={savingLoading}
              activeOpacity={0.85}
            >
              {savingLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Ionicons name="sparkles" size={18} color="#fff" />
                  <Text style={styles.claimWinBtnText}>
                    Claim ₹{Math.round(Number.isFinite(parseAmountInput(savedAmount)) && parseAmountInput(savedAmount) > 0 ? parseAmountInput(savedAmount) : 0).toLocaleString('en-IN')} Saved Win
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        /* Investment Entry Form */
        <View style={styles.savedWrapper}>
          <ScrollView
            ref={investScrollRef}
            style={styles.savedScroll}
            contentContainerStyle={styles.savedContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets
            showsVerticalScrollIndicator={false}
          >
            {/* Principal Investment Hero Card */}
            <View style={[styles.savedAmountCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
              <Text style={[styles.savedAmountLabel, { color: colors.textMuted }]}>CAPITAL INVESTED</Text>
              <View style={styles.savedAmountInputRow}>
                <Text style={[styles.savedCurrencySymbol, { color: colors.primary }]}>₹</Text>
                <TextInput
                  style={[
                    styles.savedAmountInput,
                    { color: colors.text },
                    investedAmount.length > 8 && { fontSize: 26 },
                    investedAmount.length > 6 && investedAmount.length <= 8 && { fontSize: 32 },
                  ]}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  value={investedAmount}
                  onChangeText={setInvestedAmount}
                />
              </View>

              {/* Quick Presets */}
              <View style={styles.presetRow}>
                {[5000, 10000, 25000, 50000, 100000].map((val) => (
                  <TouchableOpacity
                    key={val}
                    style={[styles.presetChip, { backgroundColor: colors.cardElevated, borderColor: colors.borderLight }]}
                    onPress={() => {
                      try {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      } catch {}
                      const parsed = parseAmountInput(investedAmount);
                      const cur = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
                      setInvestedAmount(String(cur + val));
                    }}
                  >
                    <Text style={[styles.presetChipText, { color: colors.textSecondary }]}>
                      +₹{val >= 100000 ? `${val / 100000}L` : `${val / 1000}k`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Asset Specifics Card */}
            <View style={[styles.savedCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>ASSET CLASS</Text>
              <View style={styles.temptationGrid}>
                {(['GOLD', 'STOCK', 'BOND', 'FD'] as const).map((type) => {
                  const isSel = assetType === type;
                  const labels: Record<string, { label: string; icon: any }> = {
                    GOLD: { label: 'Physical/Digi Gold', icon: 'cube' },
                    STOCK: { label: 'Stocks / Equity MF', icon: 'trending-up' },
                    BOND: { label: 'Bonds / SGB', icon: 'shield-checkmark' },
                    FD: { label: 'Fixed Deposit', icon: 'lock-closed' },
                  };
                  return (
                    <TouchableOpacity
                      key={type}
                      style={[
                        styles.temptationChip,
                        {
                          backgroundColor: isSel ? colors.primary : colors.cardElevated,
                          borderColor: isSel ? colors.primary : colors.border,
                        },
                      ]}
                      onPress={() => {
                        try {
                          Haptics.selectionAsync();
                        } catch {}
                        setAssetType(type);
                      }}
                    >
                      <Ionicons
                        name={labels[type].icon}
                        size={15}
                        color={isSel ? '#ffffff' : colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.temptationChipText,
                          { color: isSel ? '#ffffff' : colors.textSecondary },
                        ]}
                      >
                        {labels[type].label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: 14 }]}>
                PLATFORM / BROKER
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {PLATFORM_PRESETS.map((plat) => {
                    const isSel = platformName === plat;
                    return (
                      <TouchableOpacity
                        key={plat}
                        style={[
                          styles.presetChip,
                          {
                            backgroundColor: isSel ? colors.primaryLight : colors.cardElevated,
                            borderColor: isSel ? colors.primary : colors.borderLight,
                          },
                        ]}
                        onPress={() => setPlatformName(plat)}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '600', color: isSel ? colors.primary : colors.textSecondary }}>
                          {plat}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
              <TextInput
                style={[
                  styles.savedInput,
                  { color: colors.text, backgroundColor: colors.inputBackground, borderColor: colors.inputBorder },
                ]}
                placeholder="Platform name (e.g. Zerodha, SBI, MMTC)"
                placeholderTextColor={colors.textMuted}
                value={platformName}
                onChangeText={setPlatformName}
                onFocus={() => setTimeout(() => investScrollRef.current?.scrollTo({ y: 260, animated: true }), 180)}
              />

              <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: 14 }]}>
                PLAN / INSTRUMENT NAME *
              </Text>
              <TextInput
                style={[
                  styles.savedInput,
                  { color: colors.text, backgroundColor: colors.inputBackground, borderColor: colors.inputBorder },
                ]}
                placeholder="e.g. Nifty 50 Index, Sovereign Gold Bond 2026, 1Y FD"
                placeholderTextColor={colors.textMuted}
                value={planName}
                onChangeText={setPlanName}
                onFocus={() => setTimeout(() => investScrollRef.current?.scrollTo({ y: 340, animated: true }), 180)}
              />

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>CURRENT VALUE (₹)</Text>
                  <TextInput
                    style={[
                      styles.savedInput,
                      { color: colors.text, backgroundColor: colors.inputBackground, borderColor: colors.inputBorder },
                    ]}
                    placeholder={investedAmount || 'Same as invested'}
                    placeholderTextColor={colors.textMuted}
                    keyboardType="numeric"
                    value={currentValuation}
                    onChangeText={setCurrentValuation}
                    onFocus={() => setTimeout(() => investScrollRef.current?.scrollToEnd({ animated: true }), 180)}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                    {assetType === 'FD' || assetType === 'BOND' ? 'INTEREST % P.A.' : 'UNITS / GRAMS'}
                  </Text>
                  <TextInput
                    style={[
                      styles.savedInput,
                      { color: colors.text, backgroundColor: colors.inputBackground, borderColor: colors.inputBorder },
                    ]}
                    placeholder={assetType === 'FD' ? '7.5' : '10g / 50 shares'}
                    placeholderTextColor={colors.textMuted}
                    value={assetType === 'FD' || assetType === 'BOND' ? interestOrRate : unitLabel}
                    onChangeText={assetType === 'FD' || assetType === 'BOND' ? setInterestOrRate : setUnitLabel}
                    onFocus={() => setTimeout(() => investScrollRef.current?.scrollToEnd({ animated: true }), 180)}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>INVESTMENT DATE</Text>
                  <TouchableOpacity
                    style={[
                      styles.datePickerTrigger,
                      { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder },
                    ]}
                    onPress={() => {
                      Keyboard.dismiss();
                      setCalendarTarget('invested');
                    }}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="calendar-outline" size={15} color={colors.accent} />
                    <Text style={[styles.datePickerTriggerText, { color: colors.text }]} numberOfLines={1}>
                      {formatReadableDate(investedDate)}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>MATURITY (OPTIONAL)</Text>
                  <TouchableOpacity
                    style={[
                      styles.datePickerTrigger,
                      { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder },
                    ]}
                    onPress={() => {
                      Keyboard.dismiss();
                      setCalendarTarget('maturity');
                    }}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="calendar-outline" size={15} color={colors.accent} />
                    <Text
                      style={[
                        styles.datePickerTriggerText,
                        { color: maturityDate ? colors.text : colors.textMuted },
                      ]}
                      numberOfLines={1}
                    >
                      {formatReadableDate(maturityDate, 'Optional')}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: 14 }]}>NOTES</Text>
              <TextInput
                style={[
                  styles.savedInput,
                  { color: colors.text, backgroundColor: colors.inputBackground, borderColor: colors.inputBorder },
                ]}
                placeholder="Optional portfolio notes"
                placeholderTextColor={colors.textMuted}
                value={investmentNotes}
                onChangeText={setInvestmentNotes}
                onFocus={() => setTimeout(() => investScrollRef.current?.scrollToEnd({ animated: true }), 180)}
              />
            </View>
          </ScrollView>

          <View style={[styles.stickySavingsBar, { backgroundColor: colors.background, borderTopColor: colors.cardBorder }]}>
            <TouchableOpacity
              style={[styles.claimWinBtn, { backgroundColor: colors.primary }]}
              onPress={handleSaveInvestment}
              disabled={investmentLoading}
              activeOpacity={0.85}
            >
              {investmentLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Ionicons name="trending-up" size={18} color="#fff" />
                  <Text style={styles.claimWinBtnText}>
                    Record ₹{Math.round(Number.isFinite(parseAmountInput(investedAmount)) && parseAmountInput(investedAmount) > 0 ? parseAmountInput(investedAmount) : 0).toLocaleString('en-IN')} Investment
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}
        </>
      )}

      {/* Calendar Date Selector Modal */}
      <CalendarDatePickerModal
        visible={calendarTarget !== null}
        value={
          calendarTarget === 'saved'
            ? savedDate
            : calendarTarget === 'invested'
              ? investedDate
              : maturityDate
        }
        title={
          calendarTarget === 'saved'
            ? 'Select Saved Date'
            : calendarTarget === 'invested'
              ? 'Select Investment Date'
              : 'Select Maturity Date'
        }
        allowClear={calendarTarget === 'maturity'}
        onSelect={(iso) => {
          if (calendarTarget === 'saved') setSavedDate(iso);
          else if (calendarTarget === 'invested') setInvestedDate(iso);
          else if (calendarTarget === 'maturity') setMaturityDate(iso);
        }}
        onClose={() => setCalendarTarget(null)}
      />

      {/* Celebration Toast Modal */}
      <CelebrationToast
        visible={celebrationVisible}
        amount={celebrationAmount}
        title={celebrationTitle}
        totalSavedThisMonth={monthlySavedTotal}
        onDismiss={() => setCelebrationVisible(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  segmentContainer: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 4,
  },
  segmentTrack: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    gap: 5,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
  },
  savedWrapper: {
    flex: 1,
  },
  savedScroll: {
    flex: 1,
  },
  savedContent: {
    padding: 14,
    paddingBottom: 24,
    gap: 12,
  },
  savedAmountCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
  },
  savedAmountLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 6,
  },
  savedAmountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedCurrencySymbol: {
    fontSize: 32,
    fontWeight: '800',
    marginRight: 4,
  },
  savedAmountInput: {
    fontSize: 40,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    minWidth: 120,
    textAlign: 'center',
  },
  presetRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 12,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  savedCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  temptationGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  temptationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    gap: 5,
  },
  temptationChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  savedInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  datePickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  datePickerTriggerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  stickySavingsBar: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  claimWinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingVertical: 13,
    gap: 8,
  },
  claimWinBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
