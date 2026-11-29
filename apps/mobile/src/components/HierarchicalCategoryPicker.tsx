import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Category, SubCategory } from '@expense-tracker/shared';
import { categoryService } from '../services/categoryService';
import { theme } from '../theme/colors';
import { useTheme } from '../context/ThemeContext';

interface HierarchicalCategoryPickerProps {
  categories: Category[];
  selectedCategoryId: string;
  selectedSubCategoryId?: string | null;
  onSelectCategory?: (categoryId: string) => void;
  onSelectSubCategory?: (subCategoryId: string) => void;
  onSelect?: (categoryId: string, subCategoryId: string | null) => void;
  onCategoryAdded?: () => void;
  accentColor?: string;
}

export const HierarchicalCategoryPicker: React.FC<HierarchicalCategoryPickerProps> = ({
  categories,
  selectedCategoryId,
  selectedSubCategoryId,
  onSelectCategory,
  onSelectSubCategory,
  onSelect,
  onCategoryAdded,
  accentColor,
}) => {
  const { colors } = useTheme();
  const effectiveAccent = accentColor || colors.primary;
  const [creatingSub, setCreatingSub] = useState(false);
  const [newSubName, setNewSubName] = useState('');
  const [savingSub, setSavingSub] = useState(false);

  const activeCategory = categories.find((c) => c.id === selectedCategoryId);
  const subCategories = activeCategory?.subCategories || [];

  const handleSelectHighLevel = (cat: Category) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch { }
    if (onSelectCategory) onSelectCategory(cat.id);

    // Auto-select first or "General" sub-category if current selection doesn't belong
    const subs = cat.subCategories || [];
    const general = subs.find((s) => s.name.toLowerCase() === 'general');
    const targetSubId = general ? general.id : subs.length > 0 ? subs[0].id : null;
    if (targetSubId && onSelectSubCategory) {
      onSelectSubCategory(targetSubId);
    }
    if (onSelect) {
      onSelect(cat.id, targetSubId);
    }
  };

  const handleSelectLowLevel = (sub: SubCategory) => {
    try {
      Haptics.selectionAsync();
    } catch { }
    if (onSelectSubCategory) onSelectSubCategory(sub.id);
    if (onSelect) onSelect(selectedCategoryId, sub.id);
  };

  const handleCreateSub = async () => {
    if (!newSubName.trim() || !activeCategory) return;
    setSavingSub(true);
    try {
      const created = await categoryService.createSubCategory({
        categoryId: activeCategory.id,
        name: newSubName.trim(),
      });
      setNewSubName('');
      setCreatingSub(false);
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch { }
      if (onCategoryAdded) {
        onCategoryAdded();
      }
      onSelectSubCategory(created.id);
    } catch (e) {
      console.error('Failed to create subcategory', e);
    } finally {
      setSavingSub(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* High-Level Categories */}
      <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Category (High-Level)</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.highLevelScroll}
      >
        {categories.map((cat) => {
          const isSelected = cat.id === selectedCategoryId;
          const catColor = colors.accent;
          const catIcon = (cat.icon as any) || 'folder';

          return (
            <TouchableOpacity
              key={cat.id}
              style={[
                styles.categoryCard,
                isSelected
                  ? {
                      borderColor: catColor,
                      backgroundColor: colors.primaryLight,
                      borderWidth: 1.5,
                    }
                  : {
                      borderColor: colors.cardBorder,
                      backgroundColor: colors.card,
                    },
              ]}
              onPress={() => handleSelectHighLevel(cat)}
              activeOpacity={0.7}
            >
              <View
                style={[
                  styles.iconBadge,
                  { backgroundColor: isSelected ? catColor : colors.cardElevated },
                ]}
              >
                <Ionicons
                  name={catIcon}
                  size={18}
                  color={isSelected ? '#ffffff' : catColor}
                />
              </View>
              <Text
                style={[
                  styles.categoryCardText,
                  { color: isSelected ? colors.text : colors.textSecondary },
                  isSelected && { fontWeight: '700' },
                ]}
                numberOfLines={1}
              >
                {cat.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Low-Level Sub-Categories */}
      {Boolean(activeCategory) ? (
        <View style={[styles.subCategoryWrapper, { borderTopColor: colors.divider }]}>
          <View style={styles.subHeaderRow}>
            <Text style={[styles.subSectionLabel, { color: colors.textSecondary }]}>
              Sub-Category in {activeCategory?.name}
            </Text>
            <TouchableOpacity
              style={styles.addInlineBtn}
              onPress={() => setCreatingSub(!creatingSub)}
            >
              <Ionicons
                name={creatingSub ? 'close-circle' : 'add-circle-outline'}
                size={16}
                color={effectiveAccent}
              />
              <Text style={[styles.addInlineBtnText, { color: effectiveAccent }]}>
                {creatingSub ? 'Cancel' : '+ New Sub'}
              </Text>
            </TouchableOpacity>
          </View>

          {creatingSub ? (
            <View style={styles.inlineCreateBox}>
              <TextInput
                style={[
                  styles.inlineInput,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.inputBorder,
                    color: colors.text,
                  },
                ]}
                placeholder="e.g. Swiggy, Fuel, Electricity..."
                placeholderTextColor={colors.textMuted}
                value={newSubName}
                onChangeText={setNewSubName}
                autoFocus
              />
              <TouchableOpacity
                style={[styles.inlineSaveBtn, { backgroundColor: effectiveAccent }]}
                onPress={handleCreateSub}
                disabled={savingSub}
              >
                {savingSub ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.inlineSaveBtnText}>Add</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.lowLevelScroll}
          >
            {subCategories.map((sub) => {
              const isSelected = sub.id === selectedSubCategoryId;
              return (
                <TouchableOpacity
                  key={sub.id}
                  style={[
                    styles.subChip,
                    isSelected
                      ? {
                          backgroundColor: effectiveAccent,
                          borderColor: effectiveAccent,
                        }
                      : {
                          backgroundColor: colors.cardElevated,
                          borderColor: colors.border,
                        },
                  ]}
                  onPress={() => handleSelectLowLevel(sub)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.subChipText,
                      { color: isSelected ? '#ffffff' : colors.textSecondary },
                      isSelected && { fontWeight: '700' },
                    ]}
                  >
                    {sub.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 4,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: theme.colors.textSecondary,
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  highLevelScroll: {
    paddingRight: 16,
    gap: 8,
    flexDirection: 'row',
  },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    minWidth: 120,
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  categoryCardText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.text,
  },
  subCategoryWrapper: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.colors.divider,
  },
  subHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  subSectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  addInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addInlineBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  inlineCreateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  inlineInput: {
    flex: 1,
    backgroundColor: theme.colors.inputBackground,
    borderWidth: 1,
    borderColor: theme.colors.inputBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: theme.colors.text,
  },
  inlineSaveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineSaveBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  lowLevelScroll: {
    gap: 8,
    paddingRight: 16,
    flexDirection: 'row',
  },
  subChip: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  subChipText: {
    fontSize: 12,
    fontWeight: '500',
    color: theme.colors.textSecondary,
  },
});
