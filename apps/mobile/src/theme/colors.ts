// Classical Financial Ledger Palettes
// Light Mode: "Warm Ivory Passbook"
// Dark Mode:  "Midnight Study Ledger"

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
  primaryInk: string;
  primaryLight: string;
  primaryDark: string;
  accent: string;

  outflow: string;
  outflowLight: string;
  danger: string;
  dangerLight: string;

  success: string;
  successLight: string;
  savingsPrimary: string;
  savingsLight: string;
  savingsDark: string;
  savingsGold: string;
  savingsGoldLight: string;

  gold: string;
  goldLight: string;
  brass: string;
  brassLight: string;
  stock: string;
  bond: string;
  fd: string;

  warning: string;
  warningLight: string;

  inputBackground: string;
  inputBorder: string;
  inputFocusedBorder: string;
  onPrimary: string;
}

// Light Mode ("Warm Ivory Passbook")
// #F7F5F0 bg, #FFFFFF surfaces, #DED9CE 1px hairline borders,
// #1A2230 primary ink, #5C6470 muted ink,
// #1B4332 forest green primary accent, #B8332A terracotta expense ink,
// #1E6F50 sage savings ink, #9A6B1E antique brass investment accent.
export const classicalLightTheme: ThemeColors = {
  background: '#F7F5F0',
  card: '#FFFFFF',
  cardElevated: '#EFECE4',
  cardBorder: '#DED9CE',
  border: '#DED9CE',
  borderLight: '#EAE5DB',
  divider: '#EAE5DB',

  text: '#1A2230',
  textSecondary: '#5C6470',
  textMuted: '#5C6470',

  primary: '#1B4332',
  primaryInk: '#1B4332',
  primaryLight: '#E7EFEA',
  primaryDark: '#122D21',
  accent: '#9A6B1E',

  outflow: '#B8332A',
  outflowLight: '#F9EAE8',
  danger: '#B8332A',
  dangerLight: '#F9EAE8',

  success: '#1E6F50',
  successLight: '#E6F2EC',
  savingsPrimary: '#1E6F50',
  savingsLight: '#E6F2EC',
  savingsDark: '#144D37',
  savingsGold: '#9A6B1E',
  savingsGoldLight: '#F7F0E2',

  gold: '#9A6B1E',
  goldLight: '#F7F0E2',
  brass: '#9A6B1E',
  brassLight: '#F7F0E2',
  stock: '#1B4332',
  bond: '#365475',
  fd: '#9A6B1E',

  warning: '#9A6B1E',
  warningLight: '#F7F0E2',

  inputBackground: '#FFFFFF',
  inputBorder: '#DED9CE',
  inputFocusedBorder: '#1B4332',
  onPrimary: '#FFFFFF',
};

// Dark Mode ("Midnight Study Ledger")
// #121417 bg, #1B1E23 surfaces, #2C313A 1px borders,
// #F2EFE9 primary text, #9BA1AA secondary text.
export const classicalDarkTheme: ThemeColors = {
  background: '#121417',
  card: '#1B1E23',
  cardElevated: '#23272E',
  cardBorder: '#2C313A',
  border: '#2C313A',
  borderLight: '#262B33',
  divider: '#262B33',

  text: '#F2EFE9',
  textSecondary: '#9BA1AA',
  textMuted: '#9BA1AA',

  primary: '#2D6A4F',
  primaryInk: '#52B788',
  primaryLight: '#192922',
  primaryDark: '#1B4332',
  accent: '#D4A359',

  outflow: '#E06C62',
  outflowLight: '#2D1D1C',
  danger: '#E06C62',
  dangerLight: '#2D1D1C',

  success: '#4EAD82',
  successLight: '#192922',
  savingsPrimary: '#4EAD82',
  savingsLight: '#192922',
  savingsDark: '#2D6A4F',
  savingsGold: '#D4A359',
  savingsGoldLight: '#292318',

  gold: '#D4A359',
  goldLight: '#292318',
  brass: '#D4A359',
  brassLight: '#292318',
  stock: '#52B788',
  bond: '#7DA2C9',
  fd: '#D4A359',

  warning: '#D4A359',
  warningLight: '#292318',

  inputBackground: '#16191D',
  inputBorder: '#2C313A',
  inputFocusedBorder: '#52B788',
  onPrimary: '#FFFFFF',
};

export const theme = {
  colors: classicalLightTheme,

  radius: {
    xs: 4,
    sm: 8,
    md: 10,
    lg: 12,
    xl: 16,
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
    'Food & Dining': { icon: 'restaurant-outline' },
    'Food & Meals': { icon: 'restaurant-outline' },
    'Housing & Bills': { icon: 'home-outline' },
    'Bills & Utilities': { icon: 'flash-outline' },
    'Utilities': { icon: 'flash-outline' },
    'Transport & Travel': { icon: 'car-sport-outline' },
    'Transport': { icon: 'car-sport-outline' },
    'Travel & Transport': { icon: 'car-sport-outline' },
    'Shopping & Personal': { icon: 'bag-outline' },
    'Shopping': { icon: 'bag-outline' },
    'Health & Wellness': { icon: 'heart-outline' },
    'Health & Fitness': { icon: 'heart-outline' },
    'Entertainment & Subscriptions': { icon: 'film-outline' },
    'Business & Ops': { icon: 'briefcase-outline' },
    'Office Supplies': { icon: 'briefcase-outline' },
    'Software & Subscriptions': { icon: 'code-slash-outline' },
    'Finance, Insurance & Taxes': { icon: 'shield-checkmark-outline' },
    'Gifts, Education & Misc': { icon: 'gift-outline' },
    'Default': { icon: 'receipt-outline' },
  } as Record<string, { icon: string }>,
};

export function getCategoryStyle(
  name?: string,
  iconOverride?: string,
  palette: ThemeColors = classicalLightTheme,
) {
  let icon = iconOverride || theme.categories['Default'].icon;
  if (name && !iconOverride) {
    const lower = name.toLowerCase();
    for (const [key, value] of Object.entries(theme.categories)) {
      if (lower.includes(key.toLowerCase()) || key.toLowerCase().includes(lower)) {
        icon = value.icon;
        break;
      }
    }
  }
  return {
    icon,
    color: palette.primaryInk,
    bg: palette.cardElevated,
  };
}
