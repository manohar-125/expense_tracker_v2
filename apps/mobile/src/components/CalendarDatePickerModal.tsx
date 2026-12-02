import { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../context/ThemeContext';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function toIsoDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toLocalMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatReadableDate(isoStr?: string | null, fallback = 'Select date'): string {
  if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return fallback;
  const [y, m, d] = isoStr.split('-').map(Number);
  const monthName = MONTHS_SHORT[(m || 1) - 1] || '';
  return `${String(d).padStart(2, '0')} ${monthName} ${y}`;
}

function parseIsoParts(isoStr?: string | null): { year: number; month: number } {
  if (isoStr && /^\d{4}-\d{2}-\d{2}$/.test(isoStr)) {
    const [y, m] = isoStr.split('-').map(Number);
    if (y >= 1970 && y <= 2100 && m >= 1 && m <= 12) {
      return { year: y, month: m - 1 };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

interface CalendarDatePickerModalProps {
  visible: boolean;
  value?: string;
  title?: string;
  allowClear?: boolean;
  onSelect: (isoDate: string) => void;
  onClose: () => void;
}

export function CalendarDatePickerModal({
  visible,
  value,
  title = 'Select Date',
  allowClear = false,
  onSelect,
  onClose,
}: CalendarDatePickerModalProps) {
  const { colors } = useTheme();
  const initial = parseIsoParts(value);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);

  useEffect(() => {
    if (visible) {
      const next = parseIsoParts(value);
      setViewYear(next.year);
      setViewMonth(next.month);
      setMonthPickerOpen(false);
    }
  }, [visible, value]);

  const todayIso = toIsoDateString(new Date());
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayIso = toIsoDateString(yesterdayDate);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDayOfMonth.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: Array<{ key: string; day: number | null; iso: string | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ key: `blank-start-${i}`, day: null, iso: null });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push({ key: iso, day, iso });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ key: `blank-end-${cells.length}`, day: null, iso: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const pickDate = (iso: string) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    onSelect(iso);
    onClose();
  };

  const shiftMonth = (delta: number) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View
              style={[
                styles.sheet,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
              ]}
            >
              {/* Header */}
              <View style={styles.headerRow}>
                <View>
                  <Text style={[styles.eyebrow, { color: colors.textMuted }]}>LEDGER CALENDAR</Text>
                  <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
                </View>
                <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              {/* Quick Date Shortcuts */}
              <View style={styles.shortcutRow}>
                <TouchableOpacity
                  style={[
                    styles.shortcutPill,
                    {
                      backgroundColor: value === todayIso ? colors.primary : colors.cardElevated,
                      borderColor: value === todayIso ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => pickDate(todayIso)}
                >
                  <Text
                    style={[
                      styles.shortcutText,
                      { color: value === todayIso ? '#ffffff' : colors.textSecondary },
                    ]}
                  >
                    Today
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.shortcutPill,
                    {
                      backgroundColor: value === yesterdayIso ? colors.primary : colors.cardElevated,
                      borderColor: value === yesterdayIso ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => pickDate(yesterdayIso)}
                >
                  <Text
                    style={[
                      styles.shortcutText,
                      { color: value === yesterdayIso ? '#ffffff' : colors.textSecondary },
                    ]}
                  >
                    Yesterday
                  </Text>
                </TouchableOpacity>

                {allowClear && value ? (
                  <TouchableOpacity
                    style={[
                      styles.shortcutPill,
                      { backgroundColor: colors.dangerLight, borderColor: colors.border },
                    ]}
                    onPress={() => pickDate('')}
                  >
                    <Text style={[styles.shortcutText, { color: colors.outflow }]}>Clear</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {/* Month & Year Navigator */}
              <View
                style={[
                  styles.monthNav,
                  { backgroundColor: colors.cardElevated, borderColor: colors.borderLight },
                ]}
              >
                <TouchableOpacity
                  style={styles.navArrow}
                  onPress={() => (monthPickerOpen ? setViewYear((y) => y - 1) : shiftMonth(-1))}
                >
                  <Ionicons name="chevron-back" size={18} color={colors.text} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.monthLabelBtn}
                  onPress={() => setMonthPickerOpen((prev) => !prev)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.monthLabelText, { color: colors.text }]}>
                    {monthPickerOpen ? `${viewYear}` : `${MONTHS_FULL[viewMonth]} ${viewYear}`}
                  </Text>
                  <Ionicons
                    name={monthPickerOpen ? 'chevron-up' : 'chevron-down'}
                    size={14}
                    color={colors.accent}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.navArrow}
                  onPress={() => (monthPickerOpen ? setViewYear((y) => y + 1) : shiftMonth(1))}
                >
                  <Ionicons name="chevron-forward" size={18} color={colors.text} />
                </TouchableOpacity>
              </View>

              {monthPickerOpen ? (
                /* Fast Month Grid when jumping across years (e.g. FD / Investment dates) */
                <View style={styles.monthGrid}>
                  {MONTHS_SHORT.map((label, idx) => {
                    const isCurrent = idx === viewMonth;
                    return (
                      <TouchableOpacity
                        key={label}
                        style={[
                          styles.monthCell,
                          {
                            backgroundColor: isCurrent ? colors.primary : colors.cardElevated,
                            borderColor: isCurrent ? colors.primary : colors.borderLight,
                          },
                        ]}
                        onPress={() => {
                          setViewMonth(idx);
                          setMonthPickerOpen(false);
                        }}
                      >
                        <Text
                          style={[
                            styles.monthCellText,
                            { color: isCurrent ? '#ffffff' : colors.text },
                          ]}
                        >
                          {label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <>
                  {/* Weekday Headers */}
                  <View style={styles.weekRow}>
                    {WEEKDAYS.map((dayName) => (
                      <Text key={dayName} style={[styles.weekdayText, { color: colors.textMuted }]}>
                        {dayName}
                      </Text>
                    ))}
                  </View>

                  {/* Day Grid */}
                  <View style={styles.daysGrid}>
                    {calendarCells.map((cell) => {
                      if (!cell.day || !cell.iso) {
                        return <View key={cell.key} style={styles.dayCellWrap} />;
                      }
                      const isSelected = cell.iso === value;
                      const isToday = cell.iso === todayIso;
                      return (
                        <View key={cell.key} style={styles.dayCellWrap}>
                          <TouchableOpacity
                            style={[
                              styles.dayCellBtn,
                              isSelected && { backgroundColor: colors.primary },
                              !isSelected &&
                                isToday && {
                                  borderWidth: 1,
                                  borderColor: colors.accent,
                                  backgroundColor: colors.primaryLight,
                                },
                            ]}
                            onPress={() => pickDate(cell.iso!)}
                            activeOpacity={0.75}
                          >
                            <Text
                              style={[
                                styles.dayCellText,
                                { color: isSelected ? '#ffffff' : colors.text },
                                isSelected && { fontWeight: '800' },
                              ]}
                            >
                              {cell.day}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      );
                    })}
                  </View>
                </>
              )}
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  sheet: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 4,
  },
  shortcutRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  shortcutPill: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  shortcutText: {
    fontSize: 12,
    fontWeight: '700',
  },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 6,
    marginBottom: 12,
  },
  navArrow: {
    padding: 6,
  },
  monthLabelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  monthLabelText: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 6,
  },
  monthCell: {
    width: '23%',
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthCellText: {
    fontSize: 13,
    fontWeight: '700',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekdayText: {
    width: '14.285%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellWrap: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  dayCellBtn: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCellText: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
