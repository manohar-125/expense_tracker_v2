import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getCategoryStyle } from '../theme/colors';

interface CategoryIconProps {
  categoryName?: string;
  size?: number;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  categoryName,
  size = 40,
}) => {
  const cat = getCategoryStyle(categoryName);
  const iconSize = Math.round(size * 0.52);

  return (
    <View
      style={[
        styles.iconContainer,
        {
          width: size,
          height: size,
          borderRadius: size / 2.8,
          backgroundColor: cat.bg,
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
  },
});
