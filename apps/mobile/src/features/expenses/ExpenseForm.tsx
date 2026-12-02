import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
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
  KeyboardAvoidingView as RNKeyboardAvoidingView,
  Keyboard,
  Platform,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Category } from '@expense-tracker/shared';
import { fetchFromApi, parseAmountInput, subscribeDataSync } from '../../services/api';
import { categoryService } from '../../services/categoryService';
import { theme } from '../../theme/colors';
import { useTheme } from '../../context/ThemeContext';
import { ExpenseItem, expenseService } from './expenseService';
import { HierarchicalCategoryPicker } from '../../components/HierarchicalCategoryPicker';
import {
  CalendarDatePickerModal,
  formatReadableDate,
  toIsoDateString,
} from '../../components/CalendarDatePickerModal';
import { useAuth } from '../../context/AuthContext';

const KeyboardAvoidingView = RNKeyboardAvoidingView as any;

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
  const { user, isAuthenticated } = useAuth();
  const { colors } = useTheme();
  const scrollRef = useRef<any>(null);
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
    initialValues?.expenseDate || toIsoDateString(new Date()),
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
  const [calendarOpen, setCalendarOpen] = useState(false);

  // Smart Paste Modal State
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [rawText, setRawText] = useState('');
  const [parsing, setParsing] = useState(false);

  const loadCategories = useCallback(() => {
    if (!isAuthenticated || !user?.id) {
      setCategories([]);
      return;
    }
    categoryService
      .getAll()
      .then((cats) => {
        setCategories(cats);
        if (cats.length > 0) {
          setCategoryId((prev) => {
            const matched = prev ? cats.find((c) => c.id === prev) : undefined;
            const target = matched || cats[0];
            const subs = target.subCategories || [];
            const gen = subs.find((s) => s.name.toLowerCase() === 'general');
            const fallbackSubId = gen?.id || subs[0]?.id || '';
            setSubCategoryId((prevSub) =>
              prevSub && subs.some((s) => s.id === prevSub) ? prevSub : fallbackSubId,
            );
            return target.id;
          });
        }
      })
      .catch(() => {});
  }, [isAuthenticated, user?.id]);

  const loadFormOptions = useCallback(() => {
    if (!isAuthenticated || !user?.id) {
      setCategories([]);
      setVendors([]);
      setCategoryId('');
      setSubCategoryId('');
      return;
    }
    loadCategories();
    fetchFromApi<Vendor[]>('/vendors')
      .then((vens) => setVendors(vens))
      .catch(() => {});
  }, [isAuthenticated, user?.id, loadCategories]);

  useEffect(() => {
    loadFormOptions();
  }, [loadFormOptions]);

  useEffect(() => {
    return subscribeDataSync(() => {
      loadFormOptions();
    });
  }, [loadFormOptions]);

  useFocusEffect(
    useCallback(() => {
      loadFormOptions();
    }, [loadFormOptions]),
  );

  const activeCategory = categories.find((c) => c.id === categoryId);

  const finalTotal = useMemo(() => {
    const parsed = parseAmountInput(amountStr);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.round((parsed + Number.EPSILON) * 100) / 100;
  }, [amountStr]);

  const addPresetAmount = (val: number) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    const parsed = parseAmountInput(amountStr);
    const cur = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    setAmountStr(String(cur + val));
  };

  const handleParseText = async () => {
    if (!isAuthenticated) {
      Alert.alert('Sign In Required', 'Please sign in from the Settings tab first.');
      return;
    }
    if (!rawText.trim()) {
      Alert.alert('Empty Message', 'Paste your bank SMS or UPI transaction alert.');
      return;
    }
    setParsing(true);
    try {
      const parsed = await expenseService.parseText(rawText);
      if (parsed) {
        if (parsed.amount) setAmountStr(String(parsed.amount));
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
        } catch {}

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
    if (!isAuthenticated) {
      await onSubmit({});
      return;
    }
    const rawParsed = parseAmountInput(amountStr);
    if (!Number.isFinite(rawParsed) || finalTotal <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid positive number.');
      return;
    }
    if (finalTotal > 100_000_000) {
      Alert.alert('Amount Too Large', 'Please verify the amount is under ₹10,00,00,000.');
      return;
    }
    if (!categoryId) {
      Alert.alert('Required Field', 'Please select a category.');
      return;
    }

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}

    Keyboard.dismiss();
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

  const todayStr = toIsoDateString(new Date());
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = toIsoDateString(yesterday);

  return (
    <KeyboardAvoidingView
      style={[styles.outerContainer, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 96 : 0}
    >
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        {/* Top Header Row with Smart Paste Action */}
        <View style={styles.topActionRow}>
          <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>
            Quick Expense Log
          </Text>
          <TouchableOpacity
            style={[styles.magicPill, { backgroundColor: colors.primaryLight, borderColor: colors.border }]}
            onPress={() => {
              Keyboard.dismiss();
              setPasteModalOpen(true);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="sparkles" size={14} color={colors.accent} />
            <Text style={[styles.magicPillText, { color: colors.accent }]}>Paste SMS</Text>
          </TouchableOpacity>
        </View>

        {/* Hero Borderless Amount Input */}
        <View style={[styles.heroAmountCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <Text style={[styles.heroLabel, { color: colors.textMuted }]}>ENTER AMOUNT</Text>
          <View style={styles.heroInputRow}>
            <Text style={[styles.heroCurrencySymbol, { color: colors.textSecondary }]}>₹</Text>
            <TextInput
              style={[
                styles.heroInput,
                { color: colors.text },
                amountStr.length > 8 && { fontSize: 26 },
                amountStr.length > 6 && amountStr.length <= 8 && { fontSize: 32 },
              ]}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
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
                style={[styles.quickChip, { backgroundColor: colors.cardElevated, borderColor: colors.border }]}
                onPress={() => addPresetAmount(val)}
                activeOpacity={0.7}
              >
                <Text style={[styles.quickChipText, { color: colors.textSecondary }]}>+{val}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={[
                styles.quickChip,
                styles.clearChip,
                { backgroundColor: colors.dangerLight, borderColor: colors.border },
              ]}
              onPress={() => {
                try {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                } catch {}
                setAmountStr('');
              }}
              activeOpacity={0.7}
            >
              <Text style={[styles.clearChipText, { color: colors.outflow }]}>Clear</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Where or What / Merchant */}
        <View style={styles.fieldBlock}>
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Where or what?</Text>
          <TextInput
            style={[
              styles.textInput,
              {
                backgroundColor: colors.inputBackground,
                borderColor: colors.inputBorder,
                color: colors.text,
              },
            ]}
            placeholder="e.g. Starbucks, Uber, Swiggy, AWS"
            placeholderTextColor={colors.textMuted}
            value={description}
            onChangeText={setDescription}
            returnKeyType="done"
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
            accentColor={colors.primary}
          />
        </View>

        {/* Date (Calendar Selector) & Payment Mode */}
        <View style={styles.fieldBlock}>
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Date & Payment Mode</Text>
          <View style={styles.dateAndPayRow}>
            <TouchableOpacity
              style={[
                styles.compactPill,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
                expenseDate === todayStr && { backgroundColor: colors.primaryLight, borderColor: colors.primary },
              ]}
              onPress={() => {
                Keyboard.dismiss();
                try {
                  Haptics.selectionAsync();
                } catch {}
                setExpenseDate(todayStr);
              }}
            >
              <Text
                style={[
                  styles.compactPillText,
                  { color: colors.textSecondary },
                  expenseDate === todayStr && { color: colors.accent, fontWeight: '700' },
                ]}
              >
                Today
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.compactPill,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
                expenseDate === yesterdayStr && { backgroundColor: colors.primaryLight, borderColor: colors.primary },
              ]}
              onPress={() => {
                Keyboard.dismiss();
                try {
                  Haptics.selectionAsync();
                } catch {}
                setExpenseDate(yesterdayStr);
              }}
            >
              <Text
                style={[
                  styles.compactPillText,
                  { color: colors.textSecondary },
                  expenseDate === yesterdayStr && { color: colors.accent, fontWeight: '700' },
                ]}
              >
                Yesterday
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.calendarBtn,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
                expenseDate !== todayStr &&
                  expenseDate !== yesterdayStr && {
                    backgroundColor: colors.primaryLight,
                    borderColor: colors.primary,
                  },
              ]}
              onPress={() => {
                Keyboard.dismiss();
                setCalendarOpen(true);
              }}
              activeOpacity={0.75}
            >
              <Ionicons name="calendar-outline" size={14} color={colors.accent} />
              <Text style={[styles.calendarBtnText, { color: colors.text }]} numberOfLines={1}>
                {formatReadableDate(expenseDate)}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Payment Mode Pills */}
          <View style={[styles.dateAndPayRow, { marginTop: 8 }]}>
            {['UPI / GPay / PhonePe', 'Cash', 'Credit Card'].map((pm) => {
              const isSelected = paymentMethod === pm;
              const displayLabel = pm.includes('UPI') ? 'UPI' : pm;
              return (
                <TouchableOpacity
                  key={pm}
                  style={[
                    styles.compactPill,
                    { backgroundColor: colors.card, borderColor: colors.cardBorder },
                    isSelected && { backgroundColor: colors.primaryLight, borderColor: colors.primary },
                  ]}
                  onPress={() => {
                    Keyboard.dismiss();
                    try {
                      Haptics.selectionAsync();
                    } catch {}
                    setPaymentMethod(pm);
                  }}
                >
                  <Text
                    style={[
                      styles.compactPillText,
                      { color: colors.textSecondary },
                      isSelected && { color: colors.accent, fontWeight: '700' },
                    ]}
                  >
                    {displayLabel}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* DEEP DETAIL MODE: Collapsed Drawer */}
        <TouchableOpacity
          style={[styles.accordionToggle, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
          onPress={() => {
            const next = !showAdvanced;
            setShowAdvanced(next);
            if (next) {
              setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
            }
          }}
          activeOpacity={0.8}
        >
          <View style={styles.accordionLeft}>
            <Ionicons
              name={showAdvanced ? 'remove-circle-outline' : 'add-circle-outline'}
              size={18}
              color={colors.accent}
            />
            <Text style={[styles.accordionText, { color: colors.textSecondary }]}>
              {showAdvanced ? 'Hide Details' : '+ Add Vendor, Invoice & Notes'}
            </Text>
          </View>
          <Ionicons
            name={showAdvanced ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={colors.textMuted}
          />
        </TouchableOpacity>

        {showAdvanced && (
          <View style={[styles.drawerCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            {vendors.length > 0 ? (
              <View style={styles.drawerBlock}>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Vendor Directory</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.vendorScroll}>
                  {vendors.map((v) => {
                    const isSelected = vendorId === v.id;
                    return (
                      <TouchableOpacity
                        key={v.id}
                        style={[
                          styles.vendorChip,
                          { backgroundColor: colors.cardElevated, borderColor: colors.border },
                          isSelected && { backgroundColor: colors.primaryLight, borderColor: colors.primary },
                        ]}
                        onPress={() => setVendorId(isSelected ? '' : v.id)}
                      >
                        <Text
                          style={[
                            styles.vendorChipText,
                            { color: colors.textSecondary },
                            isSelected && { color: colors.accent, fontWeight: '700' },
                          ]}
                        >
                          {v.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            <View style={styles.drawerBlock}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Invoice / Bill Number</Text>
              <TextInput
                style={[
                  styles.textInput,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.inputBorder,
                    color: colors.text,
                  },
                ]}
                placeholder="e.g. INV-2026-0042"
                placeholderTextColor={colors.textMuted}
                value={billNumber}
                onChangeText={setBillNumber}
                onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 180)}
              />
            </View>

            <View style={styles.drawerBlock}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Notes</Text>
              <TextInput
                style={[
                  styles.textInput,
                  {
                    height: 68,
                    textAlignVertical: 'top',
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.inputBorder,
                    color: colors.text,
                  },
                ]}
                placeholder="Optional expense notes..."
                placeholderTextColor={colors.textMuted}
                multiline
                value={notes}
                onChangeText={setNotes}
                onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 180)}
              />
            </View>
          </View>
        )}
      </ScrollView>

      {/* Flex Footer CTA Bar (stays cleanly docked above keyboard) */}
      <View style={[styles.stickyBottomBar, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
        <TouchableOpacity
          style={[
            styles.stickyButton,
            { backgroundColor: colors.primary },
            loading && styles.stickyButtonDisabled,
          ]}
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

      {/* Classical Calendar Date Picker */}
      <CalendarDatePickerModal
        visible={calendarOpen}
        value={expenseDate}
        title="Select Expense Date"
        onSelect={setExpenseDate}
        onClose={() => setCalendarOpen(false)}
      />

      {/* SMART SMS PASTE MODAL */}
      <Modal
        visible={pasteModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setPasteModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalSheet, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <Ionicons name="sparkles" size={18} color={colors.accent} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>Paste Bank SMS or UPI Alert</Text>
              </View>
              <TouchableOpacity
                onPress={() => setPasteModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.inputBackground,
                  borderColor: colors.inputBorder,
                  color: colors.text,
                },
              ]}
              multiline
              placeholder="e.g. Paid Rs. 450 to Starbucks on UPI Ref 92837..."
              placeholderTextColor={colors.textMuted}
              value={rawText}
              onChangeText={setRawText}
              autoFocus
            />

            <TouchableOpacity
              style={[styles.modalParseBtn, { backgroundColor: colors.primary }]}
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
        </KeyboardAvoidingView>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: theme.spacing.lg,
    paddingBottom: 28,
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
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  magicPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: theme.radius.pill,
    paddingVertical: 5,
    paddingHorizontal: 12,
  },
  magicPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  heroAmountCard: {
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: 16,
  },
  heroLabel: {
    fontSize: 11,
    fontWeight: '700',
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
    marginRight: 6,
  },
  heroInput: {
    fontSize: 42,
    fontWeight: '800',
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
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: theme.radius.pill,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  clearChip: {},
  clearChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  fieldBlock: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: theme.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  dateAndPayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compactPill: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: theme.radius.md,
    borderWidth: 1,
  },
  compactPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  calendarBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: theme.radius.md,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  calendarBtnText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  accordionToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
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
  },
  drawerCard: {
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    borderWidth: 1,
    marginBottom: 10,
  },
  drawerBlock: {
    marginBottom: 12,
  },
  vendorScroll: {
    flexDirection: 'row',
  },
  vendorChip: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    marginRight: 8,
  },
  vendorChipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  stickyBottomBar: {
    borderTopWidth: 1,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 12,
  },
  stickyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: theme.radius.md,
    gap: 8,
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
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
    padding: theme.spacing.xl,
    borderTopWidth: 1,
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
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: theme.radius.md,
    padding: 12,
    fontSize: 13,
    height: 100,
    textAlignVertical: 'top',
    marginBottom: 16,
  },
  modalParseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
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
