import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { theme } from '../theme/colors';
import { useTheme } from '../context/ThemeContext';

interface MonthScrollerProps {
  selectedMonth: string; // YYYY-MM
  onSelectMonth: (month: string) => void;
}

export const MonthScroller: React.FC<MonthScrollerProps> = ({
  selectedMonth,
  onSelectMonth,
}) => {
  const { colors } = useTheme();
  const months = React.useMemo(() => {
    const list: { key: string; label: string }[] = [];
    const date = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(date.getFullYear(), date.getMonth() - i, 1);
      const year = d.getFullYear();
      const monthNum = String(d.getMonth() + 1).padStart(2, '0');
      const key = `${year}-${monthNum}`;
      const label = d.toLocaleString('default', { month: 'short', year: 'numeric' });
      list.push({ key, label });
    }
    return list;
  }, []);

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
                { backgroundColor: colors.cardElevated, borderColor: colors.border },
                isSelected && { backgroundColor: colors.primary, borderColor: colors.primary },
              ]}
              onPress={() => onSelectMonth(m.key)}
            >
              <Text
                style={[
                  styles.pillText,
                  { color: colors.textSecondary },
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
    backgroundColor: theme.colors.background,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.cardBorder,
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.cardElevated,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  activePill: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  activePillText: {
    color: '#ffffff',
    fontWeight: '700',
  },
});
