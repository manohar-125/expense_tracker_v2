import React, { useState, useCallback } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { MonthScroller } from '../../components/MonthScroller';
import { BudgetGauge } from '../../components/BudgetGauge';
import { BudgetPlannerSheet } from '../../components/BudgetPlannerSheet';
import { theme } from '../../theme/colors';
import { useTheme } from '../../context/ThemeContext';
import { expenseService, ExpenseItem } from '../../features/expenses/expenseService';
import { savingsService } from '../../services/savingsService';
import { categoryService } from '../../services/categoryService';
import { investmentService } from '../../services/investmentService';
import { clearApiCache } from '../../services/api';
import {
  Category,
  ExpenseSummary,
  SavedEntry,
  CategoryBreakdown,
  InvestmentSummary,
} from '@expense-tracker/shared';

const RefreshControl = RNRefreshControl as any;

export default function HomeScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [invSummary, setInvSummary] = useState<InvestmentSummary | null>(null);
  const [recentExpenses, setRecentExpenses] = useState<ExpenseItem[]>([]);
  const [recentSavings, setRecentSavings] = useState<SavedEntry[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);

  // Accordion state for Category drilldown
  const [expandedCatIds, setExpandedCatIds] = useState<Record<string, boolean>>({});

  // Budget Planner Sheet Modal
  const [budgetSheetOpen, setBudgetSheetOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [sum, expenses, savings, cats, invSum] = await Promise.all([
        expenseService.getSummary(selectedMonth),
        expenseService.getAll({ month: selectedMonth }),
        savingsService.getAll(selectedMonth),
        categoryService.getAll(),
        investmentService.getSummary().catch(() => null),
      ]);
      setSummary(sum);
      setRecentExpenses(expenses.slice(0, 5));
      setRecentSavings(savings.slice(0, 5));
      setCategories(cats);
      setInvSummary(invSum);
    } catch (e) {
      console.log('Error loading dashboard:', e);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth]);

  useFocusEffect(
    useCallback(() => {
      // Background silent revalidation: don't flash full screen spinner if we already have data
      loadData();
    }, [loadData]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch { }
    clearApiCache();
    await loadData();
    setRefreshing(false);
  };

  const toggleCategoryExpand = (catId: string) => {
    try {
      Haptics.selectionAsync();
    } catch { }
    setExpandedCatIds((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch { }
    try {
      const { csv, filename } = await expenseService.exportCsv(selectedMonth);
      const file = new File(Paths.document, filename);
      file.write(csv);

      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(file.uri, {
          mimeType: 'text/csv',
          dialogTitle: `Export Expenses - ${selectedMonth}`,
          UTI: 'public.comma-separated-values-text',
        });
      } else {
        Alert.alert('File Saved', `Saved to ${file.uri}`);
      }
    } catch (err: any) {
      Alert.alert('Export Error', err.message || 'Could not export CSV');
    } finally {
      setExporting(false);
    }
  };

  const totalSpent = summary?.totalAmount || 0;
  const totalBudget = summary?.monthlyBudget || 50000;
  const totalSaved = summary?.savings?.totalSaved || 0;
  const savingsWins = summary?.savings?.savingsCount || 0;
  const streakDays = summary?.savings?.streakDays || 0;
  const safePace = summary?.safeDailyPace || 0;
  const projectedSpend = summary?.projectedMonthlySpend || 0;

  const topCategories = summary?.categoryBreakdown ? summary.categoryBreakdown.slice(0, 4) : [];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {/* Top Header Row with Actions */}
      <View style={styles.headerRow}>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerGreeting}>Command Center</Text>
          <Text style={styles.headerSub}>Personal & Business Finance</Text>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => {
              try {
                Haptics.selectionAsync();
              } catch { }
              setBudgetSheetOpen(true);
            }}
            activeOpacity={0.7}
          >
            <Ionicons name="options-outline" size={18} color={theme.colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={handleExportCsv}
            disabled={exporting}
            activeOpacity={0.7}
          >
            {exporting ? (
              <ActivityIndicator size="small" color={theme.colors.primary} />
            ) : (
              <Ionicons name="download-outline" size={18} color={theme.colors.text} />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Month Selector Pill */}
      <MonthScroller
        selectedMonth={selectedMonth}
        onSelectMonth={(month) => setSelectedMonth(month)}
      />

      {loading ? (
        <View style={styles.centerLoading}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={styles.loadingText}>Loading financial metrics...</Text>
        </View>
      ) : (
        <View style={styles.body}>
          {/* ======================================================== */}
          {/* BLOCK 1: Hero Financial Health & Mindful Savings Strip   */}
          {/* ======================================================== */}
          <View style={styles.blockOneContainer}>
            {/* Monthly Budget Gauge */}
            <BudgetGauge
              spent={totalSpent}
              budget={totalBudget}
              daysRemaining={summary?.daysRemaining || 0}
              dailyAverage={summary?.dailyAverage || 0}
            />

            {/* Compact Mindful Wealth Kept Strip */}
            <TouchableOpacity
              style={styles.wealthKeptStrip}
              onPress={() => router.push('/(tabs)/add')}
              activeOpacity={0.85}
            >
              <View style={styles.wealthStripLeft}>
                <View style={styles.wealthIconCircle}>
                  <Ionicons name="sparkles" size={14} color="#10B981" />
                </View>
                <View style={styles.wealthTextWrap}>
                  <Text style={styles.wealthTitle} numberOfLines={1}>
                    ₹{totalSaved.toLocaleString('en-IN')} Kept · {savingsWins}{' '}
                    {savingsWins === 1 ? 'win' : 'wins'}
                  </Text>
                  <Text style={styles.wealthSub} numberOfLines={1}>
                    {Boolean(streakDays > 0) ? `🔥 ${streakDays}d streak · ` : ''}Money safe in pocket
                  </Text>
                </View>
              </View>

              <View style={styles.wealthActionPill}>
                <Text style={styles.wealthActionText}>+ Log Win</Text>
                <Ionicons name="chevron-forward" size={14} color="#10B981" />
              </View>
            </TouchableOpacity>
          </View>

          {/* ======================================================== */}
          {/* BLOCK 2: Exactly 3 Essential Pulse Bento Tiles           */}
          {/* ======================================================== */}
          <View style={styles.pulseRow}>
            {/* Tile 1: Safe / Day */}
            <View style={styles.pulseCard}>
              <View style={[styles.pulseIconWrap, { backgroundColor: 'rgba(99, 102, 241, 0.15)' }]}>
                <Ionicons name="speedometer-outline" size={16} color={theme.colors.primary} />
              </View>
              <Text style={styles.pulseLabel} numberOfLines={1}>
                SAFE / DAY
              </Text>
              <Text
                style={styles.pulseValue}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                ₹{Math.round(safePace).toLocaleString('en-IN')}
              </Text>
            </View>

            {/* Tile 2: Est. Total */}
            <View style={styles.pulseCard}>
              <View
                style={[
                  styles.pulseIconWrap,
                  {
                    backgroundColor:
                      projectedSpend > totalBudget
                        ? 'rgba(255, 87, 87, 0.15)'
                        : 'rgba(16, 185, 129, 0.15)',
                  },
                ]}
              >
                <Ionicons
                  name={
                    projectedSpend > totalBudget
                      ? 'alert-circle-outline'
                      : 'trending-up-outline'
                  }
                  size={16}
                  color={
                    projectedSpend > totalBudget
                      ? theme.colors.outflow
                      : theme.colors.success
                  }
                />
              </View>
              <Text style={styles.pulseLabel} numberOfLines={1}>
                EST. TOTAL
              </Text>
              <Text
                style={[
                  styles.pulseValue,
                  Boolean(projectedSpend > totalBudget) && { color: theme.colors.outflow },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                ₹{Math.round(projectedSpend).toLocaleString('en-IN')}
              </Text>
            </View>
          </View>

          {/* ======================================================== */}
          {/* Classical Portfolio Snapshot Ledger Card                 */}
          {/* ======================================================== */}
          <TouchableOpacity
            style={[styles.portfolioSnapshotCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
            onPress={() => router.push('/(tabs)/portfolio')}
            activeOpacity={0.8}
          >
            <View style={styles.portfolioTopRow}>
              <View style={styles.portfolioTitleWrap}>
                <View style={[styles.portfolioIconPill, { backgroundColor: colors.primaryLight }]}>
                  <Ionicons name="trending-up" size={16} color={colors.primary} />
                </View>
                <View>
                  <Text style={[styles.portfolioCardLabel, { color: colors.textMuted }]}>
                    INVESTMENT PORTFOLIO
                  </Text>
                  <Text style={[styles.portfolioNetWorth, { color: colors.text }]}>
                    ₹{Math.round(invSummary?.totalCurrentValue || 0).toLocaleString('en-IN')}
                  </Text>
                </View>
              </View>

              <View style={[styles.portfolioActionPill, { backgroundColor: colors.primaryLight }]}>
                <Text style={[styles.portfolioActionText, { color: colors.primary }]}>Portfolio ›</Text>
              </View>
            </View>

            <View style={[styles.portfolioHairline, { backgroundColor: colors.divider }]} />

            <View style={styles.portfolioStatsRow}>
              <View style={styles.portfolioStatCol}>
                <Text style={[styles.portfolioStatLabel, { color: colors.textSecondary }]}>
                  Invested Capital
                </Text>
                <Text style={[styles.portfolioStatVal, { color: colors.text }]}>
                  ₹{Math.round(invSummary?.totalInvested || 0).toLocaleString('en-IN')}
                </Text>
              </View>

              <View style={[styles.portfolioVertDivider, { backgroundColor: colors.divider }]} />

              <View style={styles.portfolioStatCol}>
                <Text style={[styles.portfolioStatLabel, { color: colors.textSecondary }]}>
                  Net Unrealized Gain
                </Text>
                <Text
                  style={[
                    styles.portfolioStatValGain,
                    {
                      color:
                        (invSummary?.totalGainLoss || 0) >= 0
                          ? colors.success
                          : colors.danger,
                    },
                  ]}
                >
                  {(invSummary?.totalGainLoss || 0) >= 0 ? '+' : ''}
                  ₹{Math.round(invSummary?.totalGainLoss || 0).toLocaleString('en-IN')} (
                  {(invSummary?.totalGainLoss || 0) >= 0 ? '+' : ''}
                  {(invSummary?.totalGainLossPercent || 0).toFixed(1)}%)
                </Text>
              </View>
            </View>
          </TouchableOpacity>

          {/* ======================================================== */}
          {/* BLOCK 3: Top Categories Accordion & Last 5 Transactions   */}
          {/* ======================================================== */}

          {/* Top 4 Spend Categories */}
          {Boolean(topCategories.length > 0) ? (
            <View style={styles.cardBlock}>
              <View style={styles.cardBlockHeader}>
                <View>
                  <Text style={styles.cardBlockTitle}>Top Categories</Text>
                  <Text style={styles.cardBlockSub}>Tap to view sub-category spend</Text>
                </View>
                <TouchableOpacity onPress={() => router.push('/reports')}>
                  <Text style={styles.cardBlockAction}>Reports →</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.categoryStack}>
                {topCategories.map((cat: CategoryBreakdown) => {
                  const isExpanded = !!expandedCatIds[cat.id];
                  const catColor = cat.color || theme.colors.primary;
                  const catIcon = (cat.icon as any) || 'folder';
                  const percentOfTotal = cat.percentage;
                  const hasSubCategories = Boolean(cat.subCategories && cat.subCategories.length > 0);

                  return (
                    <View key={cat.id} style={styles.catItemWrapper}>
                      <TouchableOpacity
                        style={styles.catItemRow}
                        onPress={() => toggleCategoryExpand(cat.id)}
                        activeOpacity={0.7}
                      >
                        <View style={[styles.catIconPill, { backgroundColor: `${catColor}20` }]}>
                          <Ionicons name={catIcon} size={16} color={catColor} />
                        </View>

                        <View style={styles.catContentWrap}>
                          <View style={styles.catNameAndAmountRow}>
                            <Text style={styles.catNameText} numberOfLines={1}>
                              {cat.name}
                            </Text>
                            <Text style={styles.catAmountText} numberOfLines={1}>
                              ₹{Math.round(cat.amount).toLocaleString('en-IN')}
                            </Text>
                          </View>

                          <View style={styles.catTrackBar}>
                            <View
                              style={[
                                styles.catTrackFill,
                                {
                                  width: `${Math.min(100, Math.max(3, percentOfTotal))}%` as any,
                                  backgroundColor: catColor,
                                },
                              ]}
                            />
                          </View>
                        </View>

                        <Ionicons
                          name={isExpanded ? 'chevron-up' : 'chevron-down'}
                          size={14}
                          color={theme.colors.textMuted}
                          style={styles.catChevron}
                        />
                      </TouchableOpacity>

                      {/* Sub-Category Accordion Content */}
                      {Boolean(isExpanded) ? (
                        <View style={styles.subAccordionBox}>
                          {hasSubCategories ? (
                            cat.subCategories.map((sub) => (
                              <View key={sub.id} style={styles.subRow}>
                                <View style={styles.subRowLeft}>
                                  <View style={[styles.subDot, { backgroundColor: catColor }]} />
                                  <Text style={styles.subNameText} numberOfLines={1}>
                                    {sub.name}
                                  </Text>
                                </View>
                                <Text style={styles.subAmountText} numberOfLines={1}>
                                  ₹{Math.round(sub.amount).toLocaleString('en-IN')}{' '}
                                  <Text style={styles.subPercentText}>({sub.percentage}%)</Text>
                                </Text>
                              </View>
                            ))
                          ) : (
                            <Text style={styles.noSubText}>All expenses logged in General</Text>
                          )}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* Last 5 Transactions */}
          <View style={styles.cardBlock}>
            <View style={styles.cardBlockHeader}>
              <View>
                <Text style={styles.cardBlockTitle}>Recent Transactions</Text>
                <Text style={styles.cardBlockSub}>Latest outflows</Text>
              </View>
              <TouchableOpacity onPress={() => router.push('/(tabs)/expenses')}>
                <Text style={styles.cardBlockAction}>View All →</Text>
              </TouchableOpacity>
            </View>

            {recentExpenses.length === 0 ? (
              <View style={styles.emptyStateBox}>
                <Ionicons name="receipt-outline" size={28} color={theme.colors.textMuted} />
                <Text style={styles.emptyStateText}>No expenses logged this month</Text>
                <TouchableOpacity
                  style={styles.emptyAddBtn}
                  onPress={() => router.push('/(tabs)/add')}
                  activeOpacity={0.8}
                >
                  <Ionicons name="add" size={14} color="#ffffff" />
                  <Text style={styles.emptyAddBtnText}>Log First Entry</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.transactionList}>
                {recentExpenses.map((exp) => {
                  const displayAmount = exp.amount;

                  return (
                    <TouchableOpacity
                      key={exp.id}
                      style={styles.txRow}
                      onPress={() => router.push(`/expense/${exp.id}`)}
                      activeOpacity={0.7}
                    >
                      <View
                        style={[
                          styles.txIconBox,
                          { backgroundColor: `${exp.categoryColor || theme.colors.primary}20` },
                        ]}
                      >
                        <Ionicons
                          name={(exp.categoryIcon as any) || 'receipt-outline'}
                          size={16}
                          color={exp.categoryColor || theme.colors.primary}
                        />
                      </View>

                      <View style={styles.txMainInfo}>
                        <Text style={styles.txTitle} numberOfLines={1} ellipsizeMode="tail">
                          {exp.description || exp.categoryName || 'Expense'}
                        </Text>
                        <Text style={styles.txSubtitle} numberOfLines={1} ellipsizeMode="tail">
                          {exp.categoryName} • {exp.subCategoryName || 'General'} • {exp.expenseDate}
                        </Text>
                      </View>

                      <View style={styles.txRightCol}>
                        <Text
                          style={styles.txAmount}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.8}
                        >
                          ₹{Math.round(displayAmount).toLocaleString('en-IN')}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      )}

      {/* Budget Planner Sheet */}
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
    backgroundColor: theme.colors.background,
  },
  contentContainer: {
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: theme.colors.background,
  },
  headerTextWrap: {
    flex: 1,
    marginRight: 10,
  },
  headerGreeting: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.colors.text,
    letterSpacing: -0.3,
  },
  headerSub: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLoading: {
    padding: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: theme.colors.textSecondary,
  },
  body: {
    padding: theme.spacing.lg,
    gap: 16,
  },

  // BLOCK 1: Hero & Mindful Strip
  blockOneContainer: {
    gap: 10,
  },
  wealthKeptStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    borderRadius: theme.radius.lg,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  wealthStripLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  wealthIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  wealthTextWrap: {
    flex: 1,
  },
  wealthTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.colors.text,
    fontVariant: ['tabular-nums'],
  },
  wealthSub: {
    fontSize: 11,
    color: '#10B981',
    fontWeight: '600',
    marginTop: 1,
  },
  wealthActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: theme.radius.pill,
    flexShrink: 0,
  },
  wealthActionText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#10B981',
  },

  // BLOCK 2: 3 Equal-width Pulse Bento Tiles
  pulseRow: {
    flexDirection: 'row',
    gap: 10,
  },
  pulseCard: {
    flex: 1,
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.colors.cardBorder,
  },
  pulseIconWrap: {
    width: 28,
    height: 28,
    borderRadius: theme.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  pulseLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.textMuted,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  pulseValue: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.colors.text,
    fontVariant: ['tabular-nums'],
  },

  // Classical Portfolio Snapshot Card
  portfolioSnapshotCard: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
  },
  portfolioTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  portfolioTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  portfolioIconPill: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  portfolioCardLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  portfolioNetWorth: {
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  portfolioActionPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  portfolioActionText: {
    fontSize: 11,
    fontWeight: '700',
  },
  portfolioHairline: {
    height: 1,
    marginVertical: 12,
  },
  portfolioStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  portfolioStatCol: {
    flex: 1,
  },
  portfolioStatLabel: {
    fontSize: 11,
    fontWeight: '500',
    marginBottom: 2,
  },
  portfolioStatVal: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  portfolioStatValGain: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  portfolioVertDivider: {
    width: 1,
    height: 28,
    marginHorizontal: 12,
  },

  // BLOCK 3: Card Blocks & Categories
  cardBlock: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.cardBorder,
  },
  cardBlockHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  cardBlockTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.colors.text,
    letterSpacing: -0.2,
  },
  cardBlockSub: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  cardBlockAction: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  categoryStack: {
    gap: 12,
  },
  catItemWrapper: {
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.divider,
    paddingBottom: 10,
  },
  catItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  catIconPill: {
    width: 32,
    height: 32,
    borderRadius: theme.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    flexShrink: 0,
  },
  catContentWrap: {
    flex: 1,
    marginRight: 8,
  },
  catNameAndAmountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  catNameText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.text,
    flexShrink: 1,
    marginRight: 8,
  },
  catAmountText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.text,
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  catTrackBar: {
    height: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  catTrackFill: {
    height: 5,
    borderRadius: 3,
  },
  catChevron: {
    paddingLeft: 4,
    flexShrink: 0,
  },
  subAccordionBox: {
    marginTop: 10,
    marginLeft: 42,
    paddingLeft: 10,
    borderLeftWidth: 2,
    borderLeftColor: theme.colors.border,
    gap: 8,
  },
  subRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  subRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
    gap: 6,
  },
  subDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  subNameText: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    flexShrink: 1,
  },
  subAmountText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.text,
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  subPercentText: {
    fontSize: 10,
    color: theme.colors.textMuted,
  },
  noSubText: {
    fontSize: 11,
    color: theme.colors.textMuted,
    fontStyle: 'italic',
  },

  // Transactions list
  transactionList: {
    gap: 12,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  txIconBox: {
    width: 34,
    height: 34,
    borderRadius: theme.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    flexShrink: 0,
  },
  txMainInfo: {
    flex: 1,
    marginRight: 10,
  },
  txTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.text,
  },
  txSubtitle: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  txRightCol: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  txAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.colors.text,
    fontVariant: ['tabular-nums'],
  },
  emptyStateBox: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  emptyStateText: {
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  emptyAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.primary,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: theme.radius.pill,
    marginTop: 4,
  },
  emptyAddBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
});
