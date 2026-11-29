import { Tabs as ExpoTabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';

const Tabs = ExpoTabs as any;

export default function TabLayout() {
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.cardBorder,
          height: 60,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '700',
        },
        headerStyle: {
          backgroundColor: colors.background,
        },
        headerTitleStyle: {
          fontWeight: '800',
          fontSize: 17,
          color: colors.text,
        },
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: (props: { color: any; size: number }) => (
            <Ionicons name="wallet" size={props.size} color={props.color} />
          ),
        }}
      />
      <Tabs.Screen
        name="expenses"
        options={{
          title: 'Ledger',
          tabBarIcon: (props: { color: any; size: number }) => (
            <Ionicons name="receipt" size={props.size} color={props.color} />
          ),
        }}
      />
      <Tabs.Screen
        name="add"
        options={{
          title: '+ Add',
          tabBarIcon: (props: { color: any; size: number }) => (
            <Ionicons name="add-circle" size={props.size + 4} color={colors.primary} />
          ),
        }}
      />
      <Tabs.Screen
        name="portfolio"
        options={{
          title: 'Portfolio',
          tabBarIcon: (props: { color: any; size: number }) => (
            <Ionicons name="trending-up" size={props.size} color={props.color} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: (props: { color: any; size: number }) => (
            <Ionicons name="settings-sharp" size={props.size} color={props.color} />
          ),
        }}
      />
    </Tabs>
  );
}
