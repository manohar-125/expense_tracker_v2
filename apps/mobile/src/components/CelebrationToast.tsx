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
import { theme } from '../theme/colors';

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
  const scaleAnim = React.useRef(new Animated.Value(0.8)).current;
  const opacityAnim = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch { }

      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 6,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      scaleAnim.setValue(0.8);
      opacityAnim.setValue(0);
    }
  }, [visible]);

  if (!visible) return null;

  return (
    <Modal
      transparent
      animationType="fade"
      visible={visible}
      onRequestClose={onDismiss}
    >
      <View style={styles.overlay}>
        <Animated.View
          style={[
            styles.card,
            {
              transform: [{ scale: scaleAnim }],
              opacity: opacityAnim,
            },
          ]}
        >
          {/* Trophy Icon Badge */}
          <View style={styles.trophyBadge}>
            <Ionicons name="trophy" size={36} color="#d97706" />
          </View>

          <Text style={styles.congratsTitle}>Mindful Win!</Text>
          <Text style={styles.amountSaved}>
            +₹{amount.toLocaleString('en-IN')} Saved
          </Text>

          <Text style={styles.reasonText} numberOfLines={2}>
            "{title}"
          </Text>

          <View style={styles.statBox}>
            <Ionicons name="sparkles" size={16} color={theme.colors.savingsPrimary} />
            <Text style={styles.statBoxText}>
              You have kept{' '}
              <Text style={styles.boldText}>
                ₹{totalSavedThisMonth.toLocaleString('en-IN')}
              </Text>{' '}
              in your wealth this month!
            </Text>
          </View>

          <TouchableOpacity
            style={styles.continueBtn}
            onPress={onDismiss}
            activeOpacity={0.8}
          >
            <Text style={styles.continueBtnText}>Awesome, Keep Going!</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.xl,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.cardBorder,
  },
  trophyBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 2,
    borderColor: '#fde68a',
  },
  congratsTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 4,
  },
  amountSaved: {
    fontSize: 26,
    fontWeight: '900',
    color: theme.colors.savingsPrimary,
    marginBottom: 8,
  },
  reasonText: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    fontStyle: 'italic',
    textAlign: 'center',
    marginBottom: 16,
    paddingHorizontal: 8,
  },
  statBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.savingsLight,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 20,
    gap: 8,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  statBoxText: {
    fontSize: 12,
    color: '#065f46',
    flex: 1,
  },
  boldText: {
    fontWeight: '700',
  },
  continueBtn: {
    backgroundColor: theme.colors.savingsPrimary,
    width: '100%',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
});
