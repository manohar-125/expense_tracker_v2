import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StyleProp,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { useTheme } from './ThemeProvider';

export type LedgerCardVariant = 'default' | 'elevated' | 'savings' | 'brass' | 'danger';

interface LedgerCardProps {
  children: React.ReactNode;
  variant?: LedgerCardVariant;
  noPadding?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function LedgerCard({
  children,
  variant = 'default',
  noPadding = false,
  onPress,
  style,
}: LedgerCardProps) {
  const { colors } = useTheme();

  const backgroundMap: Record<LedgerCardVariant, string> = {
    default: colors.card,
    elevated: colors.cardElevated,
    savings: colors.savingsLight,
    brass: colors.brassLight,
    danger: colors.dangerLight,
  };

  const borderMap: Record<LedgerCardVariant, string> = {
    default: colors.cardBorder,
    elevated: colors.border,
    savings: colors.cardBorder,
    brass: colors.cardBorder,
    danger: colors.danger,
  };

  const cardStyle: StyleProp<ViewStyle> = [
    styles.card,
    {
      backgroundColor: backgroundMap[variant],
      borderColor: borderMap[variant],
    },
    noPadding && styles.cardNoPadding,
    style,
  ];

  if (onPress) {
    return (
      <TouchableOpacity style={cardStyle} onPress={onPress} activeOpacity={0.78}>
        {children}
      </TouchableOpacity>
    );
  }

  return <View style={cardStyle}>{children}</View>;
}

export type AmountTone =
  | 'default'
  | 'primary'
  | 'expense'
  | 'savings'
  | 'investment'
  | 'muted';

export type AmountSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'hero';

interface AmountTextProps {
  amount: number;
  currency?: string;
  decimals?: number;
  showSign?: boolean;
  forceSign?: '+' | '-';
  tone?: AmountTone;
  size?: AmountSize;
  minimumFontScale?: number;
  style?: StyleProp<TextStyle>;
}

const AMOUNT_SIZES: Record<AmountSize, number> = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 18,
  xl: 22,
  hero: 28,
};

export function AmountText({
  amount,
  currency = '₹',
  decimals = 0,
  showSign = false,
  forceSign,
  tone = 'default',
  size = 'md',
  minimumFontScale = 0.72,
  style,
}: AmountTextProps) {
  const { colors } = useTheme();

  const toneColorMap: Record<AmountTone, string> = {
    default: colors.text,
    primary: colors.primaryInk,
    expense: colors.outflow,
    savings: colors.savingsPrimary,
    investment: colors.brass,
    muted: colors.textSecondary,
  };

  const safeVal = Number.isFinite(amount) ? amount : 0;
  const isNegative = safeVal < 0;
  const absVal = Math.abs(safeVal);
  const rounded = decimals === 0 ? Math.round(absVal) : absVal;
  const formattedNumber = rounded.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  let signPrefix = '';
  if (forceSign) {
    signPrefix = forceSign;
  } else if (isNegative) {
    signPrefix = '-';
  } else if (showSign && rounded > 0) {
    signPrefix = '+';
  }

  return (
    <Text
      style={[
        styles.amountBase,
        {
          color: toneColorMap[tone],
          fontSize: AMOUNT_SIZES[size],
        },
        style,
      ]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={minimumFontScale}
    >
      {signPrefix}
      {currency}
      {formattedNumber}
    </Text>
  );
}

interface SectionHeaderProps {
  title: string;
  eyebrow?: string;
  actionLabel?: string;
  onActionPress?: () => void;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({
  title,
  eyebrow,
  actionLabel,
  onActionPress,
  right,
  style,
}: SectionHeaderProps) {
  const { colors } = useTheme();

  return (
    <View style={[styles.sectionHeaderRow, style]}>
      <View style={styles.sectionHeaderLeft}>
        {eyebrow ? (
          <Text
            style={[styles.sectionEyebrow, { color: colors.textMuted }]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {eyebrow}
          </Text>
        ) : null}
        <Text
          style={[styles.sectionTitle, { color: colors.text }]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {title}
        </Text>
      </View>

      {right ? (
        <View style={styles.sectionHeaderRight}>{right}</View>
      ) : actionLabel && onActionPress ? (
        <TouchableOpacity
          style={styles.sectionActionBtn}
          onPress={onActionPress}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={[styles.sectionActionText, { color: colors.primaryInk }]}>
            {actionLabel}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

interface LedgerRowProps {
  title: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  rightSub?: string;
  showDivider?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function LedgerRow({
  title,
  subtitle,
  left,
  right,
  rightSub,
  showDivider = false,
  onPress,
  style,
}: LedgerRowProps) {
  const { colors } = useTheme();

  const content = (
    <View
      style={[
        styles.ledgerRow,
        showDivider && { borderBottomWidth: 1, borderBottomColor: colors.divider },
        style,
      ]}
    >
      {left ? <View style={styles.rowLeft}>{left}</View> : null}

      <View style={styles.rowCenter}>
        <Text
          style={[styles.rowTitle, { color: colors.text }]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[styles.rowSubtitle, { color: colors.textSecondary }]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      {right || rightSub ? (
        <View style={styles.rowRight}>
          {right}
          {rightSub ? (
            <Text
              style={[styles.rowRightSub, { color: colors.textSecondary }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {rightSub}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.72}>
        {content}
      </TouchableOpacity>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
  },
  cardNoPadding: {
    padding: 0,
  },
  amountBase: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionHeaderLeft: {
    flex: 1,
    minWidth: 0,
  },
  sectionEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  sectionHeaderRight: {
    flexShrink: 0,
  },
  sectionActionBtn: {
    flexShrink: 0,
    paddingVertical: 2,
  },
  sectionActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
  },
  rowLeft: {
    flexShrink: 0,
  },
  rowCenter: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  rowSubtitle: {
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  rowRight: {
    flexShrink: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
    maxWidth: '42%',
  },
  rowRightSub: {
    fontSize: 11,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
});
