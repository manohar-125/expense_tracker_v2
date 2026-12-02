import { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { CategoryIcon } from '../../components/CategoryIcon';
import { SignInPromptCard } from '../../components/SignInPromptCard';
import { theme } from '../../theme/colors';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { expenseService, ExpenseItem } from '../../features/expenses/expenseService';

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

    Alert.alert('Delete Expense', 'Are you sure you want to delete this expense record?', [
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
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loading, { color: colors.textMuted, marginTop: 10 }]}>
          Loading expense details...
        </Text>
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
            <Text style={styles.editButtonText}>Retry</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.retryBtn, { backgroundColor: colors.cardElevated, borderWidth: 1, borderColor: colors.border }]}
            onPress={() => router.back()}
          >
            <Text style={[styles.editButtonText, { color: colors.text }]}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const finalTotal = expense.amount;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      <View style={[styles.heroCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
        <CategoryIcon categoryName={expense.categoryName} size={48} />
        <Text
          style={[styles.amount, { color: colors.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          ₹{finalTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </Text>
        <Text style={[styles.description, { color: colors.textSecondary }]} numberOfLines={2}>
          {expense.description || expense.categoryName}
        </Text>
        <Text style={[styles.idLabel, { color: colors.textMuted }]}>{expense.expenseDate}</Text>
      </View>

      <View style={[styles.detailsCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
        <DetailRow icon="calendar-outline" label="Date" value={expense.expenseDate} />
        <DetailRow
          icon="folder-outline"
          label="Category"
          value={expense.categoryName || expense.categoryId}
        />
        {Boolean(expense.subCategoryName) ? (
          <DetailRow
            icon="git-commit-outline"
            label="Sub-Category"
            value={expense.subCategoryName || ''}
          />
        ) : null}
        {Boolean(expense.vendorName) ? (
          <DetailRow icon="business-outline" label="Vendor" value={expense.vendorName || ''} />
        ) : null}
        <DetailRow icon="wallet-outline" label="Payment Mode" value={expense.paymentMethod} />
        <DetailRow
          icon="checkmark-done-circle-outline"
          label="Payment Status"
          value={expense.paymentStatus}
        />

        {Boolean(expense.billNumber) ? (
          <DetailRow
            icon="document-text-outline"
            label="Bill / Reference"
            value={expense.billNumber || ''}
          />
        ) : null}
        {Boolean(expense.notes) ? (
          <DetailRow icon="chatbox-ellipses-outline" label="Notes" value={expense.notes || ''} />
        ) : null}
      </View>

      <View style={styles.actionRow}>
        <TouchableOpacity
          style={[styles.editButton, { backgroundColor: colors.primary }]}
          onPress={() => {
            try {
              Haptics.selectionAsync();
            } catch {}
            router.push(`/expense/${expense.id}/edit`);
          }}
          activeOpacity={0.8}
        >
          <Ionicons name="create-outline" size={18} color="#ffffff" />
          <Text style={styles.editButtonText}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.deleteButton,
            { backgroundColor: colors.dangerLight, borderColor: colors.border },
          ]}
          onPress={handleDelete}
          activeOpacity={0.8}
        >
          <Ionicons name="trash-outline" size={18} color={colors.outflow} />
          <Text style={[styles.deleteButtonText, { color: colors.outflow }]}>Delete</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

function DetailRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.detailRow, { borderBottomColor: colors.divider }]}>
      <View style={styles.detailLeft}>
        <Ionicons name={icon as any} size={16} color={colors.textSecondary} />
        <Text style={[styles.detailLabel, { color: colors.textSecondary }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={[styles.detailValue, { color: colors.text }]} numberOfLines={1} ellipsizeMode="tail">
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    padding: theme.spacing.lg,
    gap: 14,
    paddingBottom: 40,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.background,
  },
  loading: {
    color: theme.colors.textMuted,
  },
  heroCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.cardBorder,
  },
  amount: {
    fontSize: 34,
    fontWeight: '800',
    color: theme.colors.outflow,
    marginTop: 10,
    marginBottom: 4,
    fontVariant: ['tabular-nums'],
  },
  description: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.text,
    textAlign: 'center',
  },
  idLabel: {
    fontSize: 11,
    color: theme.colors.textMuted,
    marginTop: 6,
  },
  detailsCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.cardBorder,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.divider,
  },
  detailLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  detailLabel: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    fontWeight: '500',
  },
  detailValue: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.text,
    maxWidth: '55%',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  editButton: {
    flex: 1.5,
    flexDirection: 'row',
    backgroundColor: theme.colors.primary,
    paddingVertical: 14,
    borderRadius: theme.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  editButtonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  deleteButton: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: theme.colors.dangerLight,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: 14,
    borderRadius: theme.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  deleteButtonText: {
    color: theme.colors.outflow,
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
    borderRadius: theme.radius.md,
  },
});
