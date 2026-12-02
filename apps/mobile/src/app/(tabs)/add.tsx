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
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Category, AssetType } from '@expense-tracker/shared';
import { LedgerCard, theme, useTheme } from '../../theme';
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
import { useAuth } from '../../context/AuthContext';
import { formatInr } from '../../utils/ledger';

const KeyboardAvoidingView = RNKeyboardAvoidingView as any;

const TEMPTATION_PRESETS = [
  { label: 'Cooked at Home', icon: 'restaurant-outline' },
  { label: 'Skipped Impulse', icon: 'bag-outline' },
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
  const [showInvestDrawer, setShowInvestDrawer] = useState(false);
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
      'Sign in from Settings before logging expenses, savings, or investments.',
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
    Alert.alert('Success', 'Expense logged to your ledger.');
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
      Alert.alert('Error', e.message || 'Failed to record mindful saving.');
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

      Alert.alert('Asset Recorded', 'Your investment has been added to your portfolio.', [
        {
          text: 'View Portfolio',
          onPress: () => router.replace('/(tabs)/portfolio'),
        },
      ]);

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

  const parsedSavedAmt = parseAmountInput(savedAmount);
  const validSavedAmt = Number.isFinite(parsedSavedAmt) && parsedSavedAmt > 0 ? parsedSavedAmt : 0;
  const parsedInvAmt = parseAmountInput(investedAmount);
  const validInvAmt = Number.isFinite(parsedInvAmt) && parsedInvAmt > 0 ? parsedInvAmt : 0;

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <View style={styles.bannerWrap}>
        <ServerSyncBanner />
      </View>

      {!authLoading && !isAuthenticated ? (
        <View style={styles.authGateWrap}>
          <SignInPromptCard
            title="Sign in to save entries"
            subtitle="Sign in from Settings before logging expenses, mindful savings, or investments."
          />
        </View>
      ) : (
        <>
          {/* 3-Way Segmented Switch: Expense | Saved ✨ | Investment */}
          <View style={styles.segmentContainer}>
            <View
              style={[
                styles.segmentTrack,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.segmentBtn,
                  mode === 'expense' && { backgroundColor: colors.outflow },
                ]}
                onPress={() => handleModeSwitch('expense')}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: mode === 'expense' ? colors.onPrimary : colors.textSecondary },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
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
                <Text
                  style={[
                    styles.segmentText,
                    { color: mode === 'saved' ? colors.onPrimary : colors.textSecondary },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  Saved ✨
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.segmentBtn,
                  mode === 'investment' && { backgroundColor: colors.brass },
                ]}
                onPress={() => handleModeSwitch('investment')}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: mode === 'investment' ? colors.onPrimary : colors.textSecondary },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  Investment
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {mode === 'expense' ? (
            <ExpenseForm onSubmit={handleCreateExpense} submitLabel="Save Expense" />
          ) : mode === 'saved' ? (
            <View style={styles.wrapper}>
              <ScrollView
                ref={savedScrollRef}
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                automaticallyAdjustKeyboardInsets
                showsVerticalScrollIndicator={false}
              >
                <LedgerCard style={styles.amountCard}>
                  <Text style={[styles.amountLabel, { color: colors.textMuted }]}>
                    MONEY RESISTED (INR)
                  </Text>
                  <View style={styles.amountInputRow}>
                    <Text style={[styles.currencySymbol, { color: colors.savingsPrimary }]}>₹</Text>
                    <TextInput
                      style={[
                        styles.amountInput,
                        { color: colors.text },
                        savedAmount.length > 8 && { fontSize: 28 },
                        savedAmount.length > 6 && savedAmount.length <= 8 && { fontSize: 34 },
                      ]}
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="numeric"
                      value={savedAmount}
                      onChangeText={setSavedAmount}
                    />
                  </View>

                  <View style={styles.presetRow}>
                    {[100, 250, 500, 1000, 2000].map((val) => (
                      <TouchableOpacity
                        key={val}
                        style={[
                          styles.presetChip,
                          { backgroundColor: colors.cardElevated, borderColor: colors.borderLight },
                        ]}
                        onPress={() => {
                          try {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          } catch {}
                          setSavedAmount(String(validSavedAmt + val));
                        }}
                      >
                        <Text style={[styles.presetChipText, { color: colors.textSecondary }]}>
                          +{val}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </LedgerCard>

                <LedgerCard style={styles.detailsCard}>
                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                      AVOIDED TEMPTATION
                    </Text>
                    <View style={styles.chipGrid}>
                      {TEMPTATION_PRESETS.map((p) => {
                        const isSel = temptationSource === p.label;
                        return (
                          <TouchableOpacity
                            key={p.label}
                            style={[
                              styles.optionChip,
                              {
                                backgroundColor: isSel
                                  ? colors.savingsPrimary
                                  : colors.cardElevated,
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
                              size={14}
                              color={isSel ? colors.onPrimary : colors.textSecondary}
                            />
                            <Text
                              style={[
                                styles.optionChipText,
                                { color: isSel ? colors.onPrimary : colors.textSecondary },
                              ]}
                            >
                              {p.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  <HierarchicalCategoryPicker
                    categories={categories}
                    selectedCategoryId={savedCategoryId}
                    selectedSubCategoryId={savedSubCategoryId}
                    onSelect={(catId, subId) => {
                      setSavedCategoryId(catId);
                      setSavedSubCategoryId(subId);
                    }}
                    accentColor={colors.savingsPrimary}
                  />

                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                      ITEM / REFLECTION
                    </Text>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          color: colors.text,
                          backgroundColor: colors.inputBackground,
                          borderColor: colors.inputBorder,
                        },
                      ]}
                      placeholder="e.g. Skipped takeout, brewed coffee at desk"
                      placeholderTextColor={colors.textMuted}
                      value={savedTitle}
                      onChangeText={setSavedTitle}
                      onFocus={() =>
                        setTimeout(() => savedScrollRef.current?.scrollToEnd({ animated: true }), 180)
                      }
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>DATE SAVED</Text>
                    <TouchableOpacity
                      style={[
                        styles.datePickerTrigger,
                        {
                          backgroundColor: colors.inputBackground,
                          borderColor: colors.inputBorder,
                        },
                      ]}
                      onPress={() => {
                        Keyboard.dismiss();
                        setCalendarTarget('saved');
                      }}
                      activeOpacity={0.75}
                    >
                      <Ionicons name="calendar-outline" size={16} color={colors.savingsPrimary} />
                      <Text style={[styles.datePickerTriggerText, { color: colors.text }]}>
                        {formatReadableDate(savedDate)}
                      </Text>
                      <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                </LedgerCard>
              </ScrollView>

              <View
                style={[
                  styles.stickyBar,
                  { backgroundColor: colors.card, borderTopColor: colors.cardBorder },
                ]}
              >
                <TouchableOpacity
                  style={[styles.submitBtn, { backgroundColor: colors.savingsPrimary }]}
                  onPress={handleSaveMindfulWin}
                  disabled={savingLoading}
                  activeOpacity={0.85}
                >
                  {savingLoading ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <>
                      <Ionicons name="sparkles-outline" size={18} color={colors.onPrimary} />
                      <Text style={[styles.submitBtnText, { color: colors.onPrimary }]}>
                        Claim {formatInr(validSavedAmt)} Saved
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.wrapper}>
              <ScrollView
                ref={investScrollRef}
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                automaticallyAdjustKeyboardInsets
                showsVerticalScrollIndicator={false}
              >
                <LedgerCard style={styles.amountCard}>
                  <Text style={[styles.amountLabel, { color: colors.textMuted }]}>
                    CAPITAL INVESTED (INR)
                  </Text>
                  <View style={styles.amountInputRow}>
                    <Text style={[styles.currencySymbol, { color: colors.brass }]}>₹</Text>
                    <TextInput
                      style={[
                        styles.amountInput,
                        { color: colors.text },
                        investedAmount.length > 8 && { fontSize: 28 },
                        investedAmount.length > 6 && investedAmount.length <= 8 && { fontSize: 34 },
                      ]}
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="numeric"
                      value={investedAmount}
                      onChangeText={setInvestedAmount}
                    />
                  </View>

                  <View style={styles.presetRow}>
                    {[5000, 10000, 25000, 50000, 100000].map((val) => (
                      <TouchableOpacity
                        key={val}
                        style={[
                          styles.presetChip,
                          { backgroundColor: colors.cardElevated, borderColor: colors.borderLight },
                        ]}
                        onPress={() => {
                          try {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          } catch {}
                          setInvestedAmount(String(validInvAmt + val));
                        }}
                      >
                        <Text style={[styles.presetChipText, { color: colors.textSecondary }]}>
                          +{val >= 100000 ? `${val / 100000}L` : `${val / 1000}k`}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </LedgerCard>

                {/* Essential Investment Fields */}
                <LedgerCard style={styles.detailsCard}>
                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>ASSET TYPE</Text>
                    <View style={styles.chipGrid}>
                      {(['GOLD', 'STOCK', 'BOND', 'FD'] as const).map((type) => {
                        const isSel = assetType === type;
                        const labels: Record<string, { label: string; icon: any }> = {
                          GOLD: { label: 'Gold', icon: 'cube-outline' },
                          STOCK: { label: 'Stocks', icon: 'trending-up-outline' },
                          BOND: { label: 'Bonds', icon: 'shield-checkmark-outline' },
                          FD: { label: 'FD', icon: 'lock-closed-outline' },
                        };
                        return (
                          <TouchableOpacity
                            key={type}
                            style={[
                              styles.optionChip,
                              {
                                backgroundColor: isSel ? colors.brass : colors.cardElevated,
                                borderColor: isSel ? colors.brass : colors.border,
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
                              size={14}
                              color={isSel ? colors.onPrimary : colors.textSecondary}
                            />
                            <Text
                              style={[
                                styles.optionChipText,
                                { color: isSel ? colors.onPrimary : colors.textSecondary },
                              ]}
                            >
                              {labels[type].label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                      PLATFORM / BROKER
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={styles.horizontalChips}>
                        {PLATFORM_PRESETS.map((plat) => {
                          const isSel = platformName === plat;
                          return (
                            <TouchableOpacity
                              key={plat}
                              style={[
                                styles.presetChip,
                                {
                                  backgroundColor: isSel
                                    ? colors.brassLight
                                    : colors.cardElevated,
                                  borderColor: isSel ? colors.brass : colors.borderLight,
                                },
                              ]}
                              onPress={() => setPlatformName(plat)}
                            >
                              <Text
                                style={[
                                  styles.presetChipText,
                                  { color: isSel ? colors.brass : colors.textSecondary },
                                ]}
                              >
                                {plat}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </ScrollView>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          color: colors.text,
                          backgroundColor: colors.inputBackground,
                          borderColor: colors.inputBorder,
                        },
                      ]}
                      placeholder="Platform name (e.g. Zerodha, SBI, MMTC)"
                      placeholderTextColor={colors.textMuted}
                      value={platformName}
                      onChangeText={setPlatformName}
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                      PLAN / INSTRUMENT NAME
                    </Text>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          color: colors.text,
                          backgroundColor: colors.inputBackground,
                          borderColor: colors.inputBorder,
                        },
                      ]}
                      placeholder="e.g. Nifty 50 Index, Sovereign Gold Bond 2026"
                      placeholderTextColor={colors.textMuted}
                      value={planName}
                      onChangeText={setPlanName}
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                      INVESTMENT DATE
                    </Text>
                    <TouchableOpacity
                      style={[
                        styles.datePickerTrigger,
                        {
                          backgroundColor: colors.inputBackground,
                          borderColor: colors.inputBorder,
                        },
                      ]}
                      onPress={() => {
                        Keyboard.dismiss();
                        setCalendarTarget('invested');
                      }}
                      activeOpacity={0.75}
                    >
                      <Ionicons name="calendar-outline" size={15} color={colors.brass} />
                      <Text style={[styles.datePickerTriggerText, { color: colors.text }]}>
                        {formatReadableDate(investedDate)}
                      </Text>
                      <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                </LedgerCard>

                {/* Collapsible Valuation, Rate, Maturity & Notes */}
                <TouchableOpacity
                  style={[
                    styles.accordionToggle,
                    { backgroundColor: colors.card, borderColor: colors.cardBorder },
                  ]}
                  onPress={() => {
                    const next = !showInvestDrawer;
                    setShowInvestDrawer(next);
                    if (next) {
                      setTimeout(() => investScrollRef.current?.scrollToEnd({ animated: true }), 120);
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <View style={styles.accordionLeft}>
                    <Ionicons
                      name={showInvestDrawer ? 'chevron-up-circle-outline' : 'add-circle-outline'}
                      size={18}
                      color={colors.brass}
                    />
                    <Text style={[styles.accordionText, { color: colors.text }]}>
                      {showInvestDrawer
                        ? 'Hide Valuation & Maturity'
                        : 'Current Value, Rate, Maturity & Notes'}
                    </Text>
                  </View>
                  <Ionicons
                    name={showInvestDrawer ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>

                {showInvestDrawer ? (
                  <LedgerCard style={styles.detailsCard}>
                    <View style={styles.twoColRow}>
                      <View style={styles.halfCol}>
                        <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                          CURRENT VALUE (₹)
                        </Text>
                        <TextInput
                          style={[
                            styles.input,
                            styles.tabularInput,
                            {
                              color: colors.text,
                              backgroundColor: colors.inputBackground,
                              borderColor: colors.inputBorder,
                            },
                          ]}
                          placeholder={investedAmount || 'Same'}
                          placeholderTextColor={colors.textMuted}
                          keyboardType="numeric"
                          value={currentValuation}
                          onChangeText={setCurrentValuation}
                        />
                      </View>

                      <View style={styles.halfCol}>
                        <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                          {assetType === 'FD' || assetType === 'BOND'
                            ? 'INTEREST % P.A.'
                            : 'UNITS / GRAMS'}
                        </Text>
                        <TextInput
                          style={[
                            styles.input,
                            styles.tabularInput,
                            {
                              color: colors.text,
                              backgroundColor: colors.inputBackground,
                              borderColor: colors.inputBorder,
                            },
                          ]}
                          placeholder={assetType === 'FD' ? '7.5' : '10g / 50'}
                          placeholderTextColor={colors.textMuted}
                          value={assetType === 'FD' || assetType === 'BOND' ? interestOrRate : unitLabel}
                          onChangeText={
                            assetType === 'FD' || assetType === 'BOND'
                              ? setInterestOrRate
                              : setUnitLabel
                          }
                        />
                      </View>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                        MATURITY DATE (OPTIONAL)
                      </Text>
                      <TouchableOpacity
                        style={[
                          styles.datePickerTrigger,
                          {
                            backgroundColor: colors.inputBackground,
                            borderColor: colors.inputBorder,
                          },
                        ]}
                        onPress={() => {
                          Keyboard.dismiss();
                          setCalendarTarget('maturity');
                        }}
                        activeOpacity={0.75}
                      >
                        <Ionicons name="calendar-outline" size={15} color={colors.brass} />
                        <Text
                          style={[
                            styles.datePickerTriggerText,
                            { color: maturityDate ? colors.text : colors.textMuted },
                          ]}
                        >
                          {formatReadableDate(maturityDate, 'Optional')}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>NOTES</Text>
                      <TextInput
                        style={[
                          styles.input,
                          {
                            color: colors.text,
                            backgroundColor: colors.inputBackground,
                            borderColor: colors.inputBorder,
                          },
                        ]}
                        placeholder="Optional portfolio notes"
                        placeholderTextColor={colors.textMuted}
                        value={investmentNotes}
                        onChangeText={setInvestmentNotes}
                        onFocus={() =>
                          setTimeout(
                            () => investScrollRef.current?.scrollToEnd({ animated: true }),
                            180,
                          )
                        }
                      />
                    </View>
                  </LedgerCard>
                ) : null}
              </ScrollView>

              <View
                style={[
                  styles.stickyBar,
                  { backgroundColor: colors.card, borderTopColor: colors.cardBorder },
                ]}
              >
                <TouchableOpacity
                  style={[styles.submitBtn, { backgroundColor: colors.brass }]}
                  onPress={handleSaveInvestment}
                  disabled={investmentLoading}
                  activeOpacity={0.85}
                >
                  {investmentLoading ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <>
                      <Ionicons name="trending-up-outline" size={18} color={colors.onPrimary} />
                      <Text style={[styles.submitBtnText, { color: colors.onPrimary }]}>
                        Record {formatInr(validInvAmt)} Investment
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </>
      )}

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
  bannerWrap: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: 8,
  },
  authGateWrap: {
    padding: theme.spacing.lg,
  },
  segmentContainer: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: 8,
    paddingBottom: 4,
  },
  segmentTrack: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 7,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
  },
  wrapper: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: theme.spacing.lg,
    paddingBottom: 24,
    gap: theme.spacing.md,
  },
  amountCard: {
    alignItems: 'center',
    gap: 10,
  },
  amountLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '92%',
  },
  currencySymbol: {
    fontSize: 32,
    fontWeight: '800',
    marginRight: 4,
  },
  amountInput: {
    fontSize: 40,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    minWidth: 100,
    textAlign: 'center',
  },
  presetRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  presetChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  detailsCard: {
    gap: 14,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  optionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    gap: 5,
  },
  optionChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  horizontalChips: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  tabularInput: {
    fontVariant: ['tabular-nums'],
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
    minWidth: 0,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  accordionToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 8,
  },
  accordionLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accordionText: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  halfCol: {
    flex: 1,
    gap: 6,
  },
  stickyBar: {
    borderTopWidth: 1,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 12,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    paddingVertical: 13,
    gap: 8,
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
