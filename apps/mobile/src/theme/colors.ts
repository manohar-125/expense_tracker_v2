// Strict 3-Color Classical Book Palettes: Cream + Warm Beige + Espresso Brown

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
  stock: string;
  bond: string;
  fd: string;

  warning: string;
  warningLight: string;

  inputBackground: string;
  inputBorder: string;
  inputFocusedBorder: string;
}

// Light Mode: Cream (#F5EFE6) + Warm Beige (#EAE0D0 / #DED0BC) + Espresso Brown (#3E2723 / #6F4E37)
export const classicalLightTheme: ThemeColors = {
  background: '#F5EFE6',
  card: '#FAF7F2',
  cardElevated: '#EFE7DA',
  cardBorder: '#DED0BC',
  border: '#DED0BC',
  borderLight: '#E8DDD0',
  divider: '#E6DAC8',

  text: '#2C1D17',
  textSecondary: '#6B5347',
  textMuted: '#998273',

  primary: '#3E2723',
  primaryLight: '#EAE0D0',
  primaryDark: '#2A1A17',
  accent: '#6F4E37',

  outflow: '#4A2E26',
  outflowLight: '#EDE2D8',
  danger: '#4A2E26',
  dangerLight: '#EDE2D8',

  success: '#6F4E37',
  successLight: '#EDE3D4',
  savingsPrimary: '#6F4E37',
  savingsLight: '#EDE3D4',
  savingsDark: '#4E342E',
  savingsGold: '#7A5C48',
  savingsGoldLight: '#EFE6D8',

  gold: '#6F4E37',
  goldLight: '#EDE3D4',
  brass: '#7A5C48',
  stock: '#3E2723',
  bond: '#5D4037',
  fd: '#6F4E37',

  warning: '#7A5C48',
  warningLight: '#EFE6D8',

  inputBackground: '#FFFDF9',
  inputBorder: '#D8C8B4',
  inputFocusedBorder: '#3E2723',
};

// Dark Mode: Dark Roast Espresso (#1A1412) + Cocoa (#241C18 / #44342D) + Warm Cream/Beige (#F5EFE6 / #D7C0A8)
export const classicalDarkTheme: ThemeColors = {
  background: '#1A1412',
  card: '#241C18',
  cardElevated: '#2F241F',
  cardBorder: '#44342D',
  border: '#44342D',
  borderLight: '#382B25',
  divider: '#382B25',

  text: '#F5EFE6',
  textSecondary: '#CBB9A8',
  textMuted: '#948071',

  primary: '#6F4E37',
  primaryLight: '#362720',
  primaryDark: '#5A3E2B',
  accent: '#D7C0A8',

  outflow: '#5D4037',
  outflowLight: '#362520',
  danger: '#D7C0A8',
  dangerLight: '#362520',

  success: '#CBB9A8',
  successLight: '#342821',
  savingsPrimary: '#7A5C48',
  savingsLight: '#342821',
  savingsDark: '#5D4037',
  savingsGold: '#D7C0A8',
  savingsGoldLight: '#382B23',

  gold: '#D7C0A8',
  goldLight: '#382B23',
  brass: '#D7C0A8',
  stock: '#CBB9A8',
  bond: '#B59E8C',
  fd: '#D7C0A8',

  warning: '#D7C0A8',
  warningLight: '#382B23',

  inputBackground: '#201815',
  inputBorder: '#44342D',
  inputFocusedBorder: '#D7C0A8',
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
    'Food & Dining': { icon: 'restaurant', color: '#4E342E', bg: '#EAE0D0' },
    'Food & Meals': { icon: 'restaurant', color: '#4E342E', bg: '#EAE0D0' },
    'Housing & Bills': { icon: 'home', color: '#4E342E', bg: '#EAE0D0' },
    'Bills & Utilities': { icon: 'flash', color: '#4E342E', bg: '#EAE0D0' },
    'Utilities': { icon: 'flash', color: '#4E342E', bg: '#EAE0D0' },
    'Transport & Travel': { icon: 'car-sport', color: '#4E342E', bg: '#EAE0D0' },
    'Transport': { icon: 'car-sport', color: '#4E342E', bg: '#EAE0D0' },
    'Travel & Transport': { icon: 'car-sport', color: '#4E342E', bg: '#EAE0D0' },
    'Shopping & Personal': { icon: 'cart', color: '#4E342E', bg: '#EAE0D0' },
    'Shopping': { icon: 'cart', color: '#4E342E', bg: '#EAE0D0' },
    'Health & Wellness': { icon: 'heart', color: '#4E342E', bg: '#EAE0D0' },
    'Health & Fitness': { icon: 'heart', color: '#4E342E', bg: '#EAE0D0' },
    'Entertainment & Subscriptions': { icon: 'film', color: '#4E342E', bg: '#EAE0D0' },
    'Business & Ops': { icon: 'briefcase', color: '#4E342E', bg: '#EAE0D0' },
    'Office Supplies': { icon: 'briefcase', color: '#4E342E', bg: '#EAE0D0' },
    'Software & Subscriptions': { icon: 'code-slash', color: '#4E342E', bg: '#EAE0D0' },
    'Finance, Insurance & Taxes': { icon: 'shield-checkmark', color: '#4E342E', bg: '#EAE0D0' },
    'Gifts, Education & Misc': { icon: 'gift', color: '#4E342E', bg: '#EAE0D0' },
    'Default': { icon: 'receipt', color: '#4E342E', bg: '#EAE0D0' },
  } as Record<string, { icon: string; color: string; bg: string }>,
};

export function getCategoryStyle(name?: string, iconOverride?: string) {
  if (!name) return theme.categories['Default'];
  for (const [key, value] of Object.entries(theme.categories)) {
    if (name.toLowerCase().includes(key.toLowerCase()) || key.toLowerCase().includes(name.toLowerCase())) {
      return iconOverride ? { ...value, icon: iconOverride } : value;
    }
  }
  return iconOverride ? { ...theme.categories['Default'], icon: iconOverride } : theme.categories['Default'];
}
