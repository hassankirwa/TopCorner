import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StyleSheet, type ColorValue } from 'react-native';

import { fonts } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

type IoniconName = keyof typeof Ionicons.glyphMap;

function tabIcon(name: IoniconName) {
  return ({ color, size }: { color: ColorValue; size: number }) => (
    <Ionicons name={name} size={size} color={color as string} />
  );
}

export default function TabsLayout() {
  const theme = useAppTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.accentText,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarStyle: {
          backgroundColor: theme.bgElevated,
          borderTopColor: theme.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: 82,
          paddingTop: 10,
        },
        tabBarLabelStyle: {
          fontFamily: fonts.bold,
          fontSize: 10,
        },
        sceneStyle: { backgroundColor: 'transparent' },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: tabIcon('home-outline') }} />
      <Tabs.Screen name="book" options={{ title: 'Book', tabBarIcon: tabIcon('calendar-outline') }} />
      <Tabs.Screen name="play" options={{ title: 'Play', tabBarIcon: tabIcon('football-outline') }} />
      <Tabs.Screen name="compete" options={{ title: 'Compete', tabBarIcon: tabIcon('trophy-outline') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: tabIcon('person-outline') }} />
    </Tabs>
  );
}
