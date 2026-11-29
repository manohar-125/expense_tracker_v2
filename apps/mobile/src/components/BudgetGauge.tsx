import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';

interface BudgetGaugeProps {
  spent: number;
  budget: number;
  daysRemaining?: number;
  dailyAverage?: number;
}

export const BudgetGauge: React.FC<BudgetGaugeProps> = ({
  spent,
  budget,
  daysRemaining = 0,
  dailyAverage = 0,
}) => {
  const { colors } = useTheme();
  const hasLimit = budget > 0;
  const percent = hasLimit ? Math.round((spent / budget) * 100) : 0;
  const remaining = hasLimit ? Math.max(0, budget - spent) : 0;
  const isOver = hasLimit && spent > budget;

  // Pace health indicator
  let statusColor = hasLimit ? colors.success : colors.textSecondary;
  let statusBg = hasLimit ? colors.successLight : colors.primaryLight;
  let statusText = hasLimit ? 'On Track' : 'No Limit';

  if (isOver) {
    statusColor = colors.outflow;
    statusBg = colors.outflowLight;
    statusText = `Over by ₹${Math.round(spent - budget).toLocaleString('en-IN')}`;
  } else if (hasLimit && percent >= 85) {
    statusColor = colors.warning;
    statusBg = colors.warningLight;
    statusText = 'Nearing Limit';
  }

  const safeDailyRemaining = hasLimit && daysRemaining > 0 ? Math.round(remaining / daysRemaining) : 0;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrapper}>
          <Text style={[styles.title, { color: colors.textSecondary }]}>
            {hasLimit ? 'Monthly Budget' : 'Monthly Spend'}
          </Text>
          <View style={styles.amountsRow}>
            <Text
              style={[styles.spentText, { color: colors.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              ₹{Math.round(spent).toLocaleString('en-IN')}
            </Text>
            <Text style={[styles.budgetText, { color: colors.textMuted }]} numberOfLines={1}>
              {hasLimit ? ` / ₹${Math.round(budget).toLocaleString('en-IN')}` : ' · Tracking only'}
            </Text>
          </View>
        </View>

        <View style={[styles.badge, { backgroundColor: statusBg }]}>
          <Text style={[styles.badgeText, { color: statusColor }]} numberOfLines={1}>
            {statusText}
          </Text>
        </View>
      </View>

      {hasLimit ? (
        <>
          {/* Progress track */}
          <View style={[styles.track, { backgroundColor: colors.borderLight }]}>
            <View
              style={[
                styles.fill,
                {
                  width: `${Math.min(100, Math.max(2, percent))}%` as any,
                  backgroundColor: isOver
                    ? colors.outflow
                    : percent > 85
                      ? colors.warning
                      : colors.primary,
                },
              ]}
            />
          </View>

          <View style={styles.footerRow}>
            <Text style={[styles.subtext, { color: colors.textSecondary }]} numberOfLines={1} ellipsizeMode="tail">
              {percent}% used • <Text style={[styles.bold, { color: colors.text }]}>₹{Math.round(remaining).toLocaleString('en-IN')}</Text> left
            </Text>
            {Boolean(daysRemaining > 0 && !isOver) ? (
              <Text style={[styles.subtextRight, { color: colors.textMuted }]} numberOfLines={1}>
                ₹{safeDailyRemaining.toLocaleString('en-IN')}/day safe
              </Text>
            ) : null}
          </View>
        </>
      ) : (
        <View style={styles.footerRow}>
          <Text style={[styles.subtext, { color: colors.textSecondary }]} numberOfLines={1}>
            No monthly limit set
          </Text>
          {dailyAverage > 0 ? (
            <Text style={[styles.subtextRight, { color: colors.textMuted }]} numberOfLines={1}>
              Avg ₹{Math.round(dailyAverage).toLocaleString('en-IN')}/day
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  titleWrapper: {
    flex: 1,
    marginRight: 10,
  },
  title: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  amountsRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 4,
    flexWrap: 'nowrap',
  },
  spentText: {
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  budgetText: {
    fontSize: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    flexShrink: 0,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  track: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    marginVertical: 8,
  },
  fill: {
    height: 6,
    borderRadius: 3,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  subtext: {
    fontSize: 11,
    flexShrink: 1,
  },
  subtextRight: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
    flexShrink: 0,
    marginLeft: 8,
  },
  bold: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
