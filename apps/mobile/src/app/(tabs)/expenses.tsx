import { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList as RNFlatList,
  TextInput,
  TouchableOpacity,
  RefreshControl as RNRefreshControl,
  ScrollView,
  Platform,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Category, SavedEntry } from '@expense-tracker/shared';
import { AmountText, LedgerCard, theme, useTheme } from '../../theme';
import { expenseService, ExpenseItem } from '../../features/expenses/expenseService';
import { savingsService } from '../../services/savingsService';
import { categoryService } from '../../services/categoryService';
import { MonthScroller } from '../../components/MonthScroller';
import { toLocalMonthKey } from '../../components/CalendarDatePickerModal';
import { CategoryIcon } from '../../components/CategoryIcon';
import { SignInPromptCard } from '../../components/SignInPromptCard';
import { ServerSyncBanner } from '../../components/ServerSyncBanner';
import { useAuth } from '../../context/AuthContext';
import { getApiBaseUrl, markApiCacheStale, subscribeDataSync } from '../../services/api';
import { triggerServerWakeAndSync } from '../../services/syncQueue';
import { extractGstFromNotes, formatInr } from '../../utils/ledger';

const FlatList = RNFlatList as any;
const RefreshControl = RNRefreshControl as any;

export default function ExpensesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const currentMonthKey = toLocalMonthKey();
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);

  // Activity Tab: 'expenses' | 'saved' | 'all'
  const [activeTab, setActiveTab] = useState<'expenses' | 'saved' | 'all'>('expenses');

  // Filters
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedSubCategoryId, setSelectedSubCategoryId] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [savings, setSavings] = useState<SavedEntry[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadCategories = useCallback(() => {
    if (!isAuthenticated || !user?.id) {
      setCategories([]);
      setSelectedCategoryId('all');
      setSelectedSubCategoryId('all');
      return;
    }
    categoryService
      .getAll()
      .then((cats) => {
        setCategories(cats);
        setSelectedCategoryId((prevCat) => {
          if (prevCat === 'all' || cats.some((c) => c.id === prevCat)) return prevCat;
          setSelectedSubCategoryId('all');
          return 'all';
        });
      })
      .catch(() => {});
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const loadData = useCallback(async () => {
    if (authLoading) return;
    if (!isAuthenticated || !user?.id) {
      setExpenses([]);
      setSavings([]);
      setLoadError(null);
      return;
    }
    try {
      setLoadError(null);
      const [expData, savData] = await Promise.all([
        expenseService.getAll({
          month: selectedMonth,
          categoryId: selectedCategoryId === 'all' ? undefined : selectedCategoryId,
          subCategoryId: selectedSubCategoryId === 'all' ? undefined : selectedSubCategoryId,
          search: debouncedSearch.trim() || undefined,
        }),
        savingsService.getAll(selectedMonth),
      ]);
      setExpenses(expData);
      setSavings(savData);
    } catch (e: any) {
      setLoadError(e?.message || 'Unable to load ledger entries right now.');
    }
  }, [
    selectedMonth,
    selectedCategoryId,
    selectedSubCategoryId,
    debouncedSearch,
    authLoading,
    isAuthenticated,
    user?.id,
  ]);

  const handleDeleteSavedEntry = (id: string, title: string) => {
    const performDelete = async () => {
      try {
        await savingsService.delete(id);
        try {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch {}
        await loadData();
      } catch (e: any) {
        Alert.alert('Delete Failed', e?.message || 'Could not remove saved entry.');
      }
    };

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Delete "${title}"?`)) {
        void performDelete();
      }
      return;
    }

    Alert.alert('Delete Mindful Save', `Remove "${title}" from your ledger?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void performDelete() },
    ]);
  };

  useFocusEffect(
    useCallback(() => {
      loadCategories();
      loadData();
    }, [loadCategories, loadData]),
  );

  useEffect(() => {
    return subscribeDataSync(() => {
      loadCategories();
      void loadData();
    });
  }, [loadCategories, loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    markApiCacheStale();
    await triggerServerWakeAndSync(getApiBaseUrl, undefined, true);
    loadCategories();
    await loadData();
    setRefreshing(false);
  };

  const handleSelectCategory = (catId: string) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    setSelectedCategoryId(catId);
    setSelectedSubCategoryId('all');
  };

  const handleSelectSubCategory = (subId: string) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    setSelectedSubCategoryId(subId);
  };

  const activeCategory = categories.find((c) => c.id === selectedCategoryId);
  const subCategories = activeCategory?.subCategories || [];

  const totalFilteredSpent = expenses.reduce((sum, item) => sum + item.amount, 0);
  const totalFilteredSaved = savings.reduce((sum, item) => sum + item.amount, 0);

  const combinedList = [
    ...expenses.map((e) => ({
      itemType: 'expense' as const,
      id: e.id,
      date: e.expenseDate,
      amount: e.amount,
      title: e.description || e.categoryName || 'Expense',
      categoryName: e.categoryName,
      categoryIcon: e.categoryIcon,
      subCategoryName: e.subCategoryName,
      vendorName: e.vendorName,
      paymentMethod: e.paymentMethod,
      billNumber: e.billNumber,
      notes: e.notes,
    })),
    ...savings.map((s) => ({
      itemType: 'saved' as const,
      id: s.id,
      date:
        typeof s.savedAt === 'string'
          ? s.savedAt.slice(0, 10)
          : new Date(s.savedAt).toISOString().slice(0, 10),
      amount: s.amount,
      title: s.title,
      categoryName: s.category?.name || 'Mindful Win',
      categoryIcon: undefined,
      subCategoryName: s.subCategory?.name,
      vendorName: s.temptationSource,
      paymentMethod: 'Saved ✨',
      billNumber: null,
      notes: s.notes,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <MonthScroller
        selectedMonth={selectedMonth}
        onSelectMonth={(month) => setSelectedMonth(month)}
      />

      {/* Mode Switcher Tabs */}
      <View style={styles.tabContainer}>
        <View
          style={[
            styles.tabTrack,
            { backgroundColor: colors.card, borderColor: colors.cardBorder },
          ]}
        >
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'expenses' && { backgroundColor: colors.outflow }]}
            onPress={() => {
              try {
                Haptics.selectionAsync();
              } catch {}
              setActiveTab('expenses');
            }}
          >
            <Text
              style={[
                styles.tabBtnText,
                { color: activeTab === 'expenses' ? colors.onPrimary : colors.textSecondary },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              Outflows ({expenses.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeTab === 'saved' && { backgroundColor: colors.savingsPrimary },
            ]}
            onPress={() => {
              try {
                Haptics.selectionAsync();
              } catch {}
              setActiveTab('saved');
            }}
          >
            <Text
              style={[
                styles.tabBtnText,
                { color: activeTab === 'saved' ? colors.onPrimary : colors.textSecondary },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              Saved ✨ ({savings.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'all' && { backgroundColor: colors.primary }]}
            onPress={() => {
              try {
                Haptics.selectionAsync();
              } catch {}
              setActiveTab('all');
            }}
          >
            <Text
              style={[
                styles.tabBtnText,
                { color: activeTab === 'all' ? colors.onPrimary : colors.textSecondary },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              All Flow
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Search Bar */}
      <View
        style={[
          styles.searchBar,
          { backgroundColor: colors.card, borderBottomColor: colors.cardBorder },
        ]}
      >
        <Ionicons name="search-outline" size={16} color={colors.textMuted} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Search merchant, notes, invoice #..."
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={loadData}
          returnKeyType="search"
        />
        {search.length > 0 ? (
          <TouchableOpacity
            onPress={() => {
              setSearch('');
              loadData();
            }}
          >
            <Ionicons name="close-circle" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* High-Level Category Filter Pills */}
      <View
        style={[
          styles.categoryFilterContainer,
          { backgroundColor: colors.background, borderBottomColor: colors.cardBorder },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
        >
          <TouchableOpacity
            style={[
              styles.filterPill,
              { backgroundColor: colors.card, borderColor: colors.cardBorder },
              selectedCategoryId === 'all' && {
                backgroundColor: colors.primary,
                borderColor: colors.primary,
              },
            ]}
            onPress={() => handleSelectCategory('all')}
          >
            <Text
              style={[
                styles.filterPillText,
                {
                  color:
                    selectedCategoryId === 'all' ? colors.onPrimary : colors.textSecondary,
                },
              ]}
            >
              All
            </Text>
          </TouchableOpacity>

          {categories.map((c) => {
            const isSelected = selectedCategoryId === c.id;
            return (
              <TouchableOpacity
                key={c.id}
                style={[
                  styles.filterPill,
                  { backgroundColor: colors.card, borderColor: colors.cardBorder },
                  isSelected && { backgroundColor: colors.primary, borderColor: colors.primary },
                ]}
                onPress={() => handleSelectCategory(isSelected ? 'all' : c.id)}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    { color: isSelected ? colors.onPrimary : colors.textSecondary },
                  ]}
                >
                  {c.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Low-Level Sub-Category Pills */}
      {Boolean(selectedCategoryId !== 'all' && subCategories.length > 0) ? (
        <View
          style={[
            styles.subCategoryFilterContainer,
            { backgroundColor: colors.background, borderBottomColor: colors.cardBorder },
          ]}
        >
          <Text style={[styles.subFilterPrefix, { color: colors.textMuted }]}>SUB</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.subFilterScroll}
          >
            <TouchableOpacity
              style={[
                styles.subFilterPill,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
                selectedSubCategoryId === 'all' && {
                  backgroundColor: colors.primary,
                  borderColor: colors.primary,
                },
              ]}
              onPress={() => handleSelectSubCategory('all')}
            >
              <Text
                style={[
                  styles.subFilterPillText,
                  {
                    color:
                      selectedSubCategoryId === 'all'
                        ? colors.onPrimary
                        : colors.textSecondary,
                  },
                ]}
              >
                All
              </Text>
            </TouchableOpacity>

            {subCategories.map((sub) => {
              const isSelected = selectedSubCategoryId === sub.id;
              return (
                <TouchableOpacity
                  key={sub.id}
                  style={[
                    styles.subFilterPill,
                    { backgroundColor: colors.card, borderColor: colors.cardBorder },
                    isSelected && {
                      backgroundColor: colors.primary,
                      borderColor: colors.primary,
                    },
                  ]}
                  onPress={() => handleSelectSubCategory(isSelected ? 'all' : sub.id)}
                >
                  <Text
                    style={[
                      styles.subFilterPillText,
                      { color: isSelected ? colors.onPrimary : colors.textSecondary },
                    ]}
                  >
                    {sub.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Summary Strip */}
      <View
        style={[
          styles.summaryRow,
          { backgroundColor: colors.card, borderBottomColor: colors.cardBorder },
        ]}
      >
        <View style={styles.summaryKpi}>
          <Text style={[styles.summaryLabel, { color: colors.textMuted }]} numberOfLines={1}>
            OUTFLOWS
          </Text>
          <AmountText amount={totalFilteredSpent} tone="expense" size="md" />
        </View>

        <View style={[styles.summaryDivider, { backgroundColor: colors.divider }]} />

        <View style={styles.summaryKpi}>
          <Text style={[styles.summaryLabel, { color: colors.textMuted }]} numberOfLines={1}>
            SAVED
          </Text>
          <AmountText amount={totalFilteredSaved} tone="savings" size="md" />
        </View>
      </View>

      <View style={styles.bannerWrap}>
        <ServerSyncBanner />
      </View>

      {!authLoading && !isAuthenticated ? (
        <View style={styles.authGateWrap}>
          <SignInPromptCard
            title="Ledger Locked"
            subtitle="Sign in from Settings to view your private expenses and mindful savings."
          />
        </View>
      ) : null}

      {isAuthenticated && loadError ? (
        <View
          style={[
            styles.errorBanner,
            { backgroundColor: colors.dangerLight, borderColor: colors.danger },
          ]}
        >
          <Text style={[styles.errorBannerText, { color: colors.danger }]} numberOfLines={2}>
            {loadError}
          </Text>
          <TouchableOpacity
            style={[styles.retryBtn, { backgroundColor: colors.danger }]}
            onPress={loadData}
          >
            <Text style={[styles.retryBtnText, { color: colors.onPrimary }]}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {activeTab === 'expenses' && (authLoading || isAuthenticated) ? (
        <FlatList
          data={expenses}
          keyExtractor={(item: ExpenseItem) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={styles.listContent}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          ListEmptyComponent={
            <LedgerCard style={styles.emptyCard}>
              <Ionicons name="receipt-outline" size={30} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                No matching expenses found.
              </Text>
              <TouchableOpacity
                style={[styles.addBtn, { backgroundColor: colors.primary }]}
                onPress={() => router.push('/(tabs)/add')}
              >
                <Text style={[styles.addBtnText, { color: colors.onPrimary }]}>+ Log Expense</Text>
              </TouchableOpacity>
            </LedgerCard>
          }
          renderItem={({ item }: { item: ExpenseItem }) => {
            const { gst } = extractGstFromNotes(item.notes);
            return (
              <LedgerCard
                style={styles.entryCard}
                onPress={() => router.push(`/expense/${item.id}`)}
              >
                <CategoryIcon
                  categoryName={item.categoryName}
                  iconOverride={item.categoryIcon}
                  size={36}
                />

                <View style={styles.cardDetails}>
                  <Text
                    style={[styles.description, { color: colors.text }]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {item.description || item.categoryName || 'Expense'}
                  </Text>
                  <Text
                    style={[styles.meta, { color: colors.textSecondary }]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {item.expenseDate} · {item.categoryName}
                    {item.subCategoryName && item.subCategoryName !== 'General'
                      ? ` › ${item.subCategoryName}`
                      : ''}
                    {item.vendorName ? ` · ${item.vendorName}` : ''}
                  </Text>
                  <View style={styles.badgeRow}>
                    <View style={[styles.metaBadge, { backgroundColor: colors.cardElevated }]}>
                      <Text style={[styles.metaBadgeText, { color: colors.textSecondary }]}>
                        {item.paymentMethod.includes('UPI') ? 'UPI' : item.paymentMethod}
                      </Text>
                    </View>
                    {item.billNumber ? (
                      <View style={[styles.metaBadge, { backgroundColor: colors.cardElevated }]}>
                        <Text style={[styles.metaBadgeText, { color: colors.textMuted }]}>
                          #{item.billNumber}
                        </Text>
                      </View>
                    ) : null}
                    {gst ? (
                      <View style={[styles.metaBadge, { backgroundColor: colors.brassLight }]}>
                        <Text style={[styles.metaBadgeText, { color: colors.brass }]}>
                          GST {formatInr(gst.gstAmount)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                <View style={styles.amountContainer}>
                  <AmountText amount={item.amount} forceSign="-" tone="expense" size="sm" />
                </View>
              </LedgerCard>
            );
          }}
        />
      ) : null}

      {activeTab === 'saved' && (authLoading || isAuthenticated) ? (
        <FlatList
          data={savings}
          keyExtractor={(item: SavedEntry) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={styles.listContent}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          ListEmptyComponent={
            <LedgerCard style={styles.emptyCard}>
              <Ionicons name="sparkles-outline" size={30} color={colors.savingsPrimary} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                No mindful saves logged this month.
              </Text>
              <TouchableOpacity
                style={[styles.addBtn, { backgroundColor: colors.savingsPrimary }]}
                onPress={() => router.push('/(tabs)/add')}
              >
                <Text style={[styles.addBtnText, { color: colors.onPrimary }]}>
                  + Claim Mindful Win
                </Text>
              </TouchableOpacity>
            </LedgerCard>
          }
          renderItem={({ item }: { item: SavedEntry }) => (
            <LedgerCard style={styles.entryCard}>
              <View
                style={[
                  styles.savedIconWrap,
                  { backgroundColor: colors.savingsLight, borderColor: colors.borderLight },
                ]}
              >
                <Ionicons name="sparkles-outline" size={18} color={colors.savingsPrimary} />
              </View>

              <View style={styles.cardDetails}>
                <Text
                  style={[styles.description, { color: colors.text }]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {item.title}
                </Text>
                <Text
                  style={[styles.meta, { color: colors.textSecondary }]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {typeof item.savedAt === 'string' ? item.savedAt.slice(0, 10) : ''} ·{' '}
                  {item.temptationSource || 'Impulse Resisted'}
                  {item.category?.name ? ` › ${item.category.name}` : ''}
                </Text>
              </View>

              <View style={styles.amountContainer}>
                <AmountText amount={item.amount} forceSign="+" tone="savings" size="sm" />
                <TouchableOpacity
                  style={styles.savedDeleteBtn}
                  onPress={() => handleDeleteSavedEntry(item.id, item.title)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="trash-outline" size={14} color={colors.danger} />
                </TouchableOpacity>
              </View>
            </LedgerCard>
          )}
        />
      ) : null}

      {activeTab === 'all' && (authLoading || isAuthenticated) ? (
        <FlatList
          data={combinedList}
          keyExtractor={(item: any) => `${item.itemType}-${item.id}`}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={styles.listContent}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          ListEmptyComponent={
            <LedgerCard style={styles.emptyCard}>
              <Ionicons name="documents-outline" size={30} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                No activity found for this period.
              </Text>
              <TouchableOpacity
                style={[styles.addBtn, { backgroundColor: colors.primary }]}
                onPress={() => router.push('/(tabs)/add')}
              >
                <Text style={[styles.addBtnText, { color: colors.onPrimary }]}>+ Log Activity</Text>
              </TouchableOpacity>
            </LedgerCard>
          }
          renderItem={({ item }: any) => {
            const isSaved = item.itemType === 'saved';
            return (
              <LedgerCard
                style={styles.entryCard}
                onPress={() => {
                  if (isSaved) {
                    handleDeleteSavedEntry(item.id, item.title);
                  } else {
                    router.push(`/expense/${item.id}`);
                  }
                }}
              >
                {isSaved ? (
                  <View
                    style={[
                      styles.savedIconWrap,
                      { backgroundColor: colors.savingsLight, borderColor: colors.borderLight },
                    ]}
                  >
                    <Ionicons name="sparkles-outline" size={18} color={colors.savingsPrimary} />
                  </View>
                ) : (
                  <CategoryIcon
                    categoryName={item.categoryName}
                    iconOverride={item.categoryIcon}
                    size={36}
                  />
                )}

                <View style={styles.cardDetails}>
                  <Text
                    style={[styles.description, { color: colors.text }]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {item.title}
                  </Text>
                  <Text
                    style={[styles.meta, { color: colors.textSecondary }]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {item.date} · {item.categoryName}
                    {item.subCategoryName && item.subCategoryName !== 'General'
                      ? ` › ${item.subCategoryName}`
                      : ''}
                    {item.vendorName ? ` · ${item.vendorName}` : ''}
                  </Text>
                </View>

                <View style={styles.amountContainer}>
                  <AmountText
                    amount={item.amount}
                    forceSign={isSaved ? '+' : '-'}
                    tone={isSaved ? 'savings' : 'expense'}
                    size="sm"
                  />
                </View>
              </LedgerCard>
            );
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  tabContainer: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 8,
  },
  tabTrack: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
    gap: 4,
    borderWidth: 1,
  },
  tabBtn: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 7,
    alignItems: 'center',
  },
  tabBtnText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 9,
    borderBottomWidth: 1,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 2,
  },
  categoryFilterContainer: {
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  filterScroll: {
    paddingHorizontal: theme.spacing.lg,
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  subCategoryFilterContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: theme.spacing.lg,
    borderBottomWidth: 1,
  },
  subFilterPrefix: {
    fontSize: 10,
    fontWeight: '700',
    marginRight: 8,
    letterSpacing: 0.6,
  },
  subFilterScroll: {
    gap: 6,
  },
  subFilterPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    borderWidth: 1,
  },
  subFilterPillText: {
    fontSize: 10,
    fontWeight: '600',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: theme.spacing.lg,
    borderBottomWidth: 1,
  },
  summaryKpi: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 2,
  },
  summaryDivider: {
    width: 1,
    height: 24,
  },
  summaryLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  bannerWrap: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: 8,
  },
  authGateWrap: {
    padding: theme.spacing.lg,
  },
  listContent: {
    padding: theme.spacing.lg,
    paddingBottom: 36,
    gap: theme.spacing.md,
  },
  entryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    gap: 12,
  },
  savedIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardDetails: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  description: {
    fontSize: 14,
    fontWeight: '600',
  },
  meta: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 4,
  },
  metaBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  metaBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  amountContainer: {
    alignItems: 'flex-end',
    flexShrink: 0,
    gap: 4,
  },
  savedDeleteBtn: {
    padding: 2,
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
  addBtn: {
    marginTop: 4,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  errorBanner: {
    marginHorizontal: theme.spacing.lg,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
