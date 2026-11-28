import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ExpenseForm } from '../../../features/expenses/ExpenseForm';
import { expenseService, ExpenseItem } from '../../../features/expenses/expenseService';
import { theme } from '../../../theme/colors';

export default function EditExpenseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [expense, setExpense] = useState<ExpenseItem | null>(null);

  useEffect(() => {
    if (id) {
      expenseService.getById(id).then(setExpense).catch(console.error);
    }
  }, [id]);

  const handleUpdate = async (values: any) => {
    if (id) {
      await expenseService.update(id, values);
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch { }
      Alert.alert('Success', 'Expense updated successfully!');
      router.back();
    }
  };

  if (!expense) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={styles.loadingText}>Loading expense...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ExpenseForm
        initialValues={expense}
        onSubmit={handleUpdate}
        submitLabel="Update Expense"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.background,
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    color: theme.colors.textSecondary,
  },
});
