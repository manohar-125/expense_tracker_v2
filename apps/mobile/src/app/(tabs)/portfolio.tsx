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
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Investment, InvestmentSummary } from '@expense-tracker/shared';
import { AmountText, LedgerCard, theme, useTheme } from '../../theme';
import { useAuth } from '../../context/AuthContext';
import { SignInPromptCard } from '../../components/SignInPromptCard';
import { ServerSyncBanner } from '../../components/ServerSyncBanner';
import {
  CalendarDatePickerModal,
  formatReadableDate,
  toIsoDateString,
} from '../../components/CalendarDatePickerModal';
import { investmentService } from '../../services/investmentService';
import {
  getApiBaseUrl,
  markApiCacheStale,
  parseAmountInput,
  subscribeDataSync,
} from '../../services/api';
import { triggerServerWakeAndSync } from '../../services/syncQueue';
import { formatHoldingDuration, formatInr } from '../../utils/ledger';

const KeyboardAvoidingView = RNKeyboardAvoidingView as any;
const FlatList = RNFlatList as any;
const RefreshControl = RNRefreshControl as any;

const ASSET_CONFIG: Record<string, { icon: any; label: string }> = {
  GOLD: { icon: 'cube-outline', label: 'Gold' },
  STOCK: { icon: 'trending-up-outline', label: 'Stocks' },
  BOND: { icon: 'shield-checkmark-outline', label: 'Bonds' },
  FD: { icon: 'lock-closed-outline', label: 'FD' },
};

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

  const listHeader = (
    <View style={styles.headerStack}>
      <ServerSyncBanner />

      {/* Classical Portfolio Valuation Card */}
      <LedgerCard style={styles.summaryCard}>
        <View style={styles.summaryTopRow}>
          <View style={styles.summaryLeft}>
            <Text style={[styles.eyebrow, { color: colors.textMuted }]}>
              PORTFOLIO VALUATION
            </Text>
            <AmountText amount={totalCurrentValue} size="hero" tone="default" />
          </View>

          <TouchableOpacity
            style={[styles.newBtn, { backgroundColor: colors.brass }]}
            onPress={() => router.push('/(tabs)/add')}
            activeOpacity={0.82}
          >
            <Ionicons name="add" size={16} color={colors.onPrimary} />
            <Text style={[styles.newBtnText, { color: colors.onPrimary }]}>New</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.hairline, { backgroundColor: colors.divider }]} />

        <View style={styles.statsRow}>
          <View style={styles.statCol}>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]} numberOfLines={1}>
              Capital Invested
            </Text>
            <AmountText amount={totalInvested} size="md" />
          </View>

          <View style={[styles.vertDivider, { backgroundColor: colors.divider }]} />

          <View style={styles.statCol}>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]} numberOfLines={1}>
              Unrealized Returns
            </Text>
            <View style={styles.gainRow}>
              <AmountText
                amount={totalGainLoss}
                showSign
                tone={isPositiveGain ? 'savings' : 'expense'}
                size="md"
              />
              <View
                style={[
                  styles.pctBadge,
                  { backgroundColor: isPositiveGain ? colors.savingsLight : colors.outflowLight },
                ]}
              >
                <Text
                  style={[
                    styles.pctText,
                    { color: isPositiveGain ? colors.savingsPrimary : colors.outflow },
                  ]}
                >
                  {isPositiveGain ? '+' : ''}
                  {totalGainLossPercent.toFixed(1)}%
                </Text>
              </View>
            </View>
          </View>
        </View>
      </LedgerCard>

      {/* 2x2 Asset Allocation Filter Grid (Gold, Stocks, Bonds, FD) */}
      <View style={styles.assetGrid}>
        {(['GOLD', 'STOCK', 'BOND', 'FD'] as const).map((type) => {
          const conf = ASSET_CONFIG[type];
          const itemStat = summary?.assetBreakdown.find((b) => b.assetType === type);
          const val = itemStat?.currentValue || 0;
          const isSelected = selectedAssetType === type;

          return (
            <TouchableOpacity
              key={type}
              style={[
                styles.assetTile,
                {
                  backgroundColor: isSelected ? colors.brassLight : colors.card,
                  borderColor: isSelected ? colors.brass : colors.cardBorder,
                },
              ]}
              onPress={() => {
                try {
                  Haptics.selectionAsync();
                } catch {}
                setSelectedAssetType(isSelected ? 'ALL' : type);
              }}
              activeOpacity={0.75}
            >
              <View style={styles.assetTileTop}>
                <View style={styles.assetTitleGroup}>
                  <Ionicons
                    name={conf.icon}
                    size={15}
                    color={isSelected ? colors.brass : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.assetLabel,
                      { color: isSelected ? colors.brass : colors.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {conf.label}
                  </Text>
                </View>
                {itemStat?.count ? (
                  <Text style={[styles.assetCount, { color: colors.textMuted }]}>
                    {itemStat.count}
                  </Text>
                ) : null}
              </View>
              <AmountText amount={val} size="md" tone={isSelected ? 'investment' : 'default'} />
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Search & Date / Custom Range Filter Bar */}
      <LedgerCard style={styles.filterCard}>
        <View style={styles.searchRow}>
          <Ionicons name="search-outline" size={16} color={colors.textMuted} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search platform or plan..."
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={[styles.hairlineTight, { backgroundColor: colors.divider }]} />

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.datePillsRow}>
            {selectedAssetType !== 'ALL' ? (
              <TouchableOpacity
                style={[
                  styles.datePill,
                  { backgroundColor: colors.brassLight, borderColor: colors.brass },
                ]}
                onPress={() => setSelectedAssetType('ALL')}
              >
                <Text style={[styles.datePillText, { color: colors.brass }]}>
                  {ASSET_CONFIG[selectedAssetType]?.label} ✕
                </Text>
              </TouchableOpacity>
            ) : null}

            {(['ALL', '30D', '1Y', 'CUSTOM'] as const).map((df) => {
              const isSel = selectedDateFilter === df;
              const labels: Record<string, string> = {
                ALL: 'All Time',
                '30D': '30 Days',
                '1Y': '1 Year',
                CUSTOM: 'Custom Range',
              };
              return (
                <TouchableOpacity
                  key={df}
                  style={[
                    styles.datePill,
                    {
                      backgroundColor: isSel ? colors.primary : colors.cardElevated,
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
                      { color: isSel ? colors.onPrimary : colors.textSecondary },
                    ]}
                  >
                    {labels[df]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        {selectedDateFilter === 'CUSTOM' ? (
          <View style={styles.customDateRow}>
            <TouchableOpacity
              style={[
                styles.customDateBtn,
                { borderColor: colors.border, backgroundColor: colors.cardElevated },
              ]}
              onPress={() => {
                Keyboard.dismiss();
                setDatePickerField('start');
              }}
              activeOpacity={0.75}
            >
              <Ionicons name="calendar-outline" size={14} color={colors.brass} />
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
            <Text style={[styles.toText, { color: colors.textMuted }]}>to</Text>
            <TouchableOpacity
              style={[
                styles.customDateBtn,
                { borderColor: colors.border, backgroundColor: colors.cardElevated },
              ]}
              onPress={() => {
                Keyboard.dismiss();
                setDatePickerField('end');
              }}
              activeOpacity={0.75}
            >
              <Ionicons name="calendar-outline" size={14} color={colors.brass} />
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
      </LedgerCard>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={investments}
        keyExtractor={(item: Investment) => item.id}
        ListHeaderComponent={listHeader}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        ListEmptyComponent={
          loading || authLoading ? (
            <View style={styles.emptyContainer}>
              <ActivityIndicator size="large" color={colors.primaryInk} />
            </View>
          ) : !isAuthenticated ? (
            <SignInPromptCard
              title="Portfolio Locked"
              subtitle="Sign in from Settings to track your gold, stocks, bonds, and FDs."
            />
          ) : loadError ? (
            <LedgerCard style={styles.emptyCard}>
              <Ionicons name="cloud-offline-outline" size={32} color={colors.danger} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{loadError}</Text>
              <TouchableOpacity
                style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
                onPress={loadData}
              >
                <Text style={[styles.emptyBtnText, { color: colors.onPrimary }]}>Retry</Text>
              </TouchableOpacity>
            </LedgerCard>
          ) : (
            <LedgerCard style={styles.emptyCard}>
              <Ionicons name="bar-chart-outline" size={32} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                No investments match this filter.
              </Text>
              <TouchableOpacity
                style={[styles.emptyBtn, { backgroundColor: colors.brass }]}
                onPress={() => router.push('/(tabs)/add')}
              >
                <Text style={[styles.emptyBtnText, { color: colors.onPrimary }]}>
                  + Record Asset
                </Text>
              </TouchableOpacity>
            </LedgerCard>
          )
        }
        renderItem={({ item }: { item: Investment }) => {
          const invVal = item.investedAmount || 0;
          const curVal = item.currentValue ?? invVal;
          const diff = curVal - invVal;
          const diffPercent = invVal > 0 ? (diff / invVal) * 100 : 0;
          const isProfitable = diff >= 0;
          const holdingDuration = formatHoldingDuration(item.investedDate);
          const iconConf = ASSET_CONFIG[item.assetType] || ASSET_CONFIG.STOCK;

          return (
            <LedgerCard
              style={styles.itemCard}
              onPress={() => handleOpenDetail(item)}
            >
              <View style={styles.itemTopRow}>
                <View
                  style={[
                    styles.assetBadgeBox,
                    { backgroundColor: colors.brassLight, borderColor: colors.borderLight },
                  ]}
                >
                  <Ionicons name={iconConf.icon} size={18} color={colors.brass} />
                </View>

                <View style={styles.rowInfo}>
                  <Text
                    style={[styles.planName, { color: colors.text }]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {item.planName}
                  </Text>
                  <Text
                    style={[styles.platformMeta, { color: colors.textSecondary }]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {item.platformName} · {iconConf.label} · {holdingDuration}
                  </Text>
                </View>

                <View style={styles.rowRight}>
                  <AmountText amount={curVal} size="md" />
                  <Text
                    style={[
                      styles.returnText,
                      { color: isProfitable ? colors.savingsPrimary : colors.outflow },
                    ]}
                    numberOfLines={1}
                  >
                    {isProfitable ? '+' : ''}
                    {diffPercent.toFixed(1)}%
                  </Text>
                </View>
              </View>

              <View style={[styles.itemFooterDivider, { backgroundColor: colors.divider }]} />

              <View style={styles.itemFooterRow}>
                <Text
                  style={[styles.footerMetaText, { color: colors.textSecondary }]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  Invested {formatInr(invVal)}
                  {item.unitLabel ? ` · ${item.unitLabel}` : ''}
                </Text>

                <View style={[styles.holdingPill, { backgroundColor: colors.cardElevated }]}>
                  <Text style={[styles.holdingPillText, { color: colors.textSecondary }]}>
                    Held {holdingDuration}
                  </Text>
                </View>
              </View>
            </LedgerCard>
          );
        }}
      />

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
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View
            style={[
              styles.modalBox,
              { backgroundColor: colors.card, borderColor: colors.cardBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleWrap}>
                <Text
                  style={[styles.modalTitle, { color: colors.text }]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {selectedInv?.planName}
                </Text>
                <Text
                  style={[styles.modalSubtitle, { color: colors.textSecondary }]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {selectedInv?.platformName} · {selectedInv?.assetType}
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
                    {selectedInv?.investedDate
                      ? formatReadableDate(String(selectedInv.investedDate).slice(0, 10))
                      : '—'}
                  </Text>
                </View>

                <View style={styles.modalInfoRow}>
                  <Text style={[styles.modalFieldLabel, { color: colors.textSecondary }]}>
                    Holding Duration
                  </Text>
                  <Text style={[styles.modalFieldValue, { color: colors.text }]}>
                    {selectedInv?.investedDate
                      ? formatHoldingDuration(selectedInv.investedDate)
                      : '—'}
                  </Text>
                </View>

                <View style={styles.modalInfoRow}>
                  <Text style={[styles.modalFieldLabel, { color: colors.textSecondary }]}>
                    Principal Invested
                  </Text>
                  <AmountText amount={selectedInv?.investedAmount || 0} size="sm" />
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

                <View style={styles.editValuationBox}>
                  <Text style={[styles.editValuationLabel, { color: colors.textMuted }]}>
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
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Text style={[styles.saveValuationText, { color: colors.onPrimary }]}>
                    Save Valuation
                  </Text>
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
  listContent: {
    padding: theme.spacing.lg,
    paddingBottom: 36,
    gap: theme.spacing.md,
  },
  headerStack: {
    gap: theme.spacing.md,
  },
  summaryCard: {
    gap: 12,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  summaryLeft: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    flexShrink: 0,
  },
  newBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  hairline: {
    height: 1,
  },
  hairlineTight: {
    height: 1,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  vertDivider: {
    width: 1,
    height: 30,
    marginHorizontal: 12,
  },
  gainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  pctBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  pctText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  assetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  assetTile: {
    width: '48.4%',
    flexGrow: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  assetTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  assetTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  assetLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  assetCount: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  filterCard: {
    padding: 12,
    gap: 10,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 2,
  },
  datePillsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  datePill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9999,
    borderWidth: 1,
  },
  datePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  customDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customDateBtn: {
    flex: 1,
    minWidth: 0,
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
    flexShrink: 1,
  },
  toText: {
    fontSize: 11,
    fontWeight: '600',
  },
  itemCard: {
    padding: 14,
    gap: 10,
  },
  itemTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  assetBadgeBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  planName: {
    fontSize: 14,
    fontWeight: '700',
  },
  platformMeta: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  rowRight: {
    alignItems: 'flex-end',
    flexShrink: 0,
    gap: 2,
  },
  returnText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  itemFooterDivider: {
    height: 1,
  },
  itemFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  footerMetaText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  holdingPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    flexShrink: 0,
  },
  holdingPillText: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
  emptyBtn: {
    marginTop: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
  },
  emptyBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 20, 23, 0.6)',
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
    alignItems: 'flex-start',
    gap: 12,
  },
  modalTitleWrap: {
    flex: 1,
    minWidth: 0,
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
    gap: 12,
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
    gap: 6,
  },
  editValuationLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  valuationInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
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
    fontSize: 13,
    fontWeight: '700',
  },
});
