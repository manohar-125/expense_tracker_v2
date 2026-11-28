import React, { useState, useEffect } from 'react';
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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Category, BudgetSummary } from '@expense-tracker/shared';
import { budgetService } from '../services/budgetService';
import { theme } from '../theme/colors';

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
      setTotalBudget(String(b.totalBudget || 50000));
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

  const totalNum = parseFloat(totalBudget) || 0;
  const totalAllocated = Object.values(categoryBudgets).reduce((sum, v) => {
    return sum + (parseFloat(v) || 0);
  }, 0);
  const unallocated = totalNum - totalAllocated;

  const handleSave = async () => {
    if (totalNum <= 0) {
      Alert.alert('Invalid Budget', 'Please enter a valid monthly budget limit.');
      return;
    }

    setSaving(true);
    try {
      const allocList = Object.entries(categoryBudgets).map(([catId, amountStr]) => ({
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
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Budget Planner</Text>
              <Text style={styles.subtitle}>Allocate limits for {month}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={theme.colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.centerLoading}>
              <ActivityIndicator size="large" color={theme.colors.primary} />
            </View>
          ) : (
            <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
              {/* Overall Monthly Budget */}
              <View style={styles.card}>
                <Text style={styles.cardLabel}>Overall Monthly Target (₹)</Text>
                <View style={styles.amountInputRow}>
                  <Text style={styles.currencySymbol}>₹</Text>
                  <TextInput
                    style={styles.amountInput}
                    keyboardType="numeric"
                    value={totalBudget}
                    onChangeText={setTotalBudget}
                    placeholder="50000"
                    placeholderTextColor={theme.colors.textMuted}
                  />
                </View>

                {/* Unallocated indicator */}
                <View
                  style={[
                    styles.unallocatedPill,
                    unallocated < 0 && styles.unallocatedOver,
                  ]}
                >
                  <Ionicons
                    name={unallocated >= 0 ? 'checkmark-circle' : 'alert-circle'}
                    size={16}
                    color={unallocated >= 0 ? theme.colors.success : theme.colors.danger}
                  />
                  <Text
                    style={[
                      styles.unallocatedText,
                      unallocated < 0 && styles.unallocatedTextOver,
                    ]}
                  >
                    {unallocated >= 0
                      ? `Unallocated: ₹${unallocated.toLocaleString('en-IN')}`
                      : `Over-allocated by: ₹${Math.abs(unallocated).toLocaleString('en-IN')}`}
                  </Text>
                </View>
              </View>

              {/* Rollover Toggle */}
              <TouchableOpacity
                style={styles.rolloverRow}
                onPress={() => setRolloverUnused(!rolloverUnused)}
                activeOpacity={0.8}
              >
                <View style={styles.rolloverTextWrap}>
                  <Text style={styles.rolloverTitle}>Rollover Unused Budget</Text>
                  <Text style={styles.rolloverDesc}>
                    Add unspent surplus to next month's allowance
                  </Text>
                </View>
                <Ionicons
                  name={rolloverUnused ? 'checkbox' : 'square-outline'}
                  size={24}
                  color={rolloverUnused ? theme.colors.primary : theme.colors.textMuted}
                />
              </TouchableOpacity>

              {/* Category Allocations */}
              <Text style={styles.sectionHeader}>Category Sub-Budgets (Optional)</Text>
              {categories.map((cat) => {
                const val = categoryBudgets[cat.id] || '';
                const catColor = cat.color || '#6366f1';
                return (
                  <View key={cat.id} style={styles.catBudgetRow}>
                    <View style={styles.catInfo}>
                      <View style={[styles.catIconWrap, { backgroundColor: `${catColor}20` }]}>
                        <Ionicons
                          name={(cat.icon as any) || 'folder'}
                          size={18}
                          color={catColor}
                        />
                      </View>
                      <Text style={styles.catName} numberOfLines={1}>
                        {cat.name}
                      </Text>
                    </View>

                    <View style={styles.catInputWrap}>
                      <Text style={styles.catCurrency}>₹</Text>
                      <TextInput
                        style={styles.catInput}
                        keyboardType="numeric"
                        placeholder="Limit"
                        placeholderTextColor={theme.colors.textMuted}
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
          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.7 }]}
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
      </View>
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
    backgroundColor: '#ecfdf5',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginTop: 12,
    gap: 6,
  },
  unallocatedOver: {
    backgroundColor: '#fef2f2',
  },
  unallocatedText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#065f46',
  },
  unallocatedTextOver: {
    color: '#991b1b',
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
