import { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, Alert, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ExpenseForm } from '../../../features/expenses/ExpenseForm';
import { SignInPromptCard } from '../../../components/SignInPromptCard';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../theme';
import { expenseService, ExpenseItem } from '../../../features/expenses/expenseService';

export default function EditExpenseScreen() {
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
      .catch((err: any) => setLoadError(err?.message || 'Could not load expense.'))
      .finally(() => setLoading(false));
  }, [id, authLoading, isAuthenticated, user?.id]);

  useEffect(() => {
    loadExpense();
  }, [loadExpense]);

  const handleUpdate = async (values: any) => {
    if (id) {
      await expenseService.update(id, values);
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}
      Alert.alert('Success', 'Expense updated successfully.');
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

  if (loading || authLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primaryInk} />
      </View>
    );
  }

  if (loadError || !expense) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, padding: 24 }]}>
        <Ionicons name="alert-circle-outline" size={38} color={colors.textMuted} />
        <Text style={[styles.loadingText, { color: colors.textSecondary, textAlign: 'center' }]}>
          {loadError || 'Expense record not found.'}
        </Text>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TouchableOpacity
            style={[styles.btn, { backgroundColor: colors.primary }]}
            onPress={loadExpense}
          >
            <Text style={[styles.btnText, { color: colors.onPrimary }]}>Retry</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.btn,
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
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
  },
  btn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  btnText: {
    fontWeight: '700',
    fontSize: 13,
  },
});
