import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AmountText, LedgerCard, useTheme } from '../theme';
import { formatInr } from '../utils/ledger';

interface BudgetGaugeProps {
  spent: number;
  budget: number;
  savedAmount?: number;
  streakDays?: number;
  onPressBudget?: () => void;
  onPressSavings?: () => void;
}

export const BudgetGauge: React.FC<BudgetGaugeProps> = ({
  spent,
  budget,
  savedAmount = 0,
  streakDays = 0,
  onPressBudget,
  onPressSavings,
}) => {
  const { colors } = useTheme();
  const hasLimit = budget > 0;
  const percent = hasLimit ? Math.round((spent / budget) * 100) : 0;
  const remaining = hasLimit ? budget - spent : 0;
  const isOver = hasLimit && spent > budget;

  let statusColor = hasLimit ? colors.primaryInk : colors.textSecondary;
  let statusBg = hasLimit ? colors.primaryLight : colors.cardElevated;
  let statusText = hasLimit ? `${percent}% used` : 'No Cap';
  let barColor = colors.primaryInk;

  if (isOver) {
    statusColor = colors.outflow;
    statusBg = colors.outflowLight;
    statusText = 'Over Budget';
    barColor = colors.outflow;
  } else if (hasLimit && percent >= 85) {
    statusColor = colors.brass;
    statusBg = colors.brassLight;
    statusText = `${percent}% used`;
    barColor = colors.brass;
  }

  return (
    <LedgerCard style={styles.card}>
      {/* Top Row: Eyebrow + Status Pill */}
      <View style={styles.topRow}>
        <TouchableOpacity
          style={styles.eyebrowWrap}
          onPress={onPressBudget}
          disabled={!onPressBudget}
          activeOpacity={0.7}
        >
          <Text style={[styles.eyebrow, { color: colors.textMuted }]} numberOfLines={1}>
            {hasLimit ? (isOver ? 'OVER BUDGET BY' : 'REMAINING BUDGET') : 'TOTAL SPENT'}
          </Text>
          {onPressBudget ? (
            <Ionicons name="create-outline" size={12} color={colors.textMuted} />
          ) : null}
        </TouchableOpacity>

        <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
          <Text style={[styles.statusText, { color: statusColor }]} numberOfLines={1}>
            {statusText}
          </Text>
        </View>
      </View>

      {/* Hero Remaining Figure + Spent X of Y */}
      <View style={styles.heroWrap}>
        <AmountText
          amount={hasLimit ? Math.abs(remaining) : spent}
          tone={isOver ? 'expense' : 'default'}
          size="hero"
          style={styles.heroAmount}
        />
        <Text style={[styles.spentSummary, { color: colors.textSecondary }]} numberOfLines={1} ellipsizeMode="tail">
          {hasLimit
            ? `Spent ${formatInr(spent)} of ${formatInr(budget)}`
            : 'Monthly tracking mode'}
        </Text>
      </View>

      {/* Progress Bar */}
      {hasLimit ? (
        <View style={[styles.track, { backgroundColor: colors.cardElevated }]}>
          <View
            style={[
              styles.fill,
              {
                width: `${Math.min(100, Math.max(percent > 0 ? 2 : 0, percent))}%` as any,
                backgroundColor: barColor,
              },
            ]}
          />
        </View>
      ) : null}

      {/* Hairline Footer: ₹Z Saved Streak Pill */}
      <View style={[styles.divider, { backgroundColor: colors.divider }]} />

      <TouchableOpacity
        style={styles.savingsFooterRow}
        onPress={onPressSavings}
        disabled={!onPressSavings}
        activeOpacity={0.75}
      >
        <View style={[styles.savedStreakPill, { backgroundColor: colors.savingsLight }]}>
          <Ionicons name="sparkles" size={13} color={colors.savingsPrimary} />
          <Text
            style={[styles.savedPillText, { color: colors.savingsPrimary }]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {formatInr(savedAmount)} Saved
            {streakDays > 0 ? ` · ${streakDays}d streak` : ''}
          </Text>
        </View>

        <View style={styles.logWinWrap}>
          <Text style={[styles.logWinText, { color: colors.primaryInk }]}>+ Log Win</Text>
          <Ionicons name="chevron-forward" size={13} color={colors.primaryInk} />
        </View>
      </TouchableOpacity>
    </LedgerCard>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  eyebrowWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    flexShrink: 0,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  heroWrap: {
    gap: 3,
  },
  heroAmount: {
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  spentSummary: {
    fontSize: 13,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 2,
  },
  fill: {
    height: 5,
    borderRadius: 3,
  },
  divider: {
    height: 1,
    marginTop: 2,
  },
  savingsFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 2,
  },
  savedStreakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9999,
    flexShrink: 1,
    minWidth: 0,
  },
  savedPillText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  logWinWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  logWinText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
