import { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ExpenseSummary, CategoryBreakdown, SubCategoryBreakdown } from '@expense-tracker/shared';
import { AmountText, LedgerCard, SectionHeader, theme, useTheme } from '../theme';
import { MonthScroller } from '../components/MonthScroller';
import { CategoryIcon } from '../components/CategoryIcon';
import { SignInPromptCard } from '../components/SignInPromptCard';
import { toLocalMonthKey } from '../components/CalendarDatePickerModal';
import { useAuth } from '../context/AuthContext';
import { expenseService } from '../features/expenses/expenseService';
import { subscribeDataSync } from '../services/api';
import { formatInr } from '../utils/ledger';

export default function ReportsScreen() {
  const { colors } = useTheme();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const currentMonthKey = toLocalMonthKey();
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [exporting, setExporting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});

  const loadReport = useCallback(async () => {
    if (authLoading) return;
    if (!isAuthenticated || !user?.id) {
      setSummary(null);
      setLoadError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await expenseService.getSummary(selectedMonth);
      setSummary(data);
    } catch (e: any) {
      setLoadError(e?.message || 'Could not load report data.');
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, authLoading, isAuthenticated, user?.id]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  useEffect(() => {
    return subscribeDataSync(() => {
      void loadReport();
    });
  }, [loadReport]);

  const toggleCategory = (catId: string) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    setExpandedCats((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    try {
      await expenseService.shareCsv(selectedMonth);
    } catch (err: any) {
      Alert.alert('Export Error', err.message || 'Could not export CSV');
    } finally {
      setExporting(false);
    }
  };

  const maxDaily =
    summary?.dailyTrend && summary.dailyTrend.length > 0
      ? Math.max(...summary.dailyTrend.map((d) => d.amount), 1)
      : 1;

  const totalSpent = summary?.totalAmount || 0;
  const totalSaved = summary?.savings?.totalSaved || 0;
  const savingsRatio = summary?.savings?.savingsToSpendRatio || 0;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollOuter}
    >
      <MonthScroller
        selectedMonth={selectedMonth}
        onSelectMonth={(month) => setSelectedMonth(month)}
      />

      <View style={styles.content}>
        {loading || authLoading ? (
          <View style={styles.centerLoading}>
            <ActivityIndicator size="large" color={colors.primaryInk} />
          </View>
        ) : !isAuthenticated ? (
          <SignInPromptCard
            title="Reports Locked"
            subtitle="Sign in from Settings to view monthly financial reports and export CSVs."
          />
        ) : loadError && !summary ? (
          <LedgerCard style={styles.errorCard}>
            <Ionicons name="cloud-offline-outline" size={28} color={colors.textMuted} />
            <Text style={[styles.errorText, { color: colors.textSecondary }]}>{loadError}</Text>
            <TouchableOpacity
              style={[styles.exportPill, { backgroundColor: colors.primary }]}
              onPress={loadReport}
            >
              <Text style={[styles.exportPillText, { color: colors.onPrimary }]}>Retry</Text>
            </TouchableOpacity>
          </LedgerCard>
        ) : (
          <>
            <LedgerCard style={styles.heroCard}>
              <View style={styles.heroHeader}>
                <View style={styles.heroTextWrap}>
                  <Text style={[styles.heroLabel, { color: colors.textMuted }]}>
                    TOTAL OUTFLOW · {selectedMonth}
                  </Text>
                  <AmountText amount={totalSpent} size="hero" tone="default" />
                </View>

                <TouchableOpacity
                  style={[styles.exportPill, { backgroundColor: colors.primary }]}
                  onPress={handleExportCsv}
                  disabled={exporting}
                  activeOpacity={0.8}
                >
                  {exporting ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <>
                      <Ionicons name="download-outline" size={14} color={colors.onPrimary} />
                      <Text style={[styles.exportPillText, { color: colors.onPrimary }]}>CSV</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>

              <View style={[styles.heroGrid, { borderTopColor: colors.divider }]}>
                <View style={styles.heroStat}>
                  <Text style={[styles.heroStatLabel, { color: colors.textMuted }]}>ENTRIES</Text>
                  <Text style={[styles.heroStatVal, { color: colors.text }]}>
                    {summary?.count || 0}
                  </Text>
                </View>
                <View style={[styles.heroVertDivider, { backgroundColor: colors.divider }]} />
                <View style={styles.heroStat}>
                  <Text style={[styles.heroStatLabel, { color: colors.textMuted }]}>DAILY AVG</Text>
                  <AmountText amount={summary?.dailyAverage || 0} size="md" />
                </View>
              </View>
            </LedgerCard>

            <LedgerCard variant="savings" style={styles.savingsCard}>
              <View style={[styles.savingsIconWrap, { backgroundColor: colors.card }]}>
                <Ionicons name="sparkles-outline" size={20} color={colors.savingsPrimary} />
              </View>
              <View style={styles.savingsInfo}>
                <Text style={[styles.savingsEyebrow, { color: colors.savingsPrimary }]}>
                  MINDFUL SAVINGS
                </Text>
                <Text style={[styles.savingsVal, { color: colors.text }]} numberOfLines={1}>
                  {formatInr(totalSaved)} Kept · {savingsRatio}% of considered spend
                </Text>
              </View>
            </LedgerCard>

            {summary?.categoryBreakdown && summary.categoryBreakdown.length > 0 ? (
              <LedgerCard style={styles.sectionCard}>
                <SectionHeader title="Category Hierarchy" />

                {summary.categoryBreakdown.map((cat: CategoryBreakdown, idx: number) => {
                  const isExpanded = !!expandedCats[cat.id];
                  const isLast = idx === summary.categoryBreakdown.length - 1;
                  return (
                    <View
                      key={cat.id}
                      style={[
                        styles.catContainer,
                        !isLast && { borderBottomWidth: 1, borderBottomColor: colors.divider },
                      ]}
                    >
                      <TouchableOpacity
                        style={styles.catHeader}
                        onPress={() => toggleCategory(cat.id)}
                        activeOpacity={0.72}
                      >
                        <CategoryIcon categoryName={cat.name} iconOverride={cat.icon} size={34} />

                        <View style={styles.catDetails}>
                          <View style={styles.catTopRow}>
                            <Text
                              style={[styles.catName, { color: colors.text }]}
                              numberOfLines={1}
                              ellipsizeMode="tail"
                            >
                              {cat.name}
                            </Text>
                            <AmountText amount={cat.amount} size="sm" />
                          </View>

                          <View style={[styles.trackBg, { backgroundColor: colors.cardElevated }]}>
                            <View
                              style={[
                                styles.trackFill,
                                {
                                  width: `${Math.min(100, Math.max(3, cat.percentage))}%` as any,
                                  backgroundColor: colors.primaryInk,
                                },
                              ]}
                            />
                          </View>
                          <Text style={[styles.catPercentMeta, { color: colors.textMuted }]}>
                            {cat.percentage}% · {cat.count} entries
                          </Text>
                        </View>

                        <Ionicons
                          name={isExpanded ? 'chevron-up' : 'chevron-down'}
                          size={16}
                          color={colors.textMuted}
                          style={{ marginLeft: 6 }}
                        />
                      </TouchableOpacity>

                      {isExpanded ? (
                        <View style={[styles.subAccordion, { borderLeftColor: colors.border }]}>
                          {cat.subCategories && cat.subCategories.length > 0 ? (
                            cat.subCategories.map((sub: SubCategoryBreakdown) => (
                              <View key={sub.id} style={styles.subRow}>
                                <Text
                                  style={[styles.subName, { color: colors.textSecondary }]}
                                  numberOfLines={1}
                                  ellipsizeMode="tail"
                                >
                                  {sub.name}
                                </Text>
                                <View style={styles.subRight}>
                                  <AmountText amount={sub.amount} size="xs" />
                                  <Text style={[styles.subPct, { color: colors.textMuted }]}>
                                    {sub.percentage}%
                                  </Text>
                                </View>
                              </View>
                            ))
                          ) : (
                            <Text style={[styles.noSubMsg, { color: colors.textMuted }]}>General</Text>
                          )}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </LedgerCard>
            ) : null}

            {summary?.dailyTrend && summary.dailyTrend.length > 0 ? (
              <LedgerCard style={styles.sectionCard}>
                <SectionHeader
                  title="Daily Outflow Trend"
                  right={
                    <Text style={[styles.trendCount, { color: colors.textMuted }]}>
                      {summary.dailyTrend.length} days
                    </Text>
                  }
                />

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chartContainer}
                >
                  {summary.dailyTrend.map((d) => {
                    const barHeight = Math.max(8, Math.round((d.amount / maxDaily) * 100));
                    return (
                      <View key={d.date} style={styles.barCol}>
                        <Text style={[styles.barAmount, { color: colors.textMuted }]} numberOfLines={1}>
                          {d.amount > 999 ? `${Math.round(d.amount / 1000)}k` : Math.round(d.amount)}
                        </Text>
                        <View style={[styles.barTrack, { backgroundColor: colors.cardElevated }]}>
                          <View
                            style={[
                              styles.barFill,
                              { height: barHeight, backgroundColor: colors.primaryInk },
                            ]}
                          />
                        </View>
                        <Text style={[styles.barDay, { color: colors.textSecondary }]}>
                          {d.dayNum}
                        </Text>
                      </View>
                    );
                  })}
                </ScrollView>
              </LedgerCard>
            ) : null}

            {summary?.byPaymentMethod && Object.keys(summary.byPaymentMethod).length > 0 ? (
              <LedgerCard style={styles.sectionCard}>
                <SectionHeader title="Payment Channels" />

                <View style={styles.payList}>
                  {Object.entries(summary.byPaymentMethod).map(([method, amt]) => {
                    const pct = totalSpent > 0 ? Math.round((amt / totalSpent) * 100) : 0;
                    return (
                      <View key={method} style={styles.payRow}>
                        <Text
                          style={[styles.payMethodName, { color: colors.text }]}
                          numberOfLines={1}
                          ellipsizeMode="tail"
                        >
                          {method}
                        </Text>
                        <View style={styles.payRight}>
                          <AmountText amount={amt} size="sm" />
                          <Text style={[styles.payPct, { color: colors.textMuted }]}>{pct}%</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </LedgerCard>
            ) : null}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollOuter: {
    paddingBottom: 40,
  },
  content: {
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  centerLoading: {
    padding: 60,
    alignItems: 'center',
  },
  errorCard: {
    alignItems: 'center',
    gap: 10,
  },
  errorText: {
    fontSize: 13,
    textAlign: 'center',
  },
  heroCard: {
    gap: 14,
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  heroTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  heroLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  exportPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 9999,
    paddingVertical: 7,
    paddingHorizontal: 12,
    gap: 4,
    flexShrink: 0,
  },
  exportPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  heroGrid: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 12,
    alignItems: 'center',
  },
  heroStat: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 3,
  },
  heroVertDivider: {
    width: 1,
    height: 28,
  },
  heroStatLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  heroStatVal: {
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  savingsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  savingsIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  savingsInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  savingsEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  savingsVal: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  sectionCard: {
    gap: 10,
  },
  catContainer: {
    paddingVertical: 10,
  },
  catHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  catDetails: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  catTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  catName: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: '700',
  },
  trackBg: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  trackFill: {
    height: 4,
    borderRadius: 2,
  },
  catPercentMeta: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  subAccordion: {
    marginTop: 10,
    marginLeft: 44,
    paddingLeft: 10,
    borderLeftWidth: 1,
    gap: 6,
  },
  subRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  noSubMsg: {
    fontSize: 11,
    fontStyle: 'italic',
  },
  trendCount: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  chartContainer: {
    paddingVertical: 6,
    gap: 12,
    alignItems: 'flex-end',
  },
  barCol: {
    alignItems: 'center',
    width: 30,
  },
  barAmount: {
    fontSize: 9,
    marginBottom: 4,
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 96,
    width: 12,
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: 12,
    borderRadius: 6,
  },
  barDay: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 5,
    fontVariant: ['tabular-nums'],
  },
  payList: {
    gap: 8,
  },
  payRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  payMethodName: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: '600',
  },
  payRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  payPct: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    width: 32,
    textAlign: 'right',
  },
});
