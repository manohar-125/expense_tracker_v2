import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme';
import { formatMonthYear, shiftMonthKey } from '../utils/ledger';
import { toLocalMonthKey } from './CalendarDatePickerModal';

interface MonthScrollerProps {
  selectedMonth: string; // YYYY-MM
  onSelectMonth: (month: string) => void;
  variant?: 'pills' | 'stepper';
}

export const MonthScroller: React.FC<MonthScrollerProps> = ({
  selectedMonth,
  onSelectMonth,
  variant = 'pills',
}) => {
  const { colors } = useTheme();
  const currentMonthKey = toLocalMonthKey();

  const months = React.useMemo(() => {
    const list: { key: string; label: string }[] = [];
    const date = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(date.getFullYear(), date.getMonth() - i, 1);
      const year = d.getFullYear();
      const monthNum = String(d.getMonth() + 1).padStart(2, '0');
      const key = `${year}-${monthNum}`;
      const label = formatMonthYear(key, true);
      list.push({ key, label });
    }
    return list;
  }, []);

  if (variant === 'stepper') {
    const canGoForward = selectedMonth < currentMonthKey;

    const handleStep = (delta: number) => {
      try {
        Haptics.selectionAsync();
      } catch {}
      onSelectMonth(shiftMonthKey(selectedMonth, delta));
    };

    return (
      <View
        style={[
          styles.stepperBar,
          { backgroundColor: colors.card, borderColor: colors.cardBorder },
        ]}
      >
        <TouchableOpacity
          style={styles.stepperBtn}
          onPress={() => handleStep(-1)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
        >
          <Ionicons name="chevron-back" size={16} color={colors.text} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.stepperCenter}
          onPress={() => {
            if (selectedMonth !== currentMonthKey) {
              try {
                Haptics.selectionAsync();
              } catch {}
              onSelectMonth(currentMonthKey);
            }
          }}
          activeOpacity={0.75}
        >
          <Text
            style={[styles.stepperText, { color: colors.text }]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {formatMonthYear(selectedMonth)}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.stepperBtn, !canGoForward && styles.stepperBtnDisabled]}
          onPress={() => canGoForward && handleStep(1)}
          disabled={!canGoForward}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
        >
          <Ionicons
            name="chevron-forward"
            size={16}
            color={canGoForward ? colors.text : colors.border}
          />
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, borderBottomColor: colors.cardBorder },
      ]}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {months.map((m) => {
          const isSelected = m.key === selectedMonth;
          return (
            <TouchableOpacity
              key={m.key}
              style={[
                styles.pill,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
                isSelected && { backgroundColor: colors.primary, borderColor: colors.primary },
              ]}
              onPress={() => {
                try {
                  Haptics.selectionAsync();
                } catch {}
                onSelectMonth(m.key);
              }}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.pillText,
                  { color: isSelected ? colors.onPrimary : colors.textSecondary },
                  isSelected && styles.activePillText,
                ]}
              >
                {m.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  pill: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 9999,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  activePillText: {
    fontWeight: '700',
  },
  stepperBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  stepperBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  stepperBtnDisabled: {
    opacity: 0.45,
  },
  stepperCenter: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  stepperText: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.2,
  },
});
