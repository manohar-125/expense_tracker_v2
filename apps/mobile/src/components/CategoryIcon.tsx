import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getCategoryStyle, useTheme } from '../theme';

interface CategoryIconProps {
  categoryName?: string;
  iconOverride?: string;
  size?: number;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  categoryName,
  iconOverride,
  size = 38,
}) => {
  const { colors } = useTheme();
  const cat = getCategoryStyle(categoryName, iconOverride, colors);
  const iconSize = Math.round(size * 0.5);

  return (
    <View
      style={[
        styles.iconContainer,
        {
          width: size,
          height: size,
          borderRadius: 10,
          backgroundColor: cat.bg,
          borderColor: colors.borderLight,
        },
      ]}
    >
      <Ionicons name={cat.icon as any} size={iconSize} color={cat.color} />
    </View>
  );
};

const styles = StyleSheet.create({
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    flexShrink: 0,
  },
});
