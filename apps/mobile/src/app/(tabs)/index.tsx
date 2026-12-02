import { useState, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl as RNRefreshControl,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  Category,
  ExpenseSummary,
  CategoryBreakdown,
  InvestmentSummary,
} from '@expense-tracker/shared';
import {
  AmountText,
  LedgerCard,
  LedgerRow,
  SectionHeader,
  theme,
  useTheme,
} from '../../theme';
import { MonthScroller } from '../../components/MonthScroller';
import { BudgetGauge } from '../../components/BudgetGauge';
import { BudgetPlannerSheet } from '../../components/BudgetPlannerSheet';
import { CategoryIcon } from '../../components/CategoryIcon';
import { SignInPromptCard } from '../../components/SignInPromptCard';
import { ServerSyncBanner } from '../../components/ServerSyncBanner';
import { toLocalMonthKey } from '../../components/CalendarDatePickerModal';
import { useAuth } from '../../context/AuthContext';
import { expenseService, ExpenseItem } from '../../features/expenses/expenseService';
import { categoryService } from '../../services/categoryService';
import { investmentService } from '../../services/investmentService';
import { getApiBaseUrl, markApiCacheStale, subscribeDataSync } from '../../services/api';
import { triggerServerWakeAndSync } from '../../services/syncQueue';
import { formatInr, getTimeGreeting, sumGstInput } from '../../utils/ledger';

const RefreshControl = RNRefreshControl as any;

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark, toggleTheme } = useTheme();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const currentMonthKey = toLocalMonthKey();
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [invSummary, setInvSummary] = useState<InvestmentSummary | null>(null);
  const [monthExpenses, setMonthExpenses] = useState<ExpenseItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [expandedCatIds, setExpandedCatIds] = useState<Record<string, boolean>>({});
  const [budgetSheetOpen, setBudgetSheetOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (authLoading) return;
    if (!isAuthenticated || !user?.id) {
      setSummary(null);
      setInvSummary(null);
      setMonthExpenses([]);
      setCategories([]);
      setLoadError(null);
      setLoading(false);
      return;
    }
    try {
      setLoadError(null);
      const [sum, expenses, cats, invSum] = await Promise.all([
        expenseService.getSummary(selectedMonth),
        expenseService.getAll({ month: selectedMonth }),
        categoryService.getAll(),
        investmentService.getSummary().catch(() => null),
      ]);
      setSummary(sum);
      setMonthExpenses(expenses);
      setCategories(cats);
      setInvSummary(invSum);
    } catch (e: any) {
      setLoadError(e?.message || 'Unable to reach ledger server.');
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, authLoading, isAuthenticated, user?.id]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  useEffect(() => {
    return subscribeDataSync(() => {
      void loadData();
    });
  }, [loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    markApiCacheStale();
    await triggerServerWakeAndSync(getApiBaseUrl, undefined, true);
    await loadData();
    setRefreshing(false);
  };

  const toggleCategoryExpand = (catId: string) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    setExpandedCatIds((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  };

  const promptSignIn = () => {
    Alert.alert(
      'Sign In Required',
      'Sign in from Settings to manage budgets and view your personal ledger.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Go to Settings', onPress: () => router.push('/(tabs)/settings') },
      ],
    );
  };

  const totalSpent = summary?.totalAmount || 0;
  const totalBudget = summary?.monthlyBudget ?? 50000;
  const totalSaved = summary?.savings?.totalSaved || 0;
  const streakDays = summary?.savings?.streakDays || 0;
  const safePace = summary?.safeDailyPace || 0;
  const projectedSpend = summary?.projectedMonthlySpend || 0;
  const gstInputTotal = useMemo(() => sumGstInput(monthExpenses), [monthExpenses]);
  const recentExpenses = useMemo(() => monthExpenses.slice(0, 5), [monthExpenses]);
  const topCategories = summary?.categoryBreakdown || [];
  const isProjectedOver = totalBudget > 0 && projectedSpend > totalBudget;

  const userHandle = user?.email ? user.email.split('@')[0] : null;
  const greetingText = getTimeGreeting();

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.contentContainer,
        { paddingTop: Math.max(insets.top + 8, 16) },
      ]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Header: Greeting + Light/Dark Quick Toggle + < Month Year > */}
      <View style={styles.headerBlock}>
        <View style={styles.headerTopRow}>
          <View style={styles.greetingWrap}>
            <Text
              style={[styles.eyebrow, { color: colors.textMuted }]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {userHandle ? `${greetingText}, ${userHandle}` : greetingText}
            </Text>
            <Text
              style={[styles.headerTitle, { color: colors.text }]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              Personal Passbook
            </Text>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[
                styles.iconBtn,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
              ]}
              onPress={() => {
                try {
                  Haptics.selectionAsync();
                } catch {}
                toggleTheme();
              }}
              accessibilityLabel="Toggle light or dark theme"
              activeOpacity={0.75}
            >
              <Ionicons
                name={isDark ? 'sunny-outline' : 'moon-outline'}
                size={18}
                color={isDark ? colors.brass : colors.primaryInk}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.iconBtn,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
              ]}
              onPress={() => {
                if (!isAuthenticated) {
                  promptSignIn();
                  return;
                }
                try {
                  Haptics.selectionAsync();
                } catch {}
                setBudgetSheetOpen(true);
              }}
              accessibilityLabel="Open budget planner"
              activeOpacity={0.75}
            >
              <Ionicons name="options-outline" size={18} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>

        <MonthScroller
          variant="stepper"
          selectedMonth={selectedMonth}
          onSelectMonth={(month) => setSelectedMonth(month)}
        />
      </View>

      {loading || authLoading ? (
        <View style={styles.centerLoading}>
          <ActivityIndicator size="large" color={colors.primaryInk} />
        </View>
      ) : (
        <View style={styles.body}>
          <ServerSyncBanner />

          {!isAuthenticated ? (
            <SignInPromptCard />
          ) : null}

          {isAuthenticated && loadError && !summary ? (
            <LedgerCard variant="danger" style={styles.errorCard}>
              <Text style={[styles.errorCardText, { color: colors.danger }]} numberOfLines={2}>
                {loadError}
              </Text>
              <TouchableOpacity
                style={[styles.retryBtn, { backgroundColor: colors.danger }]}
                onPress={loadData}
              >
                <Text style={[styles.retryBtnText, { color: colors.onPrimary }]}>Retry</Text>
              </TouchableOpacity>
            </LedgerCard>
          ) : null}

          {/* 1. Classical Budget & Mindful Savings Ledger Card */}
          <BudgetGauge
            spent={totalSpent}
            budget={totalBudget}
            savedAmount={totalSaved}
            streakDays={streakDays}
            onPressBudget={() => {
              if (!isAuthenticated) {
                promptSignIn();
                return;
              }
              setBudgetSheetOpen(true);
            }}
            onPressSavings={() => router.push('/(tabs)/add')}
          />

          {/* 2. Single 3-Metric Row: Safe / Day | Est. Month-End | GST Input */}
          <LedgerCard noPadding style={styles.metricsCard}>
            <View style={styles.metricsRow}>
              <View style={styles.metricCell}>
                <Text style={[styles.metricLabel, { color: colors.textMuted }]} numberOfLines={1}>
                  SAFE / DAY
                </Text>
                <AmountText
                  amount={safePace}
                  size="md"
                  tone="primary"
                  minimumFontScale={0.7}
                />
              </View>

              <View style={[styles.metricDivider, { backgroundColor: colors.divider }]} />

              <View style={styles.metricCell}>
                <Text style={[styles.metricLabel, { color: colors.textMuted }]} numberOfLines={1}>
                  EST. MONTH-END
                </Text>
                <AmountText
                  amount={projectedSpend}
                  size="md"
                  tone={isProjectedOver ? 'expense' : 'default'}
                  minimumFontScale={0.7}
                />
              </View>

              <View style={[styles.metricDivider, { backgroundColor: colors.divider }]} />

              <View style={styles.metricCell}>
                <Text style={[styles.metricLabel, { color: colors.textMuted }]} numberOfLines={1}>
                  GST INPUT
                </Text>
                <AmountText
                  amount={gstInputTotal}
                  size="md"
                  tone={gstInputTotal > 0 ? 'investment' : 'muted'}
                  minimumFontScale={0.7}
                />
              </View>
            </View>
          </LedgerCard>

          {/* 3. Expandable High-Level -> Low-Level Category Breakdown */}
          {topCategories.length > 0 ? (
            <LedgerCard style={styles.sectionCard}>
              <SectionHeader
                title="Category Breakdown"
                actionLabel="Reports →"
                onActionPress={() => router.push('/reports')}
              />

              <View style={styles.categoryList}>
                {topCategories.map((cat: CategoryBreakdown, idx: number) => {
                  const isExpanded = !!expandedCatIds[cat.id];
                  const hasSubCategories = Boolean(cat.subCategories && cat.subCategories.length > 0);
                  const isLast = idx === topCategories.length - 1;

                  return (
                    <View
                      key={cat.id}
                      style={[
                        styles.catBlock,
                        !isLast && { borderBottomWidth: 1, borderBottomColor: colors.divider },
                      ]}
                    >
                      <TouchableOpacity
                        style={styles.catRow}
                        onPress={() => toggleCategoryExpand(cat.id)}
                        activeOpacity={0.72}
                      >
                        <CategoryIcon categoryName={cat.name} iconOverride={cat.icon} size={34} />

                        <View style={styles.catMiddle}>
                          <View style={styles.catTopLine}>
                            <Text
                              style={[styles.catName, { color: colors.text }]}
                              numberOfLines={1}
                              ellipsizeMode="tail"
                            >
                              {cat.name}
                            </Text>
                            <AmountText amount={cat.amount} size="sm" />
                          </View>

                          <View style={styles.catProgressRow}>
                            <View style={[styles.catTrack, { backgroundColor: colors.cardElevated }]}>
                              <View
                                style={[
                                  styles.catFill,
                                  {
                                    width: `${Math.min(100, Math.max(3, cat.percentage))}%` as any,
                                    backgroundColor: colors.primaryInk,
                                  },
                                ]}
                              />
                            </View>
                            <Text style={[styles.catPct, { color: colors.textMuted }]} numberOfLines={1}>
                              {cat.percentage}%
                            </Text>
                          </View>
                        </View>

                        <Ionicons
                          name={isExpanded ? 'chevron-up' : 'chevron-down'}
                          size={15}
                          color={colors.textMuted}
                          style={styles.catChevron}
                        />
                      </TouchableOpacity>

                      {isExpanded ? (
                        <View style={[styles.subList, { borderLeftColor: colors.border }]}>
                          {hasSubCategories ? (
                            cat.subCategories.map((sub) => (
                              <View key={sub.id} style={styles.subRow}>
                                <Text
                                  style={[styles.subName, { color: colors.textSecondary }]}
                                  numberOfLines={1}
                                  ellipsizeMode="tail"
                                >
                                  {sub.name}
                                </Text>
                                <View style={styles.subRight}>
                                  <AmountText amount={sub.amount} size="xs" tone="default" />
                                  <Text style={[styles.subPct, { color: colors.textMuted }]}>
                                    {sub.percentage}%
                                  </Text>
                                </View>
                              </View>
                            ))
                          ) : (
                            <Text style={[styles.noSubText, { color: colors.textMuted }]}>
                              General
                            </Text>
                          )}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </LedgerCard>
          ) : null}

          {/* 4. Last 5 Ledger Entries */}
          <LedgerCard style={styles.sectionCard}>
            <SectionHeader
              title="Recent Ledger Entries"
              actionLabel="View All →"
              onActionPress={() => router.push('/(tabs)/expenses')}
            />

            {recentExpenses.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="receipt-outline" size={26} color={colors.textMuted} />
                <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                  No entries recorded this month
                </Text>
                <TouchableOpacity
                  style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
                  onPress={() => router.push('/(tabs)/add')}
                  activeOpacity={0.82}
                >
                  <Ionicons name="add" size={14} color={colors.onPrimary} />
                  <Text style={[styles.emptyBtnText, { color: colors.onPrimary }]}>Log Entry</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.entriesList}>
                {recentExpenses.map((exp, idx) => (
                  <LedgerRow
                    key={exp.id}
                    title={exp.description || exp.categoryName || 'Expense'}
                    subtitle={`${exp.categoryName || 'Expense'}${
                      exp.subCategoryName && exp.subCategoryName !== 'General'
                        ? ` › ${exp.subCategoryName}`
                        : ''
                    } · ${exp.expenseDate}`}
                    left={
                      <CategoryIcon
                        categoryName={exp.categoryName}
                        iconOverride={exp.categoryIcon}
                        size={36}
                      />
                    }
                    right={<AmountText amount={exp.amount} forceSign="-" tone="expense" size="sm" />}
                    showDivider={idx < recentExpenses.length - 1}
                    onPress={() => router.push(`/expense/${exp.id}`)}
                  />
                ))}
              </View>
            )}
          </LedgerCard>

          {/* Compact Portfolio Link Row */}
          {invSummary && (invSummary.totalCurrentValue > 0 || invSummary.totalInvested > 0) ? (
            <LedgerCard
              onPress={() => router.push('/(tabs)/portfolio')}
              style={styles.portfolioCard}
            >
              <LedgerRow
                title="Investment Portfolio"
                subtitle={`Invested ${formatInr(invSummary.totalInvested)} · ${
                  invSummary.totalGainLoss >= 0 ? '+' : ''
                }${invSummary.totalGainLossPercent.toFixed(1)}%`}
                left={
                  <View
                    style={[
                      styles.portfolioBadge,
                      { backgroundColor: colors.brassLight, borderColor: colors.borderLight },
                    ]}
                  >
                    <Ionicons name="trending-up-outline" size={18} color={colors.brass} />
                  </View>
                }
                right={<AmountText amount={invSummary.totalCurrentValue} tone="investment" size="md" />}
                style={{ paddingVertical: 0 }}
              />
            </LedgerCard>
          ) : null}
        </View>
      )}

      <BudgetPlannerSheet
        visible={budgetSheetOpen}
        month={selectedMonth}
        categories={categories}
        onClose={() => setBudgetSheetOpen(false)}
        onBudgetUpdated={loadData}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: 32,
  },
  headerBlock: {
    gap: 12,
    marginBottom: 12,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  greetingWrap: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLoading: {
    paddingVertical: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    gap: 12,
  },
  metricsCard: {
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingHorizontal: 4,
    gap: 4,
  },
  metricLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  metricDivider: {
    width: 1,
    height: 28,
  },
  sectionCard: {
    gap: 10,
  },
  categoryList: {
    marginTop: 2,
  },
  catBlock: {
    paddingVertical: 10,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  catMiddle: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  catTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  catName: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: '600',
  },
  catProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  catTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  catFill: {
    height: 4,
    borderRadius: 2,
  },
  catPct: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
    width: 32,
    textAlign: 'right',
  },
  catChevron: {
    flexShrink: 0,
  },
  subList: {
    marginTop: 10,
    marginLeft: 44,
    paddingLeft: 10,
    borderLeftWidth: 1,
    gap: 6,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  subName: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
  },
  subRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  subPct: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  noSubText: {
    fontSize: 11,
    fontStyle: 'italic',
  },
  entriesList: {
    marginTop: 2,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
  },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9999,
    marginTop: 4,
  },
  emptyBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  portfolioCard: {
    paddingVertical: 12,
  },
  portfolioBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 12,
  },
  errorCardText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    fontWeight: '600',
  },
  retryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    flexShrink: 0,
  },
  retryBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
