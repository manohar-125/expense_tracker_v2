import { Tabs as ExpoTabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme';

const Tabs = ExpoTabs as any;

export default function TabLayout() {
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primaryInk,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.cardBorder,
          borderTopWidth: 1,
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
          fontWeight: '700',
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
          headerShown: false,
          tabBarIcon: (props: { color: any; size: number }) => (
            <Ionicons name="book-outline" size={props.size} color={props.color} />
          ),
        }}
      />
      <Tabs.Screen
        name="expenses"
        options={{
          title: 'Ledger',
          tabBarIcon: (props: { color: any; size: number }) => (
            <Ionicons name="receipt-outline" size={props.size} color={props.color} />
          ),
        }}
      />
      <Tabs.Screen
        name="add"
        options={{
          title: 'Add',
          tabBarIcon: (props: { color: any; size: number; focused?: boolean }) => (
            <Ionicons
              name={props.focused ? 'add-circle' : 'add-circle-outline'}
              size={props.size + 4}
              color={props.focused ? colors.primaryInk : colors.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="portfolio"
        options={{
          title: 'Portfolio',
          tabBarIcon: (props: { color: any; size: number }) => (
            <Ionicons name="trending-up-outline" size={props.size} color={props.color} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: (props: { color: any; size: number }) => (
            <Ionicons name="settings-outline" size={props.size} color={props.color} />
          ),
        }}
      />
    </Tabs>
  );
}
