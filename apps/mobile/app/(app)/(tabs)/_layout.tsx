import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Role } from '@tasknest/shared';

import { useTokens } from '@/lib/theme/theme';
import { useAuthStore } from '@/store/auth';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

type TabRoute = 'index' | 'manage' | 'tasks' | 'calendar' | 'notifications' | 'profile';

interface TabConfig {
  name: TabRoute;
  title: string;
  icon: IoniconName;
  iconFocused: IoniconName;
}

const STUDENT_TABS: readonly TabConfig[] = [
  { name: 'index', title: 'Dashboard', icon: 'grid-outline', iconFocused: 'grid' },
  { name: 'tasks', title: 'Tasks', icon: 'checkbox-outline', iconFocused: 'checkbox' },
  { name: 'calendar', title: 'Calendar', icon: 'calendar-outline', iconFocused: 'calendar' },
  {
    name: 'notifications',
    title: 'Alerts',
    icon: 'notifications-outline',
    iconFocused: 'notifications',
  },
  { name: 'profile', title: 'Profile', icon: 'person-outline', iconFocused: 'person' },
];

const TEACHER_TABS: readonly TabConfig[] = [
  { name: 'manage', title: 'Manage', icon: 'briefcase-outline', iconFocused: 'briefcase' },
  { name: 'tasks', title: 'Tasks', icon: 'checkbox-outline', iconFocused: 'checkbox' },
  {
    name: 'notifications',
    title: 'Alerts',
    icon: 'notifications-outline',
    iconFocused: 'notifications',
  },
  { name: 'profile', title: 'Profile', icon: 'person-outline', iconFocused: 'person' },
];

export default function TabsLayout() {
  const user = useAuthStore((state) => state.user);
  const isTeacher = user?.role === Role.TEACHER;
  const tokens = useTokens();

  const visible = isTeacher ? TEACHER_TABS : STUDENT_TABS;
  const hidden = isTeacher ? STUDENT_TABS : TEACHER_TABS;

  return (
    <Tabs
      initialRouteName={isTeacher ? 'manage' : 'index'}
      screenOptions={{
        headerShown: true,
        headerShadowVisible: false,
        headerStyle: { backgroundColor: tokens.colors.surface },
        headerTintColor: tokens.colors.onSurface,
        tabBarActiveTintColor: tokens.colors.primary,
        tabBarInactiveTintColor: tokens.colors.onSurfaceVariant,
        tabBarStyle: {
          backgroundColor: tokens.colors.surface,
          borderTopColor: tokens.colors.outlineVariant,
        },
        tabBarHideOnKeyboard: true,
      }}
    >
      {visible.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ color, size, focused }) => (
              <Ionicons name={focused ? tab.iconFocused : tab.icon} size={size} color={color} />
            ),
          }}
        />
      ))}
      {hidden.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ href: null }} />
      ))}
    </Tabs>
  );
}
