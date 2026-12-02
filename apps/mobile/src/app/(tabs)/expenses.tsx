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
import { expenseService, ExpenseItem } from '../../features/expenses/expenseService';
import { savingsService } from '../../services/savingsService';
import { categoryService } from '../../services/categoryService';
import { MonthScroller } from '../../components/MonthScroller';
import { toLocalMonthKey } from '../../components/CalendarDatePickerModal';
import { CategoryIcon } from '../../components/CategoryIcon';
import { SignInPromptCard } from '../../components/SignInPromptCard';
import { ServerSyncBanner } from '../../components/ServerSyncBanner';
import { theme } from '../../theme/colors';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { getApiBaseUrl, markApiCacheStale, subscribeDataSync } from '../../services/api';
import { triggerServerWakeAndSync } from '../../services/syncQueue';
import { Category, SavedEntry } from '@expense-tracker/shared';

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

  // Debounce search input by 250ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  // Data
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
      .catch(() => { });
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
  }, [selectedMonth, selectedCategoryId, selectedSubCategoryId, debouncedSearch, authLoading, isAuthenticated, user?.id]);

  const handleDeleteSavedEntry = (id: string, title: string) => {
    const performDelete = async () => {
      try {
        await savingsService.delete(id);
        try {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch { }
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
    } catch { }
    markApiCacheStale();
    await triggerServerWakeAndSync(getApiBaseUrl, undefined, true);
    loadCategories();
    await loadData();
    setRefreshing(false);
  };

  const handleSelectCategory = (catId: string) => {
    try {
      Haptics.selectionAsync();
    } catch { }
    setSelectedCategoryId(catId);
    setSelectedSubCategoryId('all');
  };

  const handleSelectSubCategory = (subId: string) => {
    try {
      Haptics.selectionAsync();
    } catch { }
    setSelectedSubCategoryId(subId);
  };

  const activeCategory = categories.find((c) => c.id === selectedCategoryId);
  const subCategories = activeCategory?.subCategories || [];

  const totalFilteredSpent = expenses.reduce((sum, item) => sum + item.amount, 0);
  const totalFilteredSaved = savings.reduce((sum, item) => sum + item.amount, 0);

  // Combined list for "all"
  const combinedList = [
    ...expenses.map((e) => {
      return {
        itemType: 'expense' as const,
        id: e.id,
        date: e.expenseDate,
        amount: e.amount,
        title: e.description || e.categoryName || 'Expense',
        categoryName: e.categoryName,
        categoryColor: e.categoryColor,
        subCategoryName: e.subCategoryName,
        vendorName: e.vendorName,
        paymentMethod: e.paymentMethod,
        billNumber: e.billNumber,
      };
    }),
    ...savings.map((s) => ({
      itemType: 'saved' as const,
      id: s.id,
      date: typeof s.savedAt === 'string' ? s.savedAt.slice(0, 10) : new Date(s.savedAt).toISOString().slice(0, 10),
      amount: s.amount,
      title: s.title,
      categoryName: s.category?.name || 'Mindful Win',
      categoryColor: theme.colors.savingsPrimary,
      subCategoryName: s.subCategory?.name,
      vendorName: s.temptationSource,
      paymentMethod: 'Mindful Win ✨',
      billNumber: null,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Month Selector */}
      <MonthScroller
        selectedMonth={selectedMonth}
        onSelectMonth={(month) => setSelectedMonth(month)}
      />

      {/* Mode Switcher Tabs */}
      <View style={[styles.tabContainer, { backgroundColor: colors.background }]}>
        <View style={[styles.tabTrack, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'expenses' && { backgroundColor: colors.outflow }]}
            onPress={() => {
              try {
                Haptics.selectionAsync();
              } catch { }
              setActiveTab('expenses');
            }}
          >
            <Text
              style={[
                styles.tabBtnText,
                { color: activeTab === 'expenses' ? '#ffffff' : colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              Outflows ({expenses.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'saved' && { backgroundColor: colors.savingsPrimary }]}
            onPress={() => {
              try {
                Haptics.selectionAsync();
              } catch { }
              setActiveTab('saved');
            }}
          >
            <Text
              style={[
                styles.tabBtnText,
                { color: activeTab === 'saved' ? '#ffffff' : colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              Saved ✨ ({savings.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'all' && { backgroundColor: colors.primary }]}
            onPress={() => {
              try {
                Haptics.selectionAsync();
              } catch { }
              setActiveTab('all');
            }}
          >
            <Text
              style={[
                styles.tabBtnText,
                { color: activeTab === 'all' ? '#ffffff' : colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              All Flow
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Search Input */}
      <View style={[styles.searchBar, { backgroundColor: colors.card, borderBottomColor: colors.cardBorder }]}>
        <Ionicons name="search" size={16} color={colors.textMuted} style={styles.searchIcon} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Search merchant, notes, invoice #..."
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={loadData}
          returnKeyType="search"
        />
        {Boolean(search.length > 0) ? (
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

      {/* Level 1: High-Level Category Filter Pills */}
      <View style={[styles.categoryFilterContainer, { backgroundColor: colors.background, borderBottomColor: colors.cardBorder }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
        >
          <TouchableOpacity
            style={[
              styles.filterPill,
              { backgroundColor: colors.cardElevated, borderColor: colors.border },
              selectedCategoryId === 'all' && { backgroundColor: colors.primary, borderColor: colors.primary },
            ]}
            onPress={() => handleSelectCategory('all')}
          >
            <Text
              style={[
                styles.filterPillText,
                { color: colors.textSecondary },
                selectedCategoryId === 'all' && styles.filterPillTextActive,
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
                  { backgroundColor: colors.cardElevated, borderColor: colors.border },
                  isSelected && { backgroundColor: colors.primary, borderColor: colors.primary },
                ]}
                onPress={() => handleSelectCategory(isSelected ? 'all' : c.id)}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    { color: colors.textSecondary },
                    isSelected && styles.filterPillTextActive,
                  ]}
                >
                  {c.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Level 2: Low-Level Sub-Category Drill-Down Pills */}
      {Boolean(selectedCategoryId !== 'all' && subCategories.length > 0) ? (
        <View style={[styles.subCategoryFilterContainer, { backgroundColor: colors.background, borderBottomColor: colors.cardBorder }]}>
          <Text style={[styles.subFilterPrefix, { color: colors.textMuted }]}>SUB:</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.subFilterScroll}
          >
            <TouchableOpacity
              style={[
                styles.subFilterPill,
                { backgroundColor: colors.cardElevated, borderColor: colors.border },
                selectedSubCategoryId === 'all' && { backgroundColor: colors.primary, borderColor: colors.primary },
              ]}
              onPress={() => handleSelectSubCategory('all')}
            >
              <Text
                style={[
                  styles.subFilterPillText,
                  { color: colors.textSecondary },
                  selectedSubCategoryId === 'all' && styles.subFilterPillTextActive,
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
                    { backgroundColor: colors.cardElevated, borderColor: colors.border },
                    isSelected && { backgroundColor: colors.primary, borderColor: colors.primary },
                  ]}
                  onPress={() => handleSelectSubCategory(isSelected ? 'all' : sub.id)}
                >
                  <Text
                    style={[
                      styles.subFilterPillText,
                      { color: colors.textSecondary },
                      isSelected && styles.subFilterPillTextActive,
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

      {/* Summary Outflow & Saved Strip */}
      <View style={[styles.summaryRow, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
        <View style={styles.summaryKpi}>
          <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Total Outflow</Text>
          <Text style={[styles.summaryValueSpent, { color: colors.outflow }]}>
            ₹{Math.round(totalFilteredSpent).toLocaleString('en-IN')}
          </Text>
        </View>

        <View style={[styles.summaryDivider, { backgroundColor: colors.divider }]} />

        <View style={styles.summaryKpi}>
          <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Wealth Kept ✨</Text>
          <Text style={[styles.summaryValueSaved, { color: colors.success }]}>
            ₹{Math.round(totalFilteredSaved).toLocaleString('en-IN')}
          </Text>
        </View>
      </View>

      {/* Main Ledger List */}
      <View style={{ paddingHorizontal: 14, paddingTop: 6 }}>
        <ServerSyncBanner />
      </View>
      {!authLoading && !isAuthenticated ? (
        <View style={{ padding: 14 }}>
          <SignInPromptCard
            title="Ledger Locked"
            subtitle="Sign in from Settings to view your private expenses and mindful savings."
          />
        </View>
      ) : null}

      {isAuthenticated && loadError ? (
        <View style={[styles.errorBanner, { backgroundColor: colors.dangerLight, borderColor: colors.danger }]}>
          <Text style={[styles.errorBannerText, { color: colors.danger }]} numberOfLines={2}>
            {loadError}
          </Text>
          <TouchableOpacity style={[styles.retryBtn, { backgroundColor: colors.danger }]} onPress={loadData}>
            <Text style={styles.retryBtnText}>Retry</Text>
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
            <View style={styles.emptyContainer}>
              <Ionicons name="receipt-outline" size={38} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No matching expenses found.</Text>
              <TouchableOpacity
                style={[styles.addBtn, { backgroundColor: colors.primary }]}
                onPress={() => router.push('/(tabs)/add')}
              >
                <Text style={styles.addBtnText}>+ Log Expense</Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={({ item }: { item: ExpenseItem }) => {
            const displayTotal = item.amount;

            return (
              <TouchableOpacity
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
                onPress={() => router.push(`/expense/${item.id}`)}
                activeOpacity={0.7}
              >
                <CategoryIcon categoryName={item.categoryName} size={38} />

                <View style={styles.cardDetails}>
                  <Text style={[styles.description, { color: colors.text }]} numberOfLines={1} ellipsizeMode="tail">
                    {item.description || item.categoryName || 'Expense'}
                  </Text>
                  <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1} ellipsizeMode="tail">
                    {item.expenseDate} • {item.categoryName}
                    {item.subCategoryName ? ` › ${item.subCategoryName}` : ''}
                    {item.vendorName ? ` • ${item.vendorName}` : ''}
                  </Text>
                  <View style={styles.badgeRow}>
                    <View style={[styles.payBadge, { backgroundColor: colors.cardElevated }]}>
                      <Text style={[styles.payBadgeText, { color: colors.textSecondary }]}>{item.paymentMethod}</Text>
                    </View>
                    {item.billNumber ? (
                      <View style={[styles.billBadge, { backgroundColor: colors.cardElevated }]}>
                        <Text style={[styles.billBadgeText, { color: colors.textMuted }]}>#{item.billNumber}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                <View style={styles.amountContainer}>
                  <Text
                    style={[styles.amount, { color: colors.outflow }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    -₹{Math.round(displayTotal).toLocaleString('en-IN')}
                  </Text>
                </View>
              </TouchableOpacity>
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
            <View style={styles.emptyContainer}>
              <Ionicons name="sparkles-outline" size={38} color={colors.accent} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No mindful saves logged this month.</Text>
              <TouchableOpacity
                style={[styles.addSaveBtn, { backgroundColor: colors.savingsPrimary }]}
                onPress={() => router.push('/(tabs)/add')}
              >
                <Text style={styles.addSaveBtnText}>+ Claim Mindful Win ✨</Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={({ item }: { item: SavedEntry }) => (
            <View style={[styles.card, styles.cardSaved, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
              <View style={[styles.savedTrophyIconWrap, { backgroundColor: colors.savingsGoldLight }]}>
                <Ionicons name="trophy" size={18} color={colors.savingsGold} />
              </View>

              <View style={styles.cardDetails}>
                <Text style={[styles.description, { color: colors.text }]} numberOfLines={1} ellipsizeMode="tail">
                  {item.title}
                </Text>
                <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1} ellipsizeMode="tail">
                  {typeof item.savedAt === 'string' ? item.savedAt.slice(0, 10) : ''} •{' '}
                  {item.temptationSource || 'Impulse Resisted'}
                  {item.category?.name ? ` › ${item.category.name}` : ''}
                </Text>
                <View style={styles.badgeRow}>
                  <View style={[styles.savedPillBadge, { backgroundColor: colors.successLight }]}>
                    <Text style={[styles.savedPillBadgeText, { color: colors.success }]}>Wealth Kept ✨</Text>
                  </View>
                </View>
              </View>

              <View style={styles.amountContainer}>
                <Text
                  style={[styles.amountSaved, { color: colors.success }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                >
                  +₹{Math.round(item.amount).toLocaleString('en-IN')}
                </Text>
                <TouchableOpacity
                  style={styles.savedDeleteBtn}
                  onPress={() => handleDeleteSavedEntry(item.id, item.title)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="trash-outline" size={14} color={colors.danger} />
                </TouchableOpacity>
              </View>
            </View>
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
            <View style={styles.emptyContainer}>
              <Ionicons name="documents-outline" size={38} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No activity found for this period.</Text>
              <TouchableOpacity
                style={[styles.addBtn, { backgroundColor: colors.primary }]}
                onPress={() => router.push('/(tabs)/add')}
              >
                <Text style={styles.addBtnText}>+ Log Activity</Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={({ item }: any) => {
            const isSaved = item.itemType === 'saved';
            return (
              <TouchableOpacity
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
                onPress={() => {
                  if (isSaved) {
                    handleDeleteSavedEntry(item.id, item.title);
                  } else {
                    router.push(`/expense/${item.id}`);
                  }
                }}
                activeOpacity={0.7}
              >
                {isSaved ? (
                  <View style={[styles.savedTrophyIconWrap, { backgroundColor: colors.savingsGoldLight }]}>
                    <Ionicons name="trophy" size={18} color={colors.savingsGold} />
                  </View>
                ) : (
                  <CategoryIcon categoryName={item.categoryName} size={38} />
                )}

                <View style={styles.cardDetails}>
                  <Text style={[styles.description, { color: colors.text }]} numberOfLines={1} ellipsizeMode="tail">
                    {item.title}
                  </Text>
                  <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1} ellipsizeMode="tail">
                    {item.date} • {item.categoryName}
                    {item.subCategoryName ? ` › ${item.subCategoryName}` : ''}
                    {item.vendorName ? ` • ${item.vendorName}` : ''}
                  </Text>
                  <View style={styles.badgeRow}>
                    <View style={[isSaved ? styles.savedPillBadge : styles.payBadge, { backgroundColor: isSaved ? colors.successLight : colors.cardElevated }]}>
                      <Text style={[isSaved ? styles.savedPillBadgeText : styles.payBadgeText, { color: isSaved ? colors.success : colors.textSecondary }]}>
                        {item.paymentMethod}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.amountContainer}>
                  <Text
                    style={[
                      isSaved ? styles.amountSaved : styles.amount,
                      { color: isSaved ? colors.success : colors.outflow },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {isSaved ? '+' : '-'}₹{Math.round(item.amount).toLocaleString('en-IN')}
                  </Text>
                </View>
              </TouchableOpacity>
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
    backgroundColor: theme.colors.background,
  },
  tabContainer: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 8,
    backgroundColor: theme.colors.background,
  },
  tabTrack: {
    flexDirection: 'row',
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    padding: 3,
    gap: 4,
    borderWidth: 1,
    borderColor: theme.colors.cardBorder,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: theme.radius.sm,
    alignItems: 'center',
  },
  tabBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.textSecondary,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: theme.colors.inputBackground,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.cardBorder,
    gap: 8,
  },
  searchIcon: {
    marginRight: 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: theme.colors.text,
    paddingVertical: 2,
  },
  categoryFilterContainer: {
    backgroundColor: theme.colors.background,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.cardBorder,
  },
  filterScroll: {
    paddingHorizontal: theme.spacing.lg,
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.cardElevated,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  filterPillTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  subCategoryFilterContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.background,
    paddingVertical: 6,
    paddingHorizontal: theme.spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.cardBorder,
  },
  subFilterPrefix: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.textMuted,
    marginRight: 8,
    letterSpacing: 0.5,
  },
  subFilterScroll: {
    gap: 6,
  },
  subFilterPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.cardElevated,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  subFilterPillText: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  subFilterPillTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    paddingVertical: 10,
    paddingHorizontal: theme.spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.cardBorder,
  },
  summaryKpi: {
    flex: 1,
    alignItems: 'center',
  },
  summaryDivider: {
    width: 1,
    height: 24,
    backgroundColor: theme.colors.divider,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  summaryValueSpent: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.text,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  summaryValueSaved: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.savingsPrimary,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  listContent: {
    padding: theme.spacing.lg,
    paddingBottom: 40,
    gap: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.colors.cardBorder,
  },
  cardSaved: {
    borderColor: theme.colors.cardBorder,
  },
  cardDetails: {
    flex: 1,
    marginLeft: 12,
    marginRight: 10,
  },
  description: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.text,
  },
  meta: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
  },
  payBadge: {
    backgroundColor: theme.colors.cardElevated,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  payBadgeText: {
    fontSize: 9,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  billBadge: {
    backgroundColor: theme.colors.cardElevated,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  billBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  savedPillBadge: {
    backgroundColor: theme.colors.savingsLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  savedPillBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: theme.colors.savingsPrimary,
  },
  savedTrophyIconWrap: {
    width: 38,
    height: 38,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.savingsGoldLight,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  amountContainer: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  amount: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.colors.text,
    fontVariant: ['tabular-nums'],
  },
  amountSaved: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.colors.savingsPrimary,
    fontVariant: ['tabular-nums'],
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
    gap: 10,
  },
  emptyText: {
    fontSize: 13,
    color: theme.colors.textMuted,
  },
  addBtn: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: theme.radius.md,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  addSaveBtn: {
    backgroundColor: theme.colors.savingsPrimary,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: theme.radius.md,
  },
  addSaveBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  savedDeleteBtn: {
    marginTop: 6,
    padding: 4,
  },
  errorBanner: {
    marginHorizontal: 14,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: theme.radius.md,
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
    borderRadius: theme.radius.sm,
  },
  retryBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ffffff',
  },
});
