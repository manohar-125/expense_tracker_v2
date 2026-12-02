import { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList as RNFlatList,
  TouchableOpacity,
  TextInput,
  RefreshControl as RNRefreshControl,
  Modal,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView as RNKeyboardAvoidingView,
  Keyboard,
  ScrollView,
  Platform,
} from 'react-native';

const KeyboardAvoidingView = RNKeyboardAvoidingView as any;
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { SignInPromptCard } from '../../components/SignInPromptCard';
import { ServerSyncBanner } from '../../components/ServerSyncBanner';
import {
  CalendarDatePickerModal,
  formatReadableDate,
  toIsoDateString,
} from '../../components/CalendarDatePickerModal';
import { investmentService } from '../../services/investmentService';
import { getApiBaseUrl, markApiCacheStale, parseAmountInput, subscribeDataSync } from '../../services/api';
import { triggerServerWakeAndSync } from '../../services/syncQueue';
import { Investment, InvestmentSummary } from '@expense-tracker/shared';

const FlatList = RNFlatList as any;
const RefreshControl = RNRefreshControl as any;

const ASSET_ICONS: Record<string, { icon: any; colorKey: string; label: string }> = {
  GOLD: { icon: 'cube', colorKey: 'gold', label: 'Gold' },
  STOCK: { icon: 'trending-up', colorKey: 'stock', label: 'Stocks' },
  BOND: { icon: 'shield-checkmark', colorKey: 'bond', label: 'Bonds' },
  FD: { icon: 'lock-closed', colorKey: 'fd', label: 'FD' },
};

function formatHoldingPeriod(dateStr: string | Date): string {
  const start = new Date(dateStr);
  const now = new Date();
  const diffTime = Math.max(0, now.getTime() - start.getTime());
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 30) {
    return `${diffDays}d`;
  }
  const months = Math.floor(diffDays / 30.4375);
  if (months < 12) {
    const remDays = Math.floor(diffDays % 30.4375);
    return remDays > 0 ? `${months}m ${remDays}d` : `${months}m`;
  }
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  return remMonths > 0 ? `${years}y ${remMonths}m` : `${years}y`;
}

export default function PortfolioScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [summary, setSummary] = useState<InvestmentSummary | null>(null);

  // Filters
  const [selectedAssetType, setSelectedAssetType] = useState<string>('ALL');
  const [selectedDateFilter, setSelectedDateFilter] = useState<'ALL' | '30D' | '1Y' | 'CUSTOM'>('ALL');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [datePickerField, setDatePickerField] = useState<'start' | 'end' | null>(null);
  const [search, setSearch] = useState('');

  // Selected for Details / Edit Modal
  const [selectedInv, setSelectedInv] = useState<Investment | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [newCurrentValue, setNewCurrentValue] = useState('');
  const [updatingValuation, setUpdatingValuation] = useState(false);

  const calculateDateRange = useCallback(() => {
    if (selectedDateFilter === '30D') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      return { startDate: toIsoDateString(d) };
    }
    if (selectedDateFilter === '1Y') {
      const d = new Date();
      d.setFullYear(d.getFullYear() - 1);
      return { startDate: toIsoDateString(d) };
    }
    if (selectedDateFilter === 'CUSTOM' && (customStartDate || customEndDate)) {
      return {
        startDate: customStartDate || undefined,
        endDate: customEndDate || undefined,
      };
    }
    return {};
  }, [selectedDateFilter, customStartDate, customEndDate]);

  const loadData = useCallback(async () => {
    if (authLoading) return;
    if (!isAuthenticated || !user?.id) {
      setInvestments([]);
      setSummary(null);
      setLoadError(null);
      setLoading(false);
      return;
    }
    try {
      setLoadError(null);
      const dateRange = calculateDateRange();
      const [listData, summaryData] = await Promise.all([
        investmentService.getAll({
          assetType: selectedAssetType === 'ALL' ? undefined : selectedAssetType,
          startDate: dateRange.startDate,
          endDate: dateRange.endDate,
          search: search.trim() || undefined,
        }),
        investmentService.getSummary(dateRange),
      ]);
      setInvestments(listData);
      setSummary(summaryData);
    } catch (e: any) {
      setLoadError(e?.message || 'Unable to load portfolio right now.');
    } finally {
      setLoading(false);
    }
  }, [selectedAssetType, calculateDateRange, search, authLoading, isAuthenticated, user?.id]);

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

  const handleOpenDetail = (inv: Investment) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    setSelectedInv(inv);
    setNewCurrentValue(String(inv.currentValue ?? inv.investedAmount));
    setModalVisible(true);
  };

  const handleUpdateValuation = async () => {
    if (!selectedInv) return;
    const val = parseAmountInput(newCurrentValue);
    if (!Number.isFinite(val) || val < 0 || val > 1_000_000_000) {
      Alert.alert('Invalid Valuation', 'Please enter a valid non-negative number.');
      return;
    }
    setUpdatingValuation(true);
    try {
      await investmentService.update(selectedInv.id, {
        currentValue: Math.round((val + Number.EPSILON) * 100) / 100,
      });
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}
      setModalVisible(false);
      await loadData();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to update valuation');
    } finally {
      setUpdatingValuation(false);
    }
  };

  const handleDeleteInvestment = async () => {
    if (!selectedInv) return;
    Alert.alert(
      'Delete Investment',
      `Are you sure you want to remove ${selectedInv.planName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await investmentService.delete(selectedInv.id);
              setModalVisible(false);
              await loadData();
            } catch (e: any) {
              Alert.alert('Error', e.message || 'Could not delete');
            }
          },
        },
      ],
    );
  };

  const totalInvested = summary?.totalInvested || 0;
  const totalCurrentValue = summary?.totalCurrentValue || 0;
  const totalGainLoss = summary?.totalGainLoss || 0;
  const totalGainLossPercent = summary?.totalGainLossPercent || 0;
  const isPositiveGain = totalGainLoss >= 0;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Top Ledger Header Card */}
      <View style={{ paddingHorizontal: 14, paddingTop: 6 }}>
        <ServerSyncBanner />
      </View>
      <View style={[styles.headerCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
        <View style={styles.headerTopRow}>
          <View>
            <Text style={[styles.ledgerLabel, { color: colors.textMuted }]}>
              PORTFOLIO VALUATION
            </Text>
            <Text style={[styles.heroValuation, { color: colors.text }]}>
              ₹{Math.round(totalCurrentValue).toLocaleString('en-IN')}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.addInvestmentBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push('/(tabs)/add')}
            activeOpacity={0.8}
          >
            <Ionicons name="add" size={16} color="#fff" />
            <Text style={styles.addInvestmentText}>New</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.hairlineDivider, { backgroundColor: colors.divider }]} />

        <View style={styles.headerStatsRow}>
          <View style={styles.statCol}>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Capital Invested</Text>
            <Text style={[styles.statValue, { color: colors.text }]}>
              ₹{Math.round(totalInvested).toLocaleString('en-IN')}
            </Text>
          </View>

          <View style={[styles.verticalDivider, { backgroundColor: colors.divider }]} />

          <View style={styles.statCol}>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Unrealized Returns</Text>
            <View style={styles.gainRow}>
              <Text
                style={[
                  styles.statValueGain,
                  { color: isPositiveGain ? colors.success : colors.danger },
                ]}
              >
                {isPositiveGain ? '+' : ''}₹{Math.round(totalGainLoss).toLocaleString('en-IN')}
              </Text>
              <View
                style={[
                  styles.percentBadge,
                  { backgroundColor: isPositiveGain ? colors.successLight : colors.dangerLight },
                ]}
              >
                <Text
                  style={[
                    styles.percentText,
                    { color: isPositiveGain ? colors.success : colors.danger },
                  ]}
                >
                  {isPositiveGain ? '+' : ''}
                  {totalGainLossPercent.toFixed(1)}%
                </Text>
              </View>
            </View>
          </View>
        </View>
      </View>

      {/* Asset Allocation Chips (4 Types) */}
      <View style={styles.allocationRow}>
        {(['GOLD', 'STOCK', 'BOND', 'FD'] as const).map((type) => {
          const conf = ASSET_ICONS[type];
          const itemStat = summary?.assetBreakdown.find((b) => b.assetType === type);
          const val = itemStat?.currentValue || 0;
          const isSelected = selectedAssetType === type;

          return (
            <TouchableOpacity
              key={type}
              style={[
                styles.assetCard,
                {
                  backgroundColor: isSelected ? colors.primaryLight : colors.card,
                  borderColor: isSelected ? colors.primary : colors.cardBorder,
                },
              ]}
              onPress={() => {
                try {
                  Haptics.selectionAsync();
                } catch {}
                setSelectedAssetType(isSelected ? 'ALL' : type);
              }}
              activeOpacity={0.7}
            >
              <View style={styles.assetHeader}>
                <Ionicons
                  name={conf.icon}
                  size={15}
                  color={isSelected ? colors.primary : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.assetName,
                    { color: isSelected ? colors.primary : colors.textSecondary },
                  ]}
                >
                  {conf.label}
                </Text>
              </View>
              <Text style={[styles.assetAmount, { color: colors.text }]} numberOfLines={1}>
                ₹{Math.round(val).toLocaleString('en-IN')}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Filter and Date Row */}
      <View style={[styles.filterBar, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={15} color={colors.textMuted} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search platform, plan..."
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={15} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.dateFilterScroll}>
          {(['ALL', '30D', '1Y', 'CUSTOM'] as const).map((df) => {
            const isSel = selectedDateFilter === df;
            const labels: Record<string, string> = {
              ALL: 'All Time',
              '30D': '30 Days',
              '1Y': '1 Year',
              CUSTOM: 'Custom',
            };
            return (
              <TouchableOpacity
                key={df}
                style={[
                  styles.datePill,
                  {
                    backgroundColor: isSel ? colors.primary : 'transparent',
                    borderColor: isSel ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => {
                  try {
                    Haptics.selectionAsync();
                  } catch {}
                  setSelectedDateFilter(df);
                }}
              >
                <Text
                  style={[
                    styles.datePillText,
                    { color: isSel ? '#ffffff' : colors.textSecondary },
                  ]}
                >
                  {labels[df]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Custom Date Range Calendar Selectors if CUSTOM selected */}
      {selectedDateFilter === 'CUSTOM' ? (
        <View style={[styles.customDateRow, { backgroundColor: colors.cardElevated, borderColor: colors.borderLight }]}>
          <TouchableOpacity
            style={[styles.customDateBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
            onPress={() => {
              Keyboard.dismiss();
              setDatePickerField('start');
            }}
            activeOpacity={0.75}
          >
            <Ionicons name="calendar-outline" size={14} color={colors.accent} />
            <Text
              style={[
                styles.customDateBtnText,
                { color: customStartDate ? colors.text : colors.textMuted },
              ]}
              numberOfLines={1}
            >
              {formatReadableDate(customStartDate, 'Start Date')}
            </Text>
          </TouchableOpacity>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>to</Text>
          <TouchableOpacity
            style={[styles.customDateBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
            onPress={() => {
              Keyboard.dismiss();
              setDatePickerField('end');
            }}
            activeOpacity={0.75}
          >
            <Ionicons name="calendar-outline" size={14} color={colors.accent} />
            <Text
              style={[
                styles.customDateBtnText,
                { color: customEndDate ? colors.text : colors.textMuted },
              ]}
              numberOfLines={1}
            >
              {formatReadableDate(customEndDate, 'End Date')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Investment Ledger List */}
      <FlatList
        data={investments}
        keyExtractor={(item: Investment) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.listContent}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        ListEmptyComponent={
          loading || authLoading ? (
            <View style={styles.emptyContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : !isAuthenticated ? (
            <SignInPromptCard
              title="Portfolio Locked"
              subtitle="Sign in from Settings to track your personal gold, stocks, bonds, and FDs."
            />
          ) : loadError ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="cloud-offline-outline" size={38} color={colors.danger} />
              <Text style={[styles.emptyText, { color: colors.textSecondary, textAlign: 'center' }]}>
                {loadError}
              </Text>
              <TouchableOpacity
                style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
                onPress={loadData}
              >
                <Text style={styles.emptyBtnText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <Ionicons name="bar-chart-outline" size={38} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                No investments found in this filter.
              </Text>
              <TouchableOpacity
                style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
                onPress={() => router.push('/(tabs)/add')}
              >
                <Text style={styles.emptyBtnText}>+ Record First Asset</Text>
              </TouchableOpacity>
            </View>
          )
        }
        renderItem={({ item }: { item: Investment }) => {
          const invVal = item.investedAmount || 0;
          const curVal = item.currentValue ?? invVal;
          const diff = curVal - invVal;
          const diffPercent = invVal > 0 ? (diff / invVal) * 100 : 0;
          const isProfitable = diff >= 0;
          const holdingTime = formatHoldingPeriod(item.investedDate);
          const iconConf = ASSET_ICONS[item.assetType] || ASSET_ICONS.STOCK;

          return (
            <TouchableOpacity
              style={[styles.ledgerRow, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
              onPress={() => handleOpenDetail(item)}
              activeOpacity={0.7}
            >
              {/* Left Column: Asset Badge & Details */}
              <View style={styles.rowLeft}>
                <View
                  style={[
                    styles.assetBadgeBox,
                    { backgroundColor: colors.cardElevated, borderColor: colors.borderLight },
                  ]}
                >
                  <Ionicons name={iconConf.icon} size={18} color={colors.accent} />
                </View>

                <View style={styles.rowInfo}>
                  <Text style={[styles.planName, { color: colors.text }]} numberOfLines={1}>
                    {item.planName}
                  </Text>
                  <View style={styles.subInfoRow}>
                    <Text style={[styles.platformName, { color: colors.textSecondary }]} numberOfLines={1}>
                      {item.platformName}
                    </Text>
                    <Text style={[styles.dotSep, { color: colors.textMuted }]}>•</Text>
                    <View style={[styles.holdingPill, { backgroundColor: colors.cardElevated }]}>
                      <Text style={[styles.holdingPillText, { color: colors.textMuted }]}>
                        {holdingTime}
                      </Text>
                    </View>
                    {item.unitLabel ? (
                      <>
                        <Text style={[styles.dotSep, { color: colors.textMuted }]}>•</Text>
                        <Text style={[styles.unitText, { color: colors.textMuted }]}>
                          {item.unitLabel}
                        </Text>
                      </>
                    ) : null}
                  </View>
                </View>
              </View>

              {/* Right Column: Numbers (Tabular Figures) */}
              <View style={styles.rowRight}>
                <Text style={[styles.currentValueText, { color: colors.text }]}>
                  ₹{Math.round(curVal).toLocaleString('en-IN')}
                </Text>
                <Text
                  style={[
                    styles.returnText,
                    { color: isProfitable ? colors.success : colors.danger },
                  ]}
                >
                  {isProfitable ? '+' : ''}
                  {diffPercent.toFixed(1)}%
                </Text>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {/* Calendar Selector for Custom Date Filter */}
      <CalendarDatePickerModal
        visible={datePickerField !== null}
        value={datePickerField === 'start' ? customStartDate : customEndDate}
        title={datePickerField === 'start' ? 'Select Start Date' : 'Select End Date'}
        allowClear
        onSelect={(iso) => {
          if (datePickerField === 'start') {
            if (iso && customEndDate && iso > customEndDate) {
              Alert.alert('Invalid Date Range', 'Start date cannot be after the end date.');
              return;
            }
            setCustomStartDate(iso);
          } else if (datePickerField === 'end') {
            if (iso && customStartDate && iso < customStartDate) {
              Alert.alert('Invalid Date Range', 'End date cannot be earlier than the start date.');
              return;
            }
            setCustomEndDate(iso);
          }
        }}
        onClose={() => setDatePickerField(null)}
      />

      {/* Valuation Update & Detail Modal */}
      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  {selectedInv?.planName}
                </Text>
                <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>
                  {selectedInv?.platformName} • {selectedInv?.assetType}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={[styles.modalDivider, { backgroundColor: colors.divider }]} />

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={{ maxHeight: 340 }}
            >
              <View style={styles.modalContent}>
                <View style={styles.modalInfoRow}>
                  <Text style={[styles.modalFieldLabel, { color: colors.textSecondary }]}>
                    Invested Date
                  </Text>
                  <Text style={[styles.modalFieldValue, { color: colors.text }]}>
                    {selectedInv?.investedDate ? formatReadableDate(String(selectedInv.investedDate).slice(0, 10)) : ''}
                  </Text>
                </View>

                <View style={styles.modalInfoRow}>
                  <Text style={[styles.modalFieldLabel, { color: colors.textSecondary }]}>
                    Principal Amount
                  </Text>
                  <Text style={[styles.modalFieldValue, { color: colors.text }]}>
                    ₹{Math.round(selectedInv?.investedAmount || 0).toLocaleString('en-IN')}
                  </Text>
                </View>

                {selectedInv?.interestOrRate ? (
                  <View style={styles.modalInfoRow}>
                    <Text style={[styles.modalFieldLabel, { color: colors.textSecondary }]}>
                      Interest / Rate
                    </Text>
                    <Text style={[styles.modalFieldValue, { color: colors.text }]}>
                      {selectedInv.interestOrRate}% p.a.
                    </Text>
                  </View>
                ) : null}

                {selectedInv?.maturityDate ? (
                  <View style={styles.modalInfoRow}>
                    <Text style={[styles.modalFieldLabel, { color: colors.textSecondary }]}>
                      Maturity Date
                    </Text>
                    <Text style={[styles.modalFieldValue, { color: colors.text }]}>
                      {formatReadableDate(String(selectedInv.maturityDate).slice(0, 10))}
                    </Text>
                  </View>
                ) : null}

                {/* Editable Current Valuation */}
                <View style={styles.editValuationBox}>
                  <Text style={[styles.editValuationLabel, { color: colors.textSecondary }]}>
                    UPDATE CURRENT VALUATION (₹)
                  </Text>
                  <TextInput
                    style={[
                      styles.valuationInput,
                      {
                        color: colors.text,
                        backgroundColor: colors.inputBackground,
                        borderColor: colors.inputBorder,
                      },
                    ]}
                    value={newCurrentValue}
                    onChangeText={setNewCurrentValue}
                    keyboardType="numeric"
                  />
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={[styles.deleteBtn, { borderColor: colors.danger }]}
                onPress={handleDeleteInvestment}
              >
                <Ionicons name="trash-outline" size={16} color={colors.danger} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.saveValuationBtn, { backgroundColor: colors.primary }]}
                onPress={handleUpdateValuation}
                disabled={updatingValuation}
              >
                {updatingValuation ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.saveValuationText}>Save Valuation</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerCard: {
    margin: 14,
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ledgerLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 4,
  },
  heroValuation: {
    fontSize: 26,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  addInvestmentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  addInvestmentText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  hairlineDivider: {
    height: 1,
    marginVertical: 12,
  },
  headerStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statCol: {
    flex: 1,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '500',
    marginBottom: 2,
  },
  statValue: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  verticalDivider: {
    width: 1,
    height: 32,
    marginHorizontal: 12,
  },
  gainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statValueGain: {
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  percentBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  percentText: {
    fontSize: 10,
    fontWeight: '700',
  },
  allocationRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    gap: 8,
    marginBottom: 10,
  },
  assetCard: {
    flex: 1,
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  assetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  assetName: {
    fontSize: 11,
    fontWeight: '700',
  },
  assetAmount: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  filterBar: {
    marginHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    padding: 8,
    gap: 8,
    marginBottom: 10,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 2,
  },
  dateFilterScroll: {
    flexDirection: 'row',
    gap: 6,
  },
  datePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  datePillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  customDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 10,
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  customDateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  customDateBtnText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  listContent: {
    paddingHorizontal: 14,
    paddingBottom: 40,
    gap: 8,
  },
  ledgerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  assetBadgeBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowInfo: {
    flex: 1,
  },
  planName: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  subInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  platformName: {
    fontSize: 11,
    fontWeight: '500',
    maxWidth: 90,
  },
  dotSep: {
    fontSize: 10,
  },
  holdingPill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  holdingPillText: {
    fontSize: 10,
    fontWeight: '600',
  },
  unitText: {
    fontSize: 10,
  },
  rowRight: {
    alignItems: 'flex-end',
    flexShrink: 0,
    marginLeft: 8,
  },
  currentValueText: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginBottom: 2,
  },
  returnText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
  },
  emptyBtn: {
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  emptyBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalBox: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  modalSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  modalDivider: {
    height: 1,
    marginVertical: 14,
  },
  modalContent: {
    gap: 10,
  },
  modalInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalFieldLabel: {
    fontSize: 12,
  },
  modalFieldValue: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  editValuationBox: {
    marginTop: 6,
    gap: 4,
  },
  editValuationLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  valuationInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  modalActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  deleteBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveValuationBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveValuationText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
});
