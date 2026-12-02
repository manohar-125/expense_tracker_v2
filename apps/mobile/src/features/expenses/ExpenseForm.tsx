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
import { LedgerCard, theme, useTheme } from '../../theme';
import { ExpenseItem, expenseService } from './expenseService';
import { HierarchicalCategoryPicker } from '../../components/HierarchicalCategoryPicker';
import {
  CalendarDatePickerModal,
  formatReadableDate,
  toIsoDateString,
} from '../../components/CalendarDatePickerModal';
import { useAuth } from '../../context/AuthContext';
import {
  composeNotesWithGst,
  extractGstFromNotes,
  formatInr,
  roundCurrency,
} from '../../utils/ledger';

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

const GST_RATES = [5, 12, 18, 28];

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

  const parsedInitialGst = useMemo(
    () => extractGstFromNotes(initialValues?.notes),
    [initialValues?.notes],
  );

  // 3-second essential fields
  const initialAmount = initialValues?.amount;
  const [amountStr, setAmountStr] = useState(
    initialAmount !== undefined && initialAmount > 0 ? String(initialAmount) : '',
  );
  const [description, setDescription] = useState(initialValues?.description || '');
  const [categoryId, setCategoryId] = useState(initialValues?.categoryId || '');
  const [subCategoryId, setSubCategoryId] = useState(initialValues?.subCategoryId || '');
  const [expenseDate, setExpenseDate] = useState(
    initialValues?.expenseDate || toIsoDateString(new Date()),
  );
  const [paymentMethod, setPaymentMethod] = useState(
    initialValues?.paymentMethod || 'UPI / GPay / PhonePe',
  );

  // Collapsible Drawer fields (GST, Vendor, Invoice, Notes)
  const [gstRate, setGstRate] = useState<number | null>(parsedInitialGst.gst?.gstRate ?? null);
  const [baseAmountStr, setBaseAmountStr] = useState(
    parsedInitialGst.gst?.baseAmount ? String(parsedInitialGst.gst.baseAmount) : '',
  );
  const [gstAmountStr, setGstAmountStr] = useState(
    parsedInitialGst.gst?.gstAmount ? String(parsedInitialGst.gst.gstAmount) : '',
  );
  const [vendorId, setVendorId] = useState(initialValues?.vendorId || '');
  const [billNumber, setBillNumber] = useState(initialValues?.billNumber || '');
  const [notes, setNotes] = useState(parsedInitialGst.cleanNotes);

  const [showDetails, setShowDetails] = useState(
    Boolean(
      parsedInitialGst.gst ||
        initialValues?.vendorId ||
        initialValues?.billNumber ||
        parsedInitialGst.cleanNotes,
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
    return roundCurrency(parsed);
  }, [amountStr]);

  const parsedBase = useMemo(() => {
    const v = parseAmountInput(baseAmountStr);
    return Number.isFinite(v) && v > 0 ? roundCurrency(v) : 0;
  }, [baseAmountStr]);

  const parsedGst = useMemo(() => {
    const v = parseAmountInput(gstAmountStr);
    return Number.isFinite(v) && v > 0 ? roundCurrency(v) : 0;
  }, [gstAmountStr]);

  const handleSelectGstRate = (rate: number | null) => {
    try {
      Haptics.selectionAsync();
    } catch {}

    if (rate === null) {
      setGstRate(null);
      setBaseAmountStr('');
      setGstAmountStr('');
      return;
    }

    setGstRate(rate);
    const currentBase = parsedBase > 0 ? parsedBase : finalTotal;
    if (currentBase > 0) {
      const gstVal = roundCurrency((currentBase * rate) / 100);
      const totalVal = roundCurrency(currentBase + gstVal);
      setBaseAmountStr(String(currentBase));
      setGstAmountStr(String(gstVal));
      setAmountStr(String(totalVal));
    }
  };

  const handleBaseAmountChange = (text: string) => {
    setBaseAmountStr(text);
    const baseVal = parseAmountInput(text);
    if (!Number.isFinite(baseVal) || baseVal <= 0) {
      if (gstRate !== null) {
        setGstAmountStr('');
      }
      return;
    }
    const gstVal =
      gstRate !== null ? roundCurrency((baseVal * gstRate) / 100) : parsedGst;
    if (gstRate !== null) {
      setGstAmountStr(String(gstVal));
    }
    setAmountStr(String(roundCurrency(baseVal + gstVal)));
  };

  const handleGstAmountChange = (text: string) => {
    setGstAmountStr(text);
    setGstRate(null);
    const gstVal = parseAmountInput(text);
    const cleanGst = Number.isFinite(gstVal) && gstVal > 0 ? roundCurrency(gstVal) : 0;
    const baseVal = parsedBase > 0 ? parsedBase : finalTotal;
    if (baseVal > 0) {
      if (parsedBase <= 0) setBaseAmountStr(String(baseVal));
      setAmountStr(String(roundCurrency(baseVal + cleanGst)));
    }
  };

  const addPresetAmount = (val: number) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    const parsed = parseAmountInput(amountStr);
    const cur = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    setAmountStr(String(cur + val));
    if (gstRate !== null || parsedGst > 0) {
      setGstRate(null);
      setBaseAmountStr('');
      setGstAmountStr('');
    }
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

    const hasGst = parsedGst > 0;
    const effectiveBase = parsedBase > 0 ? parsedBase : Math.max(0, roundCurrency(finalTotal - parsedGst));
    const finalNotes = composeNotesWithGst(
      notes,
      hasGst
        ? {
            baseAmount: effectiveBase,
            gstAmount: parsedGst,
            gstRate,
          }
        : null,
    );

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
        notes: finalNotes,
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
        {/* 3-Second Essential Hero Amount Card */}
        <LedgerCard style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <Text style={[styles.heroLabel, { color: colors.textMuted }]}>AMOUNT (INR)</Text>
            <TouchableOpacity
              style={[
                styles.magicPill,
                { backgroundColor: colors.cardElevated, borderColor: colors.border },
              ]}
              onPress={() => {
                Keyboard.dismiss();
                setPasteModalOpen(true);
              }}
              activeOpacity={0.78}
            >
              <Ionicons name="sparkles-outline" size={13} color={colors.primaryInk} />
              <Text style={[styles.magicPillText, { color: colors.primaryInk }]}>Paste SMS</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.heroInputRow}>
            <Text style={[styles.heroCurrencySymbol, { color: colors.outflow }]}>₹</Text>
            <TextInput
              style={[
                styles.heroInput,
                { color: colors.text },
                amountStr.length > 8 && { fontSize: 28 },
                amountStr.length > 6 && amountStr.length <= 8 && { fontSize: 34 },
              ]}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              value={amountStr}
              onChangeText={(val) => {
                setAmountStr(val);
                if (gstRate !== null || parsedGst > 0) {
                  setGstRate(null);
                  setBaseAmountStr('');
                  setGstAmountStr('');
                }
              }}
              autoFocus={!initialValues}
            />
          </View>

          <View style={styles.quickChipsRow}>
            {[100, 500, 1000, 2000].map((val) => (
              <TouchableOpacity
                key={val}
                style={[
                  styles.quickChip,
                  { backgroundColor: colors.cardElevated, borderColor: colors.borderLight },
                ]}
                onPress={() => addPresetAmount(val)}
                activeOpacity={0.72}
              >
                <Text style={[styles.quickChipText, { color: colors.textSecondary }]}>
                  +{val}
                </Text>
              </TouchableOpacity>
            ))}
            {amountStr.length > 0 ? (
              <TouchableOpacity
                style={[
                  styles.quickChip,
                  { backgroundColor: colors.outflowLight, borderColor: colors.borderLight },
                ]}
                onPress={() => {
                  try {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  } catch {}
                  setAmountStr('');
                  setBaseAmountStr('');
                  setGstAmountStr('');
                  setGstRate(null);
                }}
                activeOpacity={0.72}
              >
                <Text style={[styles.clearChipText, { color: colors.outflow }]}>Clear</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </LedgerCard>

        {/* Essential Details Card */}
        <LedgerCard style={styles.essentialsCard}>
          <View style={styles.fieldBlock}>
            <Text style={[styles.inputLabel, { color: colors.textMuted }]}>MERCHANT / ITEM</Text>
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

          <HierarchicalCategoryPicker
            categories={categories}
            selectedCategoryId={categoryId}
            selectedSubCategoryId={subCategoryId}
            onSelectCategory={(catId) => setCategoryId(catId)}
            onSelectSubCategory={(subId) => setSubCategoryId(subId)}
            onCategoryAdded={loadCategories}
            accentColor={colors.primary}
          />

          <View style={styles.fieldBlock}>
            <Text style={[styles.inputLabel, { color: colors.textMuted }]}>DATE & PAYMENT</Text>
            <View style={styles.dateAndPayRow}>
              <TouchableOpacity
                style={[
                  styles.compactPill,
                  { backgroundColor: colors.cardElevated, borderColor: colors.border },
                  expenseDate === todayStr && {
                    backgroundColor: colors.primaryLight,
                    borderColor: colors.primary,
                  },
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
                    { color: expenseDate === todayStr ? colors.primaryInk : colors.textSecondary },
                  ]}
                >
                  Today
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.compactPill,
                  { backgroundColor: colors.cardElevated, borderColor: colors.border },
                  expenseDate === yesterdayStr && {
                    backgroundColor: colors.primaryLight,
                    borderColor: colors.primary,
                  },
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
                    {
                      color:
                        expenseDate === yesterdayStr ? colors.primaryInk : colors.textSecondary,
                    },
                  ]}
                >
                  Yesterday
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.calendarBtn,
                  { backgroundColor: colors.cardElevated, borderColor: colors.border },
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
                <Ionicons name="calendar-outline" size={14} color={colors.primaryInk} />
                <Text style={[styles.calendarBtnText, { color: colors.text }]} numberOfLines={1}>
                  {formatReadableDate(expenseDate)}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.dateAndPayRow}>
              {['UPI / GPay / PhonePe', 'Cash', 'Credit Card'].map((pm) => {
                const isSelected = paymentMethod === pm;
                const displayLabel = pm.includes('UPI') ? 'UPI' : pm;
                return (
                  <TouchableOpacity
                    key={pm}
                    style={[
                      styles.compactPill,
                      { flex: 1, alignItems: 'center' },
                      { backgroundColor: colors.cardElevated, borderColor: colors.border },
                      isSelected && {
                        backgroundColor: colors.primaryLight,
                        borderColor: colors.primary,
                      },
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
                        { color: isSelected ? colors.primaryInk : colors.textSecondary },
                      ]}
                      numberOfLines={1}
                    >
                      {displayLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </LedgerCard>

        {/* Collapsible Drawer: GST (Base + GST = Total), Vendor, Invoice & Notes */}
        <TouchableOpacity
          style={[
            styles.accordionToggle,
            { backgroundColor: colors.card, borderColor: colors.cardBorder },
          ]}
          onPress={() => {
            const next = !showDetails;
            setShowDetails(next);
            if (next) {
              setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
            }
          }}
          activeOpacity={0.8}
        >
          <View style={styles.accordionLeft}>
            <Ionicons
              name={showDetails ? 'chevron-up-circle-outline' : 'add-circle-outline'}
              size={18}
              color={colors.brass}
            />
            <Text
              style={[styles.accordionText, { color: colors.text }]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {showDetails ? 'Hide GST, Vendor & Invoice' : 'GST, Vendor, Invoice & Notes'}
            </Text>
          </View>
          {parsedGst > 0 ? (
            <View style={[styles.gstTagPill, { backgroundColor: colors.brassLight }]}>
              <Text style={[styles.gstTagText, { color: colors.brass }]}>
                GST {formatInr(parsedGst)}
              </Text>
            </View>
          ) : (
            <Ionicons
              name={showDetails ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={colors.textMuted}
            />
          )}
        </TouchableOpacity>

        {showDetails ? (
          <LedgerCard style={styles.drawerCard}>
            {/* GST (Base + GST = Total) */}
            <View style={styles.drawerBlock}>
              <View style={styles.gstHeaderRow}>
                <Text style={[styles.inputLabel, { color: colors.textMuted, marginBottom: 0 }]}>
                  GST INPUT (BASE + GST = TOTAL)
                </Text>
                {parsedGst > 0 ? (
                  <Text style={[styles.gstEquation, { color: colors.brass }]} numberOfLines={1}>
                    {formatInr(parsedBase > 0 ? parsedBase : finalTotal - parsedGst)} +{' '}
                    {formatInr(parsedGst)} = {formatInr(finalTotal)}
                  </Text>
                ) : null}
              </View>

              <View style={styles.gstRatesRow}>
                <TouchableOpacity
                  style={[
                    styles.gstRateChip,
                    { backgroundColor: colors.cardElevated, borderColor: colors.border },
                    gstRate === null && parsedGst === 0 && {
                      backgroundColor: colors.primary,
                      borderColor: colors.primary,
                    },
                  ]}
                  onPress={() => handleSelectGstRate(null)}
                >
                  <Text
                    style={[
                      styles.gstRateText,
                      {
                        color:
                          gstRate === null && parsedGst === 0
                            ? colors.onPrimary
                            : colors.textSecondary,
                      },
                    ]}
                  >
                    None
                  </Text>
                </TouchableOpacity>

                {GST_RATES.map((rate) => {
                  const isSel = gstRate === rate;
                  return (
                    <TouchableOpacity
                      key={rate}
                      style={[
                        styles.gstRateChip,
                        { backgroundColor: colors.cardElevated, borderColor: colors.border },
                        isSel && {
                          backgroundColor: colors.brass,
                          borderColor: colors.brass,
                        },
                      ]}
                      onPress={() => handleSelectGstRate(rate)}
                    >
                      <Text
                        style={[
                          styles.gstRateText,
                          { color: isSel ? colors.onPrimary : colors.textSecondary },
                        ]}
                      >
                        {rate}%
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.gstInputsRow}>
                <View style={styles.gstInputCol}>
                  <Text style={[styles.subFieldLabel, { color: colors.textSecondary }]}>
                    Base Amount (₹)
                  </Text>
                  <TextInput
                    style={[
                      styles.textInput,
                      styles.tabularInput,
                      {
                        backgroundColor: colors.inputBackground,
                        borderColor: colors.inputBorder,
                        color: colors.text,
                      },
                    ]}
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="decimal-pad"
                    value={baseAmountStr}
                    onChangeText={handleBaseAmountChange}
                  />
                </View>

                <View style={styles.gstInputCol}>
                  <Text style={[styles.subFieldLabel, { color: colors.textSecondary }]}>
                    GST Amount (₹)
                  </Text>
                  <TextInput
                    style={[
                      styles.textInput,
                      styles.tabularInput,
                      {
                        backgroundColor: colors.inputBackground,
                        borderColor: colors.inputBorder,
                        color: colors.text,
                      },
                    ]}
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="decimal-pad"
                    value={gstAmountStr}
                    onChangeText={handleGstAmountChange}
                  />
                </View>
              </View>
            </View>

            {/* Vendor Directory */}
            {vendors.length > 0 ? (
              <View style={styles.drawerBlock}>
                <Text style={[styles.inputLabel, { color: colors.textMuted }]}>VENDOR</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.vendorRow}>
                    {vendors.map((v) => {
                      const isSelected = vendorId === v.id;
                      return (
                        <TouchableOpacity
                          key={v.id}
                          style={[
                            styles.vendorChip,
                            { backgroundColor: colors.cardElevated, borderColor: colors.border },
                            isSelected && {
                              backgroundColor: colors.primaryLight,
                              borderColor: colors.primary,
                            },
                          ]}
                          onPress={() => setVendorId(isSelected ? '' : v.id)}
                        >
                          <Text
                            style={[
                              styles.vendorChipText,
                              { color: isSelected ? colors.primaryInk : colors.textSecondary },
                            ]}
                          >
                            {v.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            ) : null}

            {/* Invoice / Bill Number */}
            <View style={styles.drawerBlock}>
              <Text style={[styles.inputLabel, { color: colors.textMuted }]}>INVOICE / BILL #</Text>
              <TextInput
                style={[
                  styles.textInput,
                  styles.tabularInput,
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

            {/* Notes */}
            <View style={styles.drawerBlock}>
              <Text style={[styles.inputLabel, { color: colors.textMuted }]}>NOTES</Text>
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
                placeholder="Optional ledger notes..."
                placeholderTextColor={colors.textMuted}
                multiline
                value={notes}
                onChangeText={setNotes}
                onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 180)}
              />
            </View>
          </LedgerCard>
        ) : null}
      </ScrollView>

      {/* Docked Submit Bar */}
      <View
        style={[
          styles.stickyBottomBar,
          { backgroundColor: colors.card, borderTopColor: colors.cardBorder },
        ]}
      >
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
            <ActivityIndicator color={colors.onPrimary} size="small" />
          ) : (
            <>
              <Ionicons name="checkmark-circle-outline" size={18} color={colors.onPrimary} />
              <Text
                style={[styles.stickyButtonText, { color: colors.onPrimary }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {submitLabel} · {formatInr(finalTotal)}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <CalendarDatePickerModal
        visible={calendarOpen}
        value={expenseDate}
        title="Select Expense Date"
        onSelect={setExpenseDate}
        onClose={() => setCalendarOpen(false)}
      />

      {/* Smart SMS Paste Modal */}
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
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.card, borderColor: colors.cardBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <Ionicons name="sparkles-outline" size={18} color={colors.primaryInk} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  Paste Bank SMS or UPI Alert
                </Text>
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
              activeOpacity={0.82}
            >
              {parsing ? (
                <ActivityIndicator color={colors.onPrimary} size="small" />
              ) : (
                <>
                  <Ionicons name="flash-outline" size={16} color={colors.onPrimary} />
                  <Text style={[styles.modalParseBtnText, { color: colors.onPrimary }]}>
                    Extract Details
                  </Text>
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
    paddingBottom: 24,
    gap: theme.spacing.md,
  },
  heroCard: {
    alignItems: 'center',
    gap: 10,
  },
  heroTopRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  magicPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 9999,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  magicPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  heroInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '92%',
  },
  heroCurrencySymbol: {
    fontSize: 32,
    fontWeight: '800',
    marginRight: 4,
  },
  heroInput: {
    fontSize: 40,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    minWidth: 100,
  },
  quickChipsRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  quickChip: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 9999,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  clearChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  essentialsCard: {
    gap: 14,
  },
  fieldBlock: {
    gap: 8,
  },
  inputLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  subFieldLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  tabularInput: {
    fontVariant: ['tabular-nums'],
  },
  dateAndPayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compactPill: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  compactPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  calendarBtn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  calendarBtnText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  accordionToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 8,
  },
  accordionLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accordionText: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  gstTagPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    flexShrink: 0,
  },
  gstTagText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  drawerCard: {
    gap: 14,
  },
  drawerBlock: {
    gap: 6,
  },
  gstHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  gstEquation: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  gstRatesRow: {
    flexDirection: 'row',
    gap: 6,
  },
  gstRateChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gstRateText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  gstInputsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  gstInputCol: {
    flex: 1,
  },
  vendorRow: {
    flexDirection: 'row',
    gap: 8,
  },
  vendorChip: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 9999,
    borderWidth: 1,
  },
  vendorChipText: {
    fontSize: 12,
    fontWeight: '600',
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
    paddingVertical: 13,
    borderRadius: 10,
    gap: 8,
  },
  stickyButtonDisabled: {
    opacity: 0.6,
  },
  stickyButtonText: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 20, 23, 0.65)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 20,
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
    flex: 1,
    minWidth: 0,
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
    borderRadius: 10,
    padding: 12,
    fontSize: 13,
    height: 100,
    textAlignVertical: 'top',
    marginBottom: 14,
  },
  modalParseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 10,
    gap: 8,
  },
  modalParseBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
