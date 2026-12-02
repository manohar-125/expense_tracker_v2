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
import { getCategoryStyle, useTheme } from '../theme';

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
    } catch {}
    if (onSelectCategory) onSelectCategory(cat.id);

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
    } catch {}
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
      } catch {}
      if (onCategoryAdded) {
        onCategoryAdded();
      }
      if (onSelectSubCategory) onSelectSubCategory(created.id);
      if (onSelect) onSelect(activeCategory.id, created.id);
    } catch (e) {
      console.error('Failed to create subcategory', e);
    } finally {
      setSavingSub(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>CATEGORY</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.highLevelScroll}
      >
        {categories.map((cat) => {
          const isSelected = cat.id === selectedCategoryId;
          const styleInfo = getCategoryStyle(cat.name, cat.icon || undefined, colors);

          return (
            <TouchableOpacity
              key={cat.id}
              style={[
                styles.categoryCard,
                isSelected
                  ? {
                      borderColor: effectiveAccent,
                      backgroundColor: colors.primaryLight,
                    }
                  : {
                      borderColor: colors.cardBorder,
                      backgroundColor: colors.card,
                    },
              ]}
              onPress={() => handleSelectHighLevel(cat)}
              activeOpacity={0.75}
            >
              <View
                style={[
                  styles.iconBadge,
                  { backgroundColor: isSelected ? effectiveAccent : colors.cardElevated },
                ]}
              >
                <Ionicons
                  name={styleInfo.icon as any}
                  size={16}
                  color={isSelected ? colors.onPrimary : colors.primaryInk}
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

      {Boolean(activeCategory) ? (
        <View style={[styles.subCategoryWrapper, { borderTopColor: colors.divider }]}>
          <View style={styles.subHeaderRow}>
            <Text
              style={[styles.subSectionLabel, { color: colors.textMuted }]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              SUB-CATEGORY · {activeCategory?.name}
            </Text>
            <TouchableOpacity
              style={styles.addInlineBtn}
              onPress={() => setCreatingSub(!creatingSub)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Ionicons
                name={creatingSub ? 'close-circle-outline' : 'add-circle-outline'}
                size={15}
                color={colors.primaryInk}
              />
              <Text style={[styles.addInlineBtnText, { color: colors.primaryInk }]}>
                {creatingSub ? 'Cancel' : 'New Sub'}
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
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Text style={[styles.inlineSaveBtnText, { color: colors.onPrimary }]}>Add</Text>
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
                          backgroundColor: colors.card,
                          borderColor: colors.cardBorder,
                        },
                  ]}
                  onPress={() => handleSelectLowLevel(sub)}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.subChipText,
                      { color: isSelected ? colors.onPrimary : colors.textSecondary },
                      isSelected && { fontWeight: '700' },
                    ]}
                    numberOfLines={1}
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
    gap: 8,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  highLevelScroll: {
    paddingRight: 8,
    gap: 8,
    flexDirection: 'row',
  },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  iconBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  categoryCardText: {
    fontSize: 12,
    fontWeight: '600',
  },
  subCategoryWrapper: {
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  subHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  subSectionLabel: {
    flex: 1,
    minWidth: 0,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  addInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  addInlineBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  inlineCreateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlineInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
  },
  inlineSaveBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineSaveBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  lowLevelScroll: {
    gap: 8,
    paddingRight: 8,
    flexDirection: 'row',
  },
  subChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 9999,
    borderWidth: 1,
  },
  subChipText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
