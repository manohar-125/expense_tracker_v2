import React, { useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme';
import { formatInr } from '../utils/ledger';

interface CelebrationToastProps {
  visible: boolean;
  amount: number;
  totalSavedThisMonth: number;
  title: string;
  onDismiss: () => void;
}

export const CelebrationToast: React.FC<CelebrationToastProps> = ({
  visible,
  amount,
  totalSavedThisMonth,
  title,
  onDismiss,
}) => {
  const { colors } = useTheme();
  const scaleAnim = React.useRef(new Animated.Value(0.88)).current;
  const opacityAnim = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}

      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 7,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      scaleAnim.setValue(0.88);
      opacityAnim.setValue(0);
    }
  }, [visible, opacityAnim, scaleAnim]);

  if (!visible) return null;

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onDismiss}>
      <View style={styles.overlay}>
        <Animated.View
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorder,
              transform: [{ scale: scaleAnim }],
              opacity: opacityAnim,
            },
          ]}
        >
          <View
            style={[
              styles.trophyBadge,
              { backgroundColor: colors.savingsLight, borderColor: colors.border },
            ]}
          >
            <Ionicons name="sparkles" size={30} color={colors.savingsPrimary} />
          </View>

          <Text style={[styles.congratsTitle, { color: colors.text }]}>Mindful Saving Recorded</Text>
          <Text
            style={[styles.amountSaved, { color: colors.savingsPrimary }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            +{formatInr(amount)} Saved
          </Text>

          <Text style={[styles.reasonText, { color: colors.textSecondary }]} numberOfLines={2}>
            "{title}"
          </Text>

          <View
            style={[
              styles.statBox,
              { backgroundColor: colors.cardElevated, borderColor: colors.cardBorder },
            ]}
          >
            <Ionicons name="shield-checkmark-outline" size={16} color={colors.savingsPrimary} />
            <Text style={[styles.statBoxText, { color: colors.text }]}>
              <Text style={styles.boldText}>{formatInr(totalSavedThisMonth)}</Text> kept this month
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.continueBtn, { backgroundColor: colors.primary }]}
            onPress={onDismiss}
            activeOpacity={0.82}
          >
            <Text style={[styles.continueBtnText, { color: colors.onPrimary }]}>Continue</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 20, 23, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
  },
  trophyBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    borderWidth: 1,
  },
  congratsTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  amountSaved: {
    fontSize: 26,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginBottom: 8,
  },
  reasonText: {
    fontSize: 13,
    fontStyle: 'italic',
    textAlign: 'center',
    marginBottom: 16,
    paddingHorizontal: 8,
  },
  statBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginBottom: 20,
    gap: 8,
    borderWidth: 1,
    width: '100%',
  },
  statBoxText: {
    fontSize: 12,
    flex: 1,
    fontVariant: ['tabular-nums'],
  },
  boldText: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  continueBtn: {
    width: '100%',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
