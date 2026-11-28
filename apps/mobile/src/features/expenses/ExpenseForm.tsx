import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Category } from '@expense-tracker/shared';
import { fetchFromApi } from '../../services/api';
import { categoryService } from '../../services/categoryService';
import { theme } from '../../theme/colors';
import { ExpenseItem, expenseService } from './expenseService';
import { HierarchicalCategoryPicker } from '../../components/HierarchicalCategoryPicker';

interface Vendor {
  id: string;
  name: string;
}

interface ExpenseFormProps {
  initialValues?: Partial<ExpenseItem>;
  onSubmit: (values: any) => Promise<void>;
  submitLabel?: string;
}

export const ExpenseForm: React.FC<ExpenseFormProps> = ({
  initialValues,
  onSubmit,
  submitLabel = 'Save Expense',
}) => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);

  // Amount entered by user
  const initialAmount = initialValues?.amount;
  const [amountStr, setAmountStr] = useState(
    initialAmount !== undefined && initialAmount > 0 ? String(initialAmount) : '',
  );
  const [description, setDescription] = useState(initialValues?.description || '');
  const [categoryId, setCategoryId] = useState(initialValues?.categoryId || '');
  const [subCategoryId, setSubCategoryId] = useState(initialValues?.subCategoryId || '');
  const [vendorId, setVendorId] = useState(initialValues?.vendorId || '');
  const [expenseDate, setExpenseDate] = useState(
    initialValues?.expenseDate || new Date().toISOString().slice(0, 10),
  );
  const [paymentMethod, setPaymentMethod] = useState(
    initialValues?.paymentMethod || 'UPI / GPay / PhonePe',
  );
  const [billNumber, setBillNumber] = useState(initialValues?.billNumber || '');
  const [notes, setNotes] = useState(initialValues?.notes || '');
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(
      initialValues?.vendorId ||
      initialValues?.billNumber ||
      initialValues?.notes,
    ),
  );
  const [loading, setLoading] = useState(false);

  // Smart Paste Modal State
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [rawText, setRawText] = useState('');
  const [parsing, setParsing] = useState(false);

  const loadCategories = () => {
    categoryService
      .getAll()
      .then((cats) => {
        setCategories(cats);
        if (!categoryId && cats.length > 0) {
          setCategoryId(cats[0].id);
          const subs = cats[0].subCategories || [];
          const gen = subs.find((s) => s.name.toLowerCase() === 'general');
          if (gen) setSubCategoryId(gen.id);
          else if (subs.length > 0) setSubCategoryId(subs[0].id);
        }
      })
      .catch(() => { });
  };

  useEffect(() => {
    loadCategories();
    fetchFromApi<Vendor[]>('/vendors')
      .then((vens) => setVendors(vens))
      .catch(() => { });
  }, []);

  const activeCategory = categories.find((c) => c.id === categoryId);

  const finalTotal = useMemo(() => {
    const parsed = parseFloat(amountStr) || 0;
    return Math.round((parsed + Number.EPSILON) * 100) / 100;
  }, [amountStr]);

  // Quick Amount Adders
  const addPresetAmount = (val: number) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch { }
    const cur = parseFloat(amountStr) || 0;
    setAmountStr(String(cur + val));
  };

  // Smart Paste Handler
  const handleParseText = async () => {
    if (!rawText.trim()) {
      Alert.alert('Empty Message', 'Paste your bank SMS or UPI transaction alert.');
      return;
    }
    setParsing(true);
    try {
      const parsed = await expenseService.parseText(rawText);
      if (parsed) {
        if (parsed.amount) {
          setAmountStr(String(parsed.amount));
        }
        if (parsed.description) setDescription(parsed.description);
        if (parsed.categoryId) setCategoryId(parsed.categoryId);
        if (parsed.subCategoryId) setSubCategoryId(parsed.subCategoryId);
        if (parsed.paymentMethod) setPaymentMethod(parsed.paymentMethod);
        if (parsed.billNumber) setBillNumber(parsed.billNumber);
        if (parsed.notes) setNotes(parsed.notes);
        if (parsed.expenseDate) setExpenseDate(parsed.expenseDate);
        if (parsed.vendorName) {
          const match = vendors.find(
            (v) => v.name.toLowerCase() === (parsed.vendorName || '').toLowerCase(),
          );
          if (match) setVendorId(match.id);
        }

        try {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch { }

        setPasteModalOpen(false);
        setRawText('');
      }
    } catch {
      Alert.alert('Parser Error', 'Could not parse text automatically.');
    } finally {
      setParsing(false);
    }
  };

  const handleSubmit = async () => {
    if (finalTotal <= 0) {
      Alert.alert('Required Field', 'Please enter a valid amount.');
      return;
    }
    if (!categoryId) {
      Alert.alert('Required Field', 'Please select a category.');
      return;
    }

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch { }

    setLoading(true);
    try {
      await onSubmit({
        amount: finalTotal,
        description: description.trim() || activeCategory?.name || 'Expense',
        categoryId,
        subCategoryId: subCategoryId || null,
        vendorId: vendorId || null,
        expenseDate,
        paymentMethod,
        paymentStatus: 'Paid',
        billNumber: billNumber.trim() || null,
        notes: notes.trim() || null,
      });
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to save expense');
    } finally {
      setLoading(false);
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().slice(0, 10);

  return (
    <View style={styles.outerContainer}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Header Row with Smart Paste Action */}
        <View style={styles.topActionRow}>
          <Text style={styles.sectionHeading}>Quick Expense Log</Text>
          <TouchableOpacity
            style={styles.magicPill}
            onPress={() => setPasteModalOpen(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="sparkles" size={14} color="#F59E0B" />
            <Text style={styles.magicPillText}>Paste SMS</Text>
          </TouchableOpacity>
        </View>

        {/* 3-SECOND MODE: Hero Borderless Amount Input */}
        <View style={styles.heroAmountCard}>
          <Text style={styles.heroLabel}>ENTER AMOUNT</Text>
          <View style={styles.heroInputRow}>
            <Text style={styles.heroCurrencySymbol}>₹</Text>
            <TextInput
              style={[
                styles.heroInput,
                amountStr.length > 8 && { fontSize: 26 },
                amountStr.length > 6 && amountStr.length <= 8 && { fontSize: 32 },
              ]}
              placeholder="0"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="decimal-pad"
              value={amountStr}
              onChangeText={setAmountStr}
              autoFocus={!initialValues}
            />
          </View>

          {/* Quick Preset Chips */}
          <View style={styles.quickChipsRow}>
            {[100, 500, 1000, 2000].map((val) => (
              <TouchableOpacity
                key={val}
                style={styles.quickChip}
                onPress={() => addPresetAmount(val)}
                activeOpacity={0.7}
              >
                <Text style={styles.quickChipText}>+{val}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={[styles.quickChip, styles.clearChip]}
              onPress={() => {
                try {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                } catch { }
                setAmountStr('');
              }}
              activeOpacity={0.7}
            >
              <Text style={styles.clearChipText}>Clear</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Where or What / Merchant */}
        <View style={styles.fieldBlock}>
          <Text style={styles.inputLabel}>Where or what?</Text>
          <TextInput
            style={styles.textInput}
            placeholder="e.g. Starbucks, Uber, Swiggy, AWS"
            placeholderTextColor={theme.colors.textMuted}
            value={description}
            onChangeText={setDescription}
          />
        </View>

        {/* 2-Tier Hierarchical Category Picker */}
        <View style={styles.fieldBlock}>
          <HierarchicalCategoryPicker
            categories={categories}
            selectedCategoryId={categoryId}
            selectedSubCategoryId={subCategoryId}
            onSelectCategory={(catId) => setCategoryId(catId)}
            onSelectSubCategory={(subId) => setSubCategoryId(subId)}
            onCategoryAdded={loadCategories}
            accentColor={theme.colors.primary}
          />
        </View>

        {/* Date & Payment Mode Compact Row */}
        <View style={styles.fieldBlock}>
          <Text style={styles.inputLabel}>Date & Payment Mode</Text>
          <View style={styles.dateAndPayRow}>
            <TouchableOpacity
              style={[styles.compactPill, expenseDate === todayStr && styles.compactPillActive]}
              onPress={() => {
                try {
                  Haptics.selectionAsync();
                } catch { }
                setExpenseDate(todayStr);
              }}
            >
              <Text
                style={[styles.compactPillText, expenseDate === todayStr && styles.compactPillTextActive]}
              >
                Today
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.compactPill, expenseDate === yesterdayStr && styles.compactPillActive]}
              onPress={() => {
                try {
                  Haptics.selectionAsync();
                } catch { }
                setExpenseDate(yesterdayStr);
              }}
            >
              <Text
                style={[
                  styles.compactPillText,
                  expenseDate === yesterdayStr && styles.compactPillTextActive,
                ]}
              >
                Yesterday
              </Text>
            </TouchableOpacity>

            <TextInput
              style={styles.compactDateInput}
              value={expenseDate}
              onChangeText={setExpenseDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={theme.colors.textMuted}
            />
          </View>

          {/* Payment Mode Pills */}
          <View style={[styles.dateAndPayRow, { marginTop: 8 }]}>
            {['UPI / GPay / PhonePe', 'Cash', 'Credit Card'].map((pm) => {
              const isSelected = paymentMethod === pm;
              const displayLabel = pm.includes('UPI') ? 'UPI' : pm;
              return (
                <TouchableOpacity
                  key={pm}
                  style={[styles.compactPill, isSelected && styles.compactPillActive]}
                  onPress={() => {
                    try {
                      Haptics.selectionAsync();
                    } catch { }
                    setPaymentMethod(pm);
                  }}
                >
                  <Text style={[styles.compactPillText, isSelected && styles.compactPillTextActive]}>
                    {displayLabel}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* DEEP DETAIL MODE: Collapsed Drawer */}
        <TouchableOpacity
          style={styles.accordionToggle}
          onPress={() => setShowAdvanced(!showAdvanced)}
          activeOpacity={0.8}
        >
          <View style={styles.accordionLeft}>
            <Ionicons
              name={showAdvanced ? 'remove-circle-outline' : 'add-circle-outline'}
              size={18}
              color={theme.colors.primary}
            />
            <Text style={styles.accordionText}>
              {showAdvanced ? 'Hide Details' : '+ Add Vendor, Invoice & Notes'}
            </Text>
          </View>
          <Ionicons
            name={showAdvanced ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={theme.colors.textMuted}
          />
        </TouchableOpacity>

        {showAdvanced && (
          <View style={styles.drawerCard}>
            {/* Vendor Selector */}
            {vendors.length > 0 ? (
              <View style={styles.drawerBlock}>
                <Text style={styles.inputLabel}>Vendor Directory</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.vendorScroll}>
                  {vendors.map((v) => {
                    const isSelected = vendorId === v.id;
                    return (
                      <TouchableOpacity
                        key={v.id}
                        style={[styles.vendorChip, isSelected && styles.vendorChipActive]}
                        onPress={() => setVendorId(isSelected ? '' : v.id)}
                      >
                        <Text
                          style={[styles.vendorChipText, isSelected && styles.vendorChipTextActive]}
                        >
                          {v.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {/* Invoice / Bill Number */}
            <View style={styles.drawerBlock}>
              <Text style={styles.inputLabel}>Invoice / Bill Number</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. INV-2026-0042"
                placeholderTextColor={theme.colors.textMuted}
                value={billNumber}
                onChangeText={setBillNumber}
              />
            </View>

            {/* Notes */}
            <View style={styles.drawerBlock}>
              <Text style={styles.inputLabel}>Notes</Text>
              <TextInput
                style={[styles.textInput, { height: 60, textAlignVertical: 'top' }]}
                placeholder="Optional expense notes..."
                placeholderTextColor={theme.colors.textMuted}
                multiline
                value={notes}
                onChangeText={setNotes}
              />
            </View>
          </View>
        )}
      </ScrollView>

      {/* STICKY BOTTOM CTA BAR */}
      <View style={styles.stickyBottomBar}>
        <TouchableOpacity
          style={[styles.stickyButton, loading && styles.stickyButtonDisabled]}
          onPress={handleSubmit}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : (
            <>
              <Ionicons name="checkmark-circle" size={20} color="#ffffff" />
              <Text style={styles.stickyButtonText}>
                {submitLabel} · ₹{finalTotal.toLocaleString('en-IN')}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* SMART SMS PASTE MODAL */}
      <Modal
        visible={pasteModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setPasteModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <Ionicons name="sparkles" size={18} color="#F59E0B" />
                <Text style={styles.modalTitle}>Paste Bank SMS or UPI Alert</Text>
              </View>
              <TouchableOpacity
                onPress={() => setPasteModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.modalInput}
              multiline
              placeholder="e.g. Paid Rs. 450 to Starbucks on UPI Ref 92837..."
              placeholderTextColor={theme.colors.textMuted}
              value={rawText}
              onChangeText={setRawText}
              autoFocus
            />

            <TouchableOpacity
              style={styles.modalParseBtn}
              onPress={handleParseText}
              disabled={parsing}
              activeOpacity={0.8}
            >
              {parsing ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <>
                  <Ionicons name="flash" size={16} color="#ffffff" />
                  <Text style={styles.modalParseBtnText}>Auto-Extract Details</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: theme.spacing.lg,
    paddingBottom: 110, // room for sticky CTA
  },
  topActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  magicPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    borderRadius: theme.radius.pill,
    paddingVertical: 5,
    paddingHorizontal: 12,
  },
  magicPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#F59E0B',
  },
  heroAmountCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.cardBorder,
    alignItems: 'center',
    marginBottom: 16,
  },
  heroLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  heroInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
    maxWidth: '90%',
  },
  heroCurrencySymbol: {
    fontSize: 34,
    fontWeight: '800',
    color: theme.colors.textSecondary,
    marginRight: 6,
  },
  heroInput: {
    fontSize: 42,
    fontWeight: '800',
    color: theme.colors.text,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    minWidth: 100,
  },
  quickChipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  quickChip: {
    backgroundColor: theme.colors.cardElevated,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: theme.radius.pill,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  clearChip: {
    backgroundColor: 'rgba(255, 87, 87, 0.12)',
    borderColor: 'rgba(255, 87, 87, 0.25)',
  },
  clearChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.outflow,
  },
  fieldBlock: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: theme.colors.inputBackground,
    borderWidth: 1,
    borderColor: theme.colors.inputBorder,
    borderRadius: theme.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: theme.colors.text,
  },
  dateAndPayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compactPill: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.cardElevated,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  compactPillActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  compactPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  compactPillTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  compactDateInput: {
    flex: 1,
    backgroundColor: theme.colors.inputBackground,
    borderWidth: 1,
    borderColor: theme.colors.inputBorder,
    borderRadius: theme.radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    color: theme.colors.text,
    fontVariant: ['tabular-nums'],
  },
  accordionToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.cardBorder,
    borderRadius: theme.radius.md,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 6,
    marginBottom: 10,
  },
  accordionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accordionText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  drawerCard: {
    backgroundColor: theme.colors.cardElevated,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.cardBorder,
    marginBottom: 16,
  },
  drawerBlock: {
    marginBottom: 14,
  },
  vendorScroll: {
    flexDirection: 'row',
  },
  vendorChip: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.inputBackground,
    borderWidth: 1,
    borderColor: theme.colors.inputBorder,
    marginRight: 8,
  },
  vendorChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  vendorChipText: {
    fontSize: 12,
    fontWeight: '500',
    color: theme.colors.textSecondary,
  },
  vendorChipTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  stickyBottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.background,
    borderTopWidth: 1,
    borderTopColor: theme.colors.cardBorder,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 14,
  },
  stickyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
    paddingVertical: 15,
    borderRadius: theme.radius.md,
    gap: 8,
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  stickyButtonDisabled: {
    opacity: 0.6,
  },
  stickyButtonText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
    fontVariant: ['tabular-nums'],
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: theme.colors.card,
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
    padding: theme.spacing.xl,
    borderTopWidth: 1,
    borderColor: theme.colors.cardBorder,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalInput: {
    backgroundColor: theme.colors.inputBackground,
    borderWidth: 1,
    borderColor: theme.colors.inputBorder,
    borderRadius: theme.radius.md,
    padding: 12,
    fontSize: 13,
    color: theme.colors.text,
    height: 100,
    textAlignVertical: 'top',
    marginBottom: 16,
  },
  modalParseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D97706',
    paddingVertical: 14,
    borderRadius: theme.radius.md,
    gap: 8,
  },
  modalParseBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
});
