import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ExpenseForm } from '../../../features/expenses/ExpenseForm';
import { SignInPromptCard } from '../../../components/SignInPromptCard';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../context/ThemeContext';
import { expenseService, ExpenseItem } from '../../../features/expenses/expenseService';
import { theme } from '../../../theme/colors';

export default function EditExpenseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { colors } = useTheme();
  const [expense, setExpense] = useState<ExpenseItem | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated || !user?.id) {
      setExpense(null);
      return;
    }
    if (id) {
      expenseService.getById(id).then(setExpense).catch(console.error);
    }
  }, [id, authLoading, isAuthenticated, user?.id]);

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

  if (!authLoading && !isAuthenticated) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, padding: 16 }]}>
        <SignInPromptCard />
      </View>
    );
  }

  if (!expense) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading expense...</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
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
