// Classical Financial Ledger Palettes

export interface ThemeColors {
  background: string;
  card: string;
  cardElevated: string;
  cardBorder: string;
  border: string;
  borderLight: string;
  divider: string;

  text: string;
  textSecondary: string;
  textMuted: string;

  primary: string;
  primaryLight: string;
  primaryDark: string;
  accent: string;

  // Outflow / Debit (Terracotta Crimson)
  outflow: string;
  outflowLight: string;
  danger: string;
  dangerLight: string;

  // Inflow / Credit / Mindful Saved (Emerald Sage)
  success: string;
  successLight: string;
  savingsPrimary: string;
  savingsLight: string;
  savingsDark: string;
  savingsGold: string;
  savingsGoldLight: string;

  // Investment Highlight (Antique Brass / Gold)
  gold: string;
  goldLight: string;
  brass: string;
  stock: string;
  bond: string;
  fd: string;

  warning: string;
  warningLight: string;

  inputBackground: string;
  inputBorder: string;
  inputFocusedBorder: string;
}

export const classicalLightTheme: ThemeColors = {
  // Canvas: Warm Archival Paper / Alabaster
  background: '#F7F5F0',
  card: '#FFFFFF',
  cardElevated: '#FCFAF7',
  cardBorder: '#DED9CE',
  border: '#DED9CE',
  borderLight: '#ECE7DD',
  divider: '#E5E0D5',

  // Ink Text
  text: '#1A2230',
  textSecondary: '#5C6470',
  textMuted: '#8A92A0',

  // British Racing / Forest Green primary
  primary: '#1B4332',
  primaryLight: '#E8EFEA',
  primaryDark: '#112B20',
  accent: '#1E3A5F', // Classic Navy

  // Terracotta Crimson (Debit)
  outflow: '#B8332A',
  outflowLight: '#FBEBEA',
  danger: '#B8332A',
  dangerLight: '#FBEBEA',

  // Emerald Sage (Credit / Mindful Saved)
  success: '#1E6F50',
  successLight: '#E8F3EE',
  savingsPrimary: '#1E6F50',
  savingsLight: '#E8F3EE',
  savingsDark: '#134D37',
  savingsGold: '#9A6B1E',
  savingsGoldLight: '#F8F2E6',

  // Antique Brass / Gold & Assets
  gold: '#9A6B1E',
  goldLight: '#F8F2E6',
  brass: '#9A6B1E',
  stock: '#1E3A5F', // Classic Navy
  bond: '#5B4078', // Imperial Plum
  fd: '#1E6F50',    // Sage FD

  warning: '#C07D18',
  warningLight: '#FDF6E8',

  inputBackground: '#FAF8F5',
  inputBorder: '#DED9CE',
  inputFocusedBorder: '#1B4332',
};

export const classicalDarkTheme: ThemeColors = {
  // Midnight Study Canvas
  background: '#121417',
  card: '#1B1E23',
  cardElevated: '#24282F',
  cardBorder: '#2C313A',
  border: '#2C313A',
  borderLight: '#23272F',
  divider: '#2A2F38',

  // Warm Off-White Text
  text: '#F2EFE9',
  textSecondary: '#9BA1AA',
  textMuted: '#686F7A',

  // Sage Green brand
  primary: '#34D399',
  primaryLight: 'rgba(52, 211, 153, 0.15)',
  primaryDark: '#10B981',
  accent: '#60A5FA', // Classic Royal Blue

  // Crimson Outflow
  outflow: '#F87171',
  outflowLight: 'rgba(248, 113, 113, 0.15)',
  danger: '#F87171',
  dangerLight: 'rgba(248, 113, 113, 0.15)',

  // Emerald Sage Credit
  success: '#4ADE80',
  successLight: 'rgba(74, 222, 128, 0.15)',
  savingsPrimary: '#4ADE80',
  savingsLight: 'rgba(74, 222, 128, 0.15)',
  savingsDark: '#22C55E',
  savingsGold: '#EAB308',
  savingsGoldLight: 'rgba(234, 179, 8, 0.15)',

  // Brass Gold & Assets
  gold: '#EAB308',
  goldLight: 'rgba(234, 179, 8, 0.15)',
  brass: '#EAB308',
  stock: '#60A5FA',
  bond: '#A78BFA',
  fd: '#4ADE80',

  warning: '#FBBF24',
  warningLight: 'rgba(251, 191, 36, 0.15)',

  inputBackground: '#16191E',
  inputBorder: '#2C313A',
  inputFocusedBorder: '#34D399',
};

export const theme = {
  colors: classicalLightTheme,

  radius: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 22,
    pill: 9999,
  },

  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
  },

  categories: {
    'Food & Dining': { icon: 'restaurant', color: '#B85D19', bg: '#FAF0E6' },
    'Food & Meals': { icon: 'restaurant', color: '#B85D19', bg: '#FAF0E6' },
    'Transport': { icon: 'car-sport', color: '#1E3A5F', bg: '#EBF1F7' },
    'Travel & Transport': { icon: 'car-sport', color: '#1E3A5F', bg: '#EBF1F7' },
    'Bills & Utilities': { icon: 'flash', color: '#9A6B1E', bg: '#F8F2E6' },
    'Utilities': { icon: 'flash', color: '#9A6B1E', bg: '#F8F2E6' },
    'Shopping': { icon: 'cart', color: '#8C314E', bg: '#F8EBF0' },
    'Business & Ops': { icon: 'briefcase', color: '#1B4332', bg: '#E8EFEA' },
    'Office Supplies': { icon: 'briefcase', color: '#1B4332', bg: '#E8EFEA' },
    'Software & Subscriptions': { icon: 'code-slash', color: '#5B4078', bg: '#F2EEF8' },
    'Health & Fitness': { icon: 'heart', color: '#1E6F50', bg: '#E8F3EE' },
    'Default': { icon: 'receipt', color: '#5C6470', bg: '#ECEAE4' },
  } as Record<string, { icon: string; color: string; bg: string }>,
};

export function getCategoryStyle(name?: string, iconOverride?: string, colorOverride?: string) {
  if (colorOverride) {
    return {
      icon: iconOverride || 'folder',
      color: colorOverride,
      bg: `${colorOverride}22`,
    };
  }
  if (!name) return theme.categories['Default'];
  for (const [key, value] of Object.entries(theme.categories)) {
    if (name.toLowerCase().includes(key.toLowerCase()) || key.toLowerCase().includes(name.toLowerCase())) {
      return value;
    }
  }
  return theme.categories['Default'];
}
