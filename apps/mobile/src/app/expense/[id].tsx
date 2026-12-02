import { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { AmountText, LedgerCard, LedgerRow, theme, useTheme } from '../../theme';
import { CategoryIcon } from '../../components/CategoryIcon';
import { SignInPromptCard } from '../../components/SignInPromptCard';
import { useAuth } from '../../context/AuthContext';
import { expenseService, ExpenseItem } from '../../features/expenses/expenseService';
import { extractGstFromNotes, formatInr } from '../../utils/ledger';

export default function ExpenseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { colors } = useTheme();
  const [expense, setExpense] = useState<ExpenseItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadExpense = useCallback(() => {
    if (authLoading) return;
    if (!isAuthenticated || !user?.id) {
      setExpense(null);
      setLoading(false);
      return;
    }
    if (!id) {
      setLoadError('Invalid expense ID');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    expenseService
      .getById(id)
      .then((item) => setExpense(item))
      .catch((err: any) => setLoadError(err?.message || 'Could not load expense details.'))
      .finally(() => setLoading(false));
  }, [id, authLoading, isAuthenticated, user?.id]);

  useEffect(() => {
    loadExpense();
  }, [loadExpense]);

  const handleDelete = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}

    Alert.alert('Delete Expense', 'Are you sure you want to delete this ledger entry?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!id) return;
          try {
            await expenseService.delete(id);
            try {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            } catch {}
            router.back();
          } catch (err: any) {
            Alert.alert('Delete Error', err?.message || 'Could not delete expense.');
          }
        },
      },
    ]);
  };

  if (!authLoading && !isAuthenticated) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, padding: 16 }]}>
        <SignInPromptCard />
      </View>
    );
  }

  if (loading || authLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primaryInk} />
      </View>
    );
  }

  if (loadError || !expense) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, padding: 24, gap: 12 }]}>
        <Ionicons name="alert-circle-outline" size={38} color={colors.textMuted} />
        <Text style={[styles.errorText, { color: colors.textSecondary }]}>
          {loadError || 'Expense record not found.'}
        </Text>
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.retryBtn, { backgroundColor: colors.primary }]}
            onPress={loadExpense}
          >
            <Text style={[styles.btnText, { color: colors.onPrimary }]}>Retry</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.retryBtn,
              {
                backgroundColor: colors.cardElevated,
                borderWidth: 1,
                borderColor: colors.border,
              },
            ]}
            onPress={() => router.back()}
          >
            <Text style={[styles.btnText, { color: colors.text }]}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const { gst, cleanNotes } = extractGstFromNotes(expense.notes);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      <LedgerCard style={styles.heroCard}>
        <CategoryIcon
          categoryName={expense.categoryName}
          iconOverride={expense.categoryIcon}
          size={46}
        />
        <AmountText
          amount={expense.amount}
          decimals={2}
          tone="expense"
          size="hero"
          style={styles.heroAmount}
        />
        <Text style={[styles.description, { color: colors.text }]} numberOfLines={2}>
          {expense.description || expense.categoryName}
        </Text>
        <Text style={[styles.dateLabel, { color: colors.textMuted }]}>{expense.expenseDate}</Text>
      </LedgerCard>

      <LedgerCard style={styles.detailsCard}>
        <LedgerRow
          title="Date"
          right={<Text style={[styles.detailValue, { color: colors.text }]}>{expense.expenseDate}</Text>}
          showDivider
        />
        <LedgerRow
          title="Category"
          right={
            <Text style={[styles.detailValue, { color: colors.text }]} numberOfLines={1}>
              {expense.categoryName || expense.categoryId}
            </Text>
          }
          showDivider
        />
        {expense.subCategoryName ? (
          <LedgerRow
            title="Sub-Category"
            right={
              <Text style={[styles.detailValue, { color: colors.text }]} numberOfLines={1}>
                {expense.subCategoryName}
              </Text>
            }
            showDivider
          />
        ) : null}
        {gst ? (
          <LedgerRow
            title={`GST Input${gst.gstRate ? ` (${gst.gstRate}%)` : ''}`}
            subtitle={`Base ${formatInr(gst.baseAmount, 2)} + GST ${formatInr(gst.gstAmount, 2)}`}
            right={<AmountText amount={gst.gstAmount} decimals={2} tone="investment" size="sm" />}
            showDivider
          />
        ) : null}
        {expense.vendorName ? (
          <LedgerRow
            title="Vendor"
            right={
              <Text style={[styles.detailValue, { color: colors.text }]} numberOfLines={1}>
                {expense.vendorName}
              </Text>
            }
            showDivider
          />
        ) : null}
        <LedgerRow
          title="Payment Mode"
          right={
            <Text style={[styles.detailValue, { color: colors.text }]} numberOfLines={1}>
              {expense.paymentMethod}
            </Text>
          }
          showDivider={Boolean(expense.billNumber || cleanNotes)}
        />
        {expense.billNumber ? (
          <LedgerRow
            title="Invoice / Bill #"
            right={
              <Text style={[styles.detailValue, { color: colors.text }]} numberOfLines={1}>
                {expense.billNumber}
              </Text>
            }
            showDivider={Boolean(cleanNotes)}
          />
        ) : null}
        {cleanNotes ? (
          <LedgerRow
            title="Notes"
            subtitle={cleanNotes}
            style={{ paddingBottom: 4 }}
          />
        ) : null}
      </LedgerCard>

      <View style={styles.actionRow}>
        <TouchableOpacity
          style={[styles.editButton, { backgroundColor: colors.primary }]}
          onPress={() => {
            try {
              Haptics.selectionAsync();
            } catch {}
            router.push(`/expense/${expense.id}/edit`);
          }}
          activeOpacity={0.82}
        >
          <Ionicons name="create-outline" size={18} color={colors.onPrimary} />
          <Text style={[styles.btnText, { color: colors.onPrimary }]}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.deleteButton,
            { backgroundColor: colors.outflowLight, borderColor: colors.cardBorder },
          ]}
          onPress={handleDelete}
          activeOpacity={0.82}
        >
          <Ionicons name="trash-outline" size={18} color={colors.outflow} />
          <Text style={[styles.btnText, { color: colors.outflow }]}>Delete</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
    paddingBottom: 40,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 6,
  },
  heroAmount: {
    marginTop: 6,
  },
  description: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  dateLabel: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  detailsCard: {
    paddingVertical: 4,
  },
  detailValue: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  editButton: {
    flex: 1.5,
    flexDirection: 'row',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  deleteButton: {
    flex: 1,
    flexDirection: 'row',
    borderWidth: 1,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnText: {
    fontWeight: '700',
    fontSize: 14,
  },
  errorText: {
    fontSize: 14,
    textAlign: 'center',
  },
  retryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
});
