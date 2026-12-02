import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { LedgerCard, useTheme } from '../theme';

interface SignInPromptCardProps {
  title?: string;
  subtitle?: string;
}

export const SignInPromptCard: React.FC<SignInPromptCardProps> = ({
  title = 'Sign in to open your ledger',
  subtitle = 'Your personal ledger, mindful savings, and investment portfolio are synced privately to your account.',
}) => {
  const router = useRouter();
  const { colors } = useTheme();

  return (
    <LedgerCard style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.iconWrap, { backgroundColor: colors.primaryLight, borderColor: colors.borderLight }]}>
          <Ionicons name="lock-closed-outline" size={18} color={colors.primaryInk} />
        </View>
        <View style={styles.textWrap}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1} ellipsizeMode="tail">
            {title}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {subtitle}
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.button, { backgroundColor: colors.primary }]}
        onPress={() => router.push('/(tabs)/settings')}
        activeOpacity={0.85}
      >
        <Ionicons name="person-circle-outline" size={16} color={colors.onPrimary} />
        <Text style={[styles.buttonText, { color: colors.onPrimary }]}>Go to Settings to Sign In</Text>
      </TouchableOpacity>
    </LedgerCard>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textWrap: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 17,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
  },
  buttonText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
