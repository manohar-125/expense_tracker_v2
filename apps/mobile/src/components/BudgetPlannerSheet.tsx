import { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView as RNKeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Category, BudgetSummary } from '@expense-tracker/shared';
import { budgetService } from '../services/budgetService';
import { useTheme } from '../theme';
import { CategoryIcon } from './CategoryIcon';
import { formatInr } from '../utils/ledger';

const KeyboardAvoidingView = RNKeyboardAvoidingView as any;

interface BudgetPlannerSheetProps {
  visible: boolean;
  month: string;
  categories: Category[];
  onClose: () => void;
  onBudgetUpdated?: () => void;
}

export const BudgetPlannerSheet: React.FC<BudgetPlannerSheetProps> = ({
  visible,
  month,
  categories,
  onClose,
  onBudgetUpdated,
}) => {
  const { colors } = useTheme();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [totalBudget, setTotalBudget] = useState('50000');
  const [rolloverUnused, setRolloverUnused] = useState(false);
  const [categoryBudgets, setCategoryBudgets] = useState<Record<string, string>>({});

  useEffect(() => {
    if (visible) {
      loadBudget();
    }
  }, [visible, month]);

  const loadBudget = async () => {
    setLoading(true);
    try {
      const b: BudgetSummary = await budgetService.getBudget(month);
      setTotalBudget(String(b.totalBudget ?? 50000));
      setRolloverUnused(b.rolloverUnused || false);

      const map: Record<string, string> = {};
      b.categoryBudgets.forEach((cb) => {
        if (cb.allocatedAmount > 0) {
          map[cb.categoryId] = String(cb.allocatedAmount);
        }
      });
      setCategoryBudgets(map);
    } catch (e) {
      console.error('Failed to load budget', e);
    } finally {
      setLoading(false);
    }
  };

  const handleCategoryAllocChange = (categoryId: string, val: string) => {
    setCategoryBudgets((prev) => ({
      ...prev,
      [categoryId]: val,
    }));
  };

  const parsedBudget = totalBudget.trim() === '' ? 0 : parseFloat(totalBudget);
  const totalNum = isNaN(parsedBudget) ? -1 : parsedBudget;
  const totalAllocated = Object.values(categoryBudgets).reduce((sum, v) => {
    return sum + (parseFloat(v) || 0);
  }, 0);
  const unallocated = Math.max(0, totalNum) - totalAllocated;

  const handleSave = async () => {
    if (isNaN(totalNum) || totalNum < 0) {
      Alert.alert('Invalid Budget', 'Please enter 0 or a valid monthly budget limit.');
      return;
    }

    setSaving(true);
    try {
      const allocList =
        totalNum === 0
          ? []
          : Object.entries(categoryBudgets).map(([catId, amountStr]) => ({
              categoryId: catId,
              allocatedAmount: parseFloat(amountStr) || 0,
            }));

      await budgetService.setBudget({
        month,
        totalBudget: totalNum,
        rolloverUnused,
        categoryBudgets: allocList,
      });

      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}

      if (onBudgetUpdated) onBudgetUpdated();
      onClose();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to save budget settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.card, borderColor: colors.cardBorder },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: colors.divider }]}>
            <View style={styles.headerTextWrap}>
              <Text style={[styles.title, { color: colors.text }]}>Monthly Budget</Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{month}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.centerLoading}>
              <ActivityIndicator size="large" color={colors.primaryInk} />
            </View>
          ) : (
            <ScrollView
              style={styles.body}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              automaticallyAdjustKeyboardInsets
            >
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.cardElevated, borderColor: colors.border },
                ]}
              >
                <View style={styles.cardHeaderRow}>
                  <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>
                    MONTHLY TARGET (₹)
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      setTotalBudget('0');
                      setCategoryBudgets({});
                    }}
                    style={[
                      styles.zeroBudgetBtn,
                      {
                        backgroundColor: totalNum === 0 ? colors.primary : colors.card,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.zeroBudgetBtnText,
                        { color: totalNum === 0 ? colors.onPrimary : colors.textSecondary },
                      ]}
                    >
                      No Limit (₹0)
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.amountInputRow}>
                  <Text style={[styles.currencySymbol, { color: colors.text }]}>₹</Text>
                  <TextInput
                    style={[styles.amountInput, { color: colors.text }]}
                    keyboardType="numeric"
                    value={totalBudget}
                    onChangeText={setTotalBudget}
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>

                <View
                  style={[
                    styles.unallocatedPill,
                    {
                      backgroundColor:
                        totalNum === 0
                          ? colors.card
                          : unallocated < 0
                            ? colors.outflowLight
                            : colors.savingsLight,
                    },
                  ]}
                >
                  <Ionicons
                    name={
                      totalNum === 0
                        ? 'information-circle-outline'
                        : unallocated >= 0
                          ? 'checkmark-circle'
                          : 'alert-circle'
                    }
                    size={15}
                    color={
                      totalNum === 0
                        ? colors.textSecondary
                        : unallocated >= 0
                          ? colors.savingsPrimary
                          : colors.outflow
                    }
                  />
                  <Text
                    style={[
                      styles.unallocatedText,
                      {
                        color:
                          totalNum === 0
                            ? colors.textSecondary
                            : unallocated < 0
                              ? colors.outflow
                              : colors.savingsPrimary,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {totalNum === 0
                      ? 'Tracking only — no spending cap'
                      : unallocated >= 0
                        ? `Unallocated: ${formatInr(unallocated)}`
                        : `Over-allocated: ${formatInr(Math.abs(unallocated))}`}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.rolloverRow,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
                onPress={() => setRolloverUnused(!rolloverUnused)}
                activeOpacity={0.8}
              >
                <View style={styles.rolloverTextWrap}>
                  <Text style={[styles.rolloverTitle, { color: colors.text }]}>
                    Rollover Unused Budget
                  </Text>
                  <Text style={[styles.rolloverDesc, { color: colors.textSecondary }]}>
                    Carry surplus into next month
                  </Text>
                </View>
                <Ionicons
                  name={rolloverUnused ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={rolloverUnused ? colors.primaryInk : colors.textMuted}
                />
              </TouchableOpacity>

              <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>
                CATEGORY ALLOCATIONS (OPTIONAL)
              </Text>
              {categories.map((cat) => {
                const val = categoryBudgets[cat.id] || '';
                return (
                  <View
                    key={cat.id}
                    style={[styles.catBudgetRow, { borderBottomColor: colors.divider }]}
                  >
                    <View style={styles.catInfo}>
                      <CategoryIcon categoryName={cat.name} iconOverride={cat.icon || undefined} size={32} />
                      <Text
                        style={[styles.catName, { color: colors.text }]}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {cat.name}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.catInputWrap,
                        {
                          backgroundColor: colors.inputBackground,
                          borderColor: colors.inputBorder,
                        },
                      ]}
                    >
                      <Text style={[styles.catCurrency, { color: colors.textSecondary }]}>₹</Text>
                      <TextInput
                        style={[styles.catInput, { color: colors.text }]}
                        keyboardType="numeric"
                        placeholder="Limit"
                        placeholderTextColor={colors.textMuted}
                        value={val}
                        onChangeText={(t) => handleCategoryAllocChange(cat.id, t)}
                      />
                    </View>
                  </View>
                );
              })}

              <View style={{ height: 32 }} />
            </ScrollView>
          )}

          <View style={[styles.footer, { borderTopColor: colors.divider }]}>
            <TouchableOpacity
              style={[
                styles.saveBtn,
                { backgroundColor: colors.primary },
                saving && { opacity: 0.7 },
              ]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={[styles.saveBtnText, { color: colors.onPrimary }]}>Save Budget</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 20, 23, 0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    maxHeight: '85%',
    paddingBottom: 24,
    borderTopWidth: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  closeBtn: {
    padding: 4,
  },
  centerLoading: {
    padding: 40,
    alignItems: 'center',
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  card: {
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    marginBottom: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  cardLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  zeroBudgetBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  zeroBudgetBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  currencySymbol: {
    fontSize: 28,
    fontWeight: '800',
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    fontSize: 28,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    padding: 0,
  },
  unallocatedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginTop: 12,
    gap: 6,
  },
  unallocatedText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    flex: 1,
  },
  rolloverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
  },
  rolloverTextWrap: {
    flex: 1,
    minWidth: 0,
    paddingRight: 12,
  },
  rolloverTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  rolloverDesc: {
    fontSize: 11,
    marginTop: 2,
  },
  sectionHeader: {
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 8,
    letterSpacing: 0.8,
  },
  catBudgetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    gap: 10,
  },
  catInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    gap: 10,
  },
  catName: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  catInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    width: 110,
    flexShrink: 0,
  },
  catCurrency: {
    fontSize: 13,
    fontWeight: '700',
    marginRight: 4,
  },
  catInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    padding: 0,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  saveBtn: {
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
