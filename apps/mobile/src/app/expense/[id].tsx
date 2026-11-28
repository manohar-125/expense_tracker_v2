import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { CategoryIcon } from '../../components/CategoryIcon';
import { theme } from '../../theme/colors';
import { expenseService, ExpenseItem } from '../../features/expenses/expenseService';

export default function ExpenseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [expense, setExpense] = useState<ExpenseItem | null>(null);

  useEffect(() => {
    if (id) {
      expenseService.getById(id).then(setExpense).catch(console.error);
    }
  }, [id]);

  const handleDelete = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch { }

    Alert.alert('Delete Expense', 'Are you sure you want to delete this expense record?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (id) {
            await expenseService.delete(id);
            try {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            } catch { }
            router.back();
          }
        },
      },
    ]);
  };

  if (!expense) {
    return (
      <View style={styles.center}>
        <Text style={styles.loading}>Loading expense details...</Text>
      </View>
    );
  }

  const finalTotal = expense.amount;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <CategoryIcon categoryName={expense.categoryName} size={48} />
        <Text
          style={styles.amount}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          ₹{finalTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </Text>
        <Text style={styles.description} numberOfLines={2}>
          {expense.description || expense.categoryName}
        </Text>
        <Text style={styles.idLabel}>{expense.expenseDate}</Text>
      </View>

      <View style={styles.detailsCard}>
        <DetailRow icon="calendar-outline" label="Date" value={expense.expenseDate} />
        <DetailRow icon="folder-outline" label="Category" value={expense.categoryName || expense.categoryId} />
        {Boolean(expense.subCategoryName) ? (
          <DetailRow icon="git-commit-outline" label="Sub-Category" value={expense.subCategoryName || ''} />
        ) : null}
        {Boolean(expense.vendorName) ? (
          <DetailRow icon="business-outline" label="Vendor" value={expense.vendorName || ''} />
        ) : null}
        <DetailRow icon="wallet-outline" label="Payment Mode" value={expense.paymentMethod} />
        <DetailRow icon="checkmark-done-circle-outline" label="Payment Status" value={expense.paymentStatus} />

        {Boolean(expense.billNumber) ? (
          <DetailRow icon="document-text-outline" label="Bill / Reference" value={expense.billNumber || ''} />
        ) : null}
        {Boolean(expense.notes) ? (
          <DetailRow icon="chatbox-ellipses-outline" label="Notes" value={expense.notes || ''} />
        ) : null}
      </View>

      <View style={styles.actionRow}>
        <TouchableOpacity
          style={styles.editButton}
          onPress={() => {
            try {
              Haptics.selectionAsync();
            } catch { }
            router.push(`/expense/${expense.id}/edit`);
          }}
          activeOpacity={0.8}
        >
          <Ionicons name="create-outline" size={18} color="#ffffff" />
          <Text style={styles.editButtonText}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.deleteButton} onPress={handleDelete} activeOpacity={0.8}>
          <Ionicons name="trash-outline" size={18} color={theme.colors.outflow} />
          <Text style={styles.deleteButtonText}>Delete</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

function DetailRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailLeft}>
        <Ionicons name={icon as any} size={16} color={theme.colors.textSecondary} />
        <Text style={styles.detailLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={styles.detailValue} numberOfLines={1} ellipsizeMode="tail">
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
    backgroundColor: 'rgba(255, 87, 87, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 87, 87, 0.25)',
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
});
