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

const KeyboardAvoidingView = RNKeyboardAvoidingView as any;
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Category, BudgetSummary } from '@expense-tracker/shared';
import { budgetService } from '../services/budgetService';
import { theme } from '../theme/colors';
import { useTheme } from '../context/ThemeContext';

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
      } catch { }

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
        <View style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.divider }]}>
            <View>
              <Text style={[styles.title, { color: colors.text }]}>Budget Planner</Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>Allocate limits for {month}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.centerLoading}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : (
            <ScrollView
              style={styles.body}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              automaticallyAdjustKeyboardInsets
            >
              {/* Overall Monthly Budget */}
              <View style={[styles.card, { backgroundColor: colors.cardElevated, borderColor: colors.border }]}>
                <View style={styles.cardHeaderRow}>
                  <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>
                    Overall Monthly Target (₹)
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
                        { color: totalNum === 0 ? '#ffffff' : colors.textSecondary },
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
                    placeholder="0 (No limit)"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>

                {/* Unallocated / No Limit indicator */}
                <View
                  style={[
                    styles.unallocatedPill,
                    {
                      backgroundColor:
                        totalNum === 0
                          ? colors.card
                          : unallocated < 0
                            ? colors.dangerLight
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
                    size={16}
                    color={
                      totalNum === 0
                        ? colors.textSecondary
                        : unallocated >= 0
                          ? colors.success
                          : colors.danger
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
                              ? colors.danger
                              : colors.success,
                      },
                    ]}
                  >
                    {totalNum === 0
                      ? 'Tracking only — no monthly spending cap'
                      : unallocated >= 0
                        ? `Unallocated: ₹${unallocated.toLocaleString('en-IN')}`
                        : `Over-allocated by: ₹${Math.abs(unallocated).toLocaleString('en-IN')}`}
                  </Text>
                </View>
              </View>

              {/* Rollover Toggle */}
              <TouchableOpacity
                style={[styles.rolloverRow, { backgroundColor: colors.background, borderColor: colors.border }]}
                onPress={() => setRolloverUnused(!rolloverUnused)}
                activeOpacity={0.8}
              >
                <View style={styles.rolloverTextWrap}>
                  <Text style={[styles.rolloverTitle, { color: colors.text }]}>Rollover Unused Budget</Text>
                  <Text style={[styles.rolloverDesc, { color: colors.textSecondary }]}>
                    Add unspent surplus to next month's allowance
                  </Text>
                </View>
                <Ionicons
                  name={rolloverUnused ? 'checkbox' : 'square-outline'}
                  size={24}
                  color={rolloverUnused ? colors.primary : colors.textMuted}
                />
              </TouchableOpacity>

              {/* Category Allocations */}
              <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>Category Sub-Budgets (Optional)</Text>
              {categories.map((cat) => {
                const val = categoryBudgets[cat.id] || '';
                const catColor = colors.accent;
                return (
                  <View key={cat.id} style={[styles.catBudgetRow, { borderBottomColor: colors.divider }]}>
                    <View style={styles.catInfo}>
                      <View style={[styles.catIconWrap, { backgroundColor: colors.primaryLight }]}>
                        <Ionicons
                          name={(cat.icon as any) || 'folder'}
                          size={18}
                          color={catColor}
                        />
                      </View>
                      <Text style={[styles.catName, { color: colors.text }]} numberOfLines={1}>
                        {cat.name}
                      </Text>
                    </View>

                    <View style={[styles.catInputWrap, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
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

              <View style={{ height: 40 }} />
            </ScrollView>
          )}

          {/* Footer Save Button */}
          <View style={[styles.footer, { borderTopColor: colors.divider }]}>
            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: colors.primary }, saving && { opacity: 0.7 }]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.saveBtnText}>Save Budget</Text>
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
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    paddingBottom: 24,
    borderTopWidth: 1,
    borderColor: theme.colors.cardBorder,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.colors.text,
  },
  subtitle: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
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
    backgroundColor: theme.colors.background,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 16,
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: theme.colors.textSecondary,
    marginBottom: 8,
  },
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  currencySymbol: {
    fontSize: 28,
    fontWeight: '800',
    color: theme.colors.text,
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    fontSize: 28,
    fontWeight: '800',
    color: theme.colors.text,
    padding: 0,
  },
  unallocatedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.savingsLight,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginTop: 12,
    gap: 6,
  },
  unallocatedText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.success,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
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
  rolloverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.background,
    padding: 14,
    borderRadius: 14,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  rolloverTextWrap: {
    flex: 1,
    paddingRight: 12,
  },
  rolloverTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.text,
  },
  rolloverDesc: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  sectionHeader: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: theme.colors.textSecondary,
    marginBottom: 12,
    letterSpacing: 0.5,
  },
  catBudgetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  catInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  catIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  catName: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.text,
    flex: 1,
  },
  catInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    width: 110,
  },
  catCurrency: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    marginRight: 4,
  },
  catInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.text,
    padding: 0,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  saveBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
});
