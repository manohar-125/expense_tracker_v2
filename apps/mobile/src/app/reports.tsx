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
import { MonthScroller } from '../components/MonthScroller';
import { SignInPromptCard } from '../components/SignInPromptCard';
import { toLocalMonthKey } from '../components/CalendarDatePickerModal';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { theme } from '../theme/colors';
import { expenseService } from '../features/expenses/expenseService';
import { subscribeDataSync } from '../services/api';
import { ExpenseSummary, CategoryBreakdown, SubCategoryBreakdown } from '@expense-tracker/shared';

export default function ReportsScreen() {
  const { colors } = useTheme();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const currentMonthKey = toLocalMonthKey();
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [exporting, setExporting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Accordion state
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
    } catch { }
    setExpandedCats((prev) => ({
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
      contentContainerStyle={styles.content}
    >
      <MonthScroller
        selectedMonth={selectedMonth}
        onSelectMonth={(month) => setSelectedMonth(month)}
      />

      {loading || authLoading ? (
        <View style={styles.centerLoading}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
            Generating analytics...
          </Text>
        </View>
      ) : !isAuthenticated ? (
        <SignInPromptCard
          title="Reports Locked"
          subtitle="Sign in from Settings to view your monthly financial reports and export CSVs."
        />
      ) : loadError && !summary ? (
        <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.cardBorder, alignItems: 'center', gap: 10 }]}>
          <Ionicons name="cloud-offline-outline" size={28} color={colors.textMuted} />
          <Text style={[styles.sectionSubtitle, { color: colors.textSecondary, textAlign: 'center' }]}>
            {loadError}
          </Text>
          <TouchableOpacity
            style={[styles.exportPill, { backgroundColor: colors.primary }]}
            onPress={loadReport}
          >
            <Text style={styles.exportPillText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          {/* Headline Overview Card */}
          <View style={[styles.heroCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <View style={styles.heroHeader}>
              <View style={styles.heroTextWrap}>
                <Text style={[styles.heroLabel, { color: colors.textMuted }]}>
                  Total Outflow ({selectedMonth})
                </Text>
                <Text
                  style={[styles.heroAmount, { color: colors.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                >
                  ₹{Math.round(totalSpent).toLocaleString('en-IN')}
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.exportPill, { backgroundColor: colors.primary }]}
                onPress={handleExportCsv}
                disabled={exporting}
                activeOpacity={0.8}
              >
                {exporting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <>
                    <Ionicons name="download" size={13} color="#ffffff" />
                    <Text style={styles.exportPillText}>CSV</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            <View style={[styles.heroGrid, { borderTopColor: colors.divider }]}>
              <View style={styles.heroStat}>
                <Text style={[styles.heroStatLabel, { color: colors.textMuted }]}>Entries</Text>
                <Text style={[styles.heroStatVal, { color: colors.text }]}>
                  {summary?.count || 0}
                </Text>
              </View>
              <View style={styles.heroStat}>
                <Text style={[styles.heroStatLabel, { color: colors.textMuted }]}>Daily Avg</Text>
                <Text style={[styles.heroStatVal, { color: colors.text }]}>
                  ₹{Math.round(summary?.dailyAverage || 0).toLocaleString('en-IN')}
                </Text>
              </View>
            </View>
          </View>

          {/* Mindful Savings Insight Card */}
          <View
            style={[
              styles.savingsHeroCard,
              { backgroundColor: colors.successLight, borderColor: colors.cardBorder },
            ]}
          >
            <View style={[styles.savingsHeroIconWrap, { backgroundColor: colors.savingsGoldLight }]}>
              <Ionicons name="trophy" size={20} color={colors.savingsGold} />
            </View>
            <View style={styles.savingsHeroInfo}>
              <Text style={[styles.savingsHeroTitle, { color: colors.success }]}>
                Mindful Self-Control Score
              </Text>
              <Text style={[styles.savingsHeroAmount, { color: colors.text }]}>
                ₹{Math.round(totalSaved).toLocaleString('en-IN')} Resisted
              </Text>
              <Text style={[styles.savingsHeroSubtitle, { color: colors.textSecondary }]}>
                {savingsRatio}% of potential spend was preserved in savings!
              </Text>
            </View>
          </View>

          {/* Drill-Down Two-Tier Category Breakdown */}
          {Boolean(summary?.categoryBreakdown && summary.categoryBreakdown.length > 0) ? (
            <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>
                    Category Hierarchy Drill-Down
                  </Text>
                  <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>
                    Tap any category to view its sub-category spend
                  </Text>
                </View>
                <Ionicons name="git-branch-outline" size={18} color={colors.primary} />
              </View>

              {summary!.categoryBreakdown.map((cat: CategoryBreakdown) => {
                const isExpanded = !!expandedCats[cat.id];
                const catColor = cat.color || colors.accent;
                return (
                  <View
                    key={cat.id}
                    style={[styles.catAccordionContainer, { borderBottomColor: colors.divider }]}
                  >
                    <TouchableOpacity
                      style={styles.catCardHeader}
                      onPress={() => toggleCategory(cat.id)}
                      activeOpacity={0.7}
                    >
                      <View style={[styles.catIconWrap, { backgroundColor: colors.primaryLight }]}>
                        <Ionicons
                          name={(cat.icon as any) || 'folder'}
                          size={18}
                          color={catColor}
                        />
                      </View>

                      <View style={styles.catDetails}>
                        <View style={styles.catTopRow}>
                          <Text style={[styles.catName, { color: colors.text }]} numberOfLines={1}>
                            {cat.name}
                          </Text>
                          <Text style={[styles.catAmount, { color: colors.text }]} numberOfLines={1}>
                            ₹{Math.round(cat.amount).toLocaleString('en-IN')}
                          </Text>
                        </View>

                        <View style={[styles.trackBg, { backgroundColor: colors.borderLight }]}>
                          <View
                            style={[
                              styles.trackFill,
                              {
                                width: `${Math.min(100, Math.max(3, cat.percentage))}%` as any,
                                backgroundColor: catColor,
                              },
                            ]}
                          />
                        </View>
                        <Text style={[styles.catPercentMeta, { color: colors.textMuted }]}>
                          {cat.percentage}% of month • {cat.count} txns
                        </Text>
                      </View>

                      <Ionicons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={16}
                        color={colors.textMuted}
                        style={{ marginLeft: 6 }}
                      />
                    </TouchableOpacity>

                    {/* Subcategories Accordion Content */}
                    {Boolean(isExpanded) ? (
                      <View style={[styles.subCategoryAccordion, { borderLeftColor: colors.border }]}>
                        <Text style={[styles.subAccordionHeader, { color: colors.textMuted }]}>
                          Sub-Categories in {cat.name}
                        </Text>
                        {cat.subCategories && cat.subCategories.length > 0 ? (
                          cat.subCategories.map((sub: SubCategoryBreakdown) => (
                            <View key={sub.id} style={styles.subAccordionRow}>
                              <View style={styles.subRowLeft}>
                                <View style={[styles.subPillDot, { backgroundColor: catColor }]} />
                                <Text style={[styles.subRowName, { color: colors.textSecondary }]} numberOfLines={1}>
                                  {sub.name}
                                </Text>
                              </View>
                              <View style={styles.subRowRight}>
                                <Text style={[styles.subRowAmount, { color: colors.text }]} numberOfLines={1}>
                                  ₹{Math.round(sub.amount).toLocaleString('en-IN')}
                                </Text>
                                <Text style={[styles.subRowPercent, { color: colors.textMuted }]}>
                                  {sub.percentage}%
                                </Text>
                              </View>
                            </View>
                          ))
                        ) : (
                          <Text style={[styles.noSubMsg, { color: colors.textMuted }]}>
                            Logged under General
                          </Text>
                        )}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null}

          {/* Daily Spending Trend (Micro Bar Chart) */}
          {Boolean(summary?.dailyTrend && summary.dailyTrend.length > 0) ? (
            <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>Daily Spending Trend</Text>
                  <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>
                    {summary!.dailyTrend.length} active spending days
                  </Text>
                </View>
                <Ionicons name="bar-chart-outline" size={18} color={colors.primary} />
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chartContainer}
              >
                {summary!.dailyTrend.map((d) => {
                  const barHeight = Math.max(8, Math.round((d.amount / maxDaily) * 100));
                  return (
                    <View key={d.date} style={styles.barCol}>
                      <Text style={[styles.barAmount, { color: colors.textMuted }]} numberOfLines={1}>
                        ₹{d.amount > 999 ? `${Math.round(d.amount / 1000)}k` : Math.round(d.amount)}
                      </Text>
                      <View style={[styles.barTrack, { backgroundColor: colors.borderLight }]}>
                        <View style={[styles.barFill, { height: barHeight, backgroundColor: colors.primary }]} />
                      </View>
                      <Text style={[styles.barDay, { color: colors.textSecondary }]}>{d.dayNum}</Text>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* Payment Method Breakdown */}
          {Boolean(summary?.byPaymentMethod && Object.keys(summary.byPaymentMethod).length > 0) ? (
            <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Payment Channels</Text>
              </View>

              <View style={styles.payList}>
                {Object.entries(summary!.byPaymentMethod).map(([method, amt]) => {
                  const pct = totalSpent > 0 ? Math.round((amt / totalSpent) * 100) : 0;
                  return (
                    <View key={method} style={styles.payRow}>
                      <View style={styles.payLeft}>
                        <Ionicons
                          name={
                            method.includes('UPI')
                              ? 'phone-portrait-outline'
                              : method.includes('Card')
                                ? 'card-outline'
                                : 'cash-outline'
                          }
                          size={16}
                          color={colors.primary}
                        />
                        <Text style={[styles.payMethodName, { color: colors.text }]} numberOfLines={1}>
                          {method}
                        </Text>
                      </View>

                      <View style={styles.payRight}>
                        <Text style={[styles.payAmount, { color: colors.text }]} numberOfLines={1}>
                          ₹{Math.round(amt).toLocaleString('en-IN')}
                        </Text>
                        <Text style={[styles.payPct, { color: colors.textMuted }]}>{pct}%</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: theme.spacing.lg,
    paddingBottom: 40,
    gap: 14,
  },
  centerLoading: {
    padding: 60,
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 13,
    marginTop: 12,
  },
  heroCard: {
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    borderWidth: 1,
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroTextWrap: {
    flex: 1,
    marginRight: 10,
  },
  heroLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  heroAmount: {
    fontSize: 26,
    fontWeight: '900',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  exportPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: theme.radius.pill,
    paddingVertical: 6,
    paddingHorizontal: 12,
    gap: 4,
  },
  exportPillText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  heroGrid: {
    flexDirection: 'row',
    borderTopWidth: 1,
    marginTop: 16,
    paddingTop: 14,
  },
  heroStat: {
    flex: 1,
    alignItems: 'center',
  },
  heroStatLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  heroStatVal: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  savingsHeroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    gap: 12,
  },
  savingsHeroIconWrap: {
    width: 38,
    height: 38,
    borderRadius: theme.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  savingsHeroInfo: {
    flex: 1,
  },
  savingsHeroTitle: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  savingsHeroAmount: {
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  savingsHeroSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  sectionCard: {
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    borderWidth: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  sectionSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  catAccordionContainer: {
    borderBottomWidth: 1,
    paddingBottom: 10,
    marginBottom: 10,
  },
  catCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  catIconWrap: {
    width: 32,
    height: 32,
    borderRadius: theme.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    flexShrink: 0,
  },
  catDetails: {
    flex: 1,
  },
  catTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  catName: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  catAmount: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
    marginLeft: 8,
  },
  trackBg: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  trackFill: {
    height: 5,
    borderRadius: 3,
  },
  catPercentMeta: {
    fontSize: 10,
    marginTop: 4,
  },
  subCategoryAccordion: {
    marginTop: 10,
    marginLeft: 42,
    paddingLeft: 10,
    borderLeftWidth: 2,
    gap: 8,
  },
  subAccordionHeader: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  subAccordionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  subRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    marginRight: 8,
  },
  subPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  subRowName: {
    fontSize: 12,
    flexShrink: 1,
  },
  subRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  subRowAmount: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  subRowPercent: {
    fontSize: 10,
  },
  noSubMsg: {
    fontSize: 11,
    fontStyle: 'italic',
  },
  chartContainer: {
    paddingVertical: 10,
    gap: 12,
    alignItems: 'flex-end',
  },
  barCol: {
    alignItems: 'center',
    width: 32,
  },
  barAmount: {
    fontSize: 9,
    marginBottom: 4,
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 100,
    width: 14,
    borderRadius: 7,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: 14,
    borderRadius: 7,
  },
  barDay: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 6,
  },
  payList: {
    gap: 10,
  },
  payRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  payLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 8,
  },
  payMethodName: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  payRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  payAmount: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  payPct: {
    fontSize: 11,
  },
});
