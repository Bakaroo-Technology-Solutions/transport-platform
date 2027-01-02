import { RoleShell } from '@components/RoleShell';
import { useRoleTabOptions } from '@hooks/useRoleTabOptions';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@auth/AuthContext';

export default function GuardianLayout() {
  const screenOptions = useRoleTabOptions();
  const { hasPermission } = useAuth();
  return (
    <RoleShell role="guardian"><Tabs backBehavior="initialRoute"
      screenOptions={screenOptions}
    >
      <Tabs.Screen
        name="index"
        options={{
          href: hasPermission('GUARDIAN_PORTAL_TRIP_VIEW') ? undefined : null,
          title: 'Home',
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'home' : 'home-outline'} size={size} color={color} />,
        }}
      />
      <Tabs.Screen name="billing" options={{ href: hasPermission('GUARDIAN_PORTAL_BILLING_VIEW') ? undefined : null, title: 'Billing', tabBarIcon: ({ color, size }) => <Ionicons name="wallet-outline" size={size} color={color} /> }} />
      <Tabs.Screen
        name="riders"
        options={{
          href: hasPermission('GUARDIAN_PORTAL_LINKED_RIDER_VIEW') ? undefined : null,
          title: 'Riders',
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'people' : 'people-outline'} size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="rides"
        options={{
          href: hasPermission('GUARDIAN_PORTAL_TRIP_VIEW') ? undefined : null,
          popToTopOnBlur: true, // Reopening Trips should return to its list, not an old tracking detail.
          title: 'Trips',
          tabBarIcon: ({ color, size }) => <Ionicons name="car-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          href: hasPermission('NOTIFICATION_VIEW') ? undefined : null,
          title: 'Alerts',
          tabBarIcon: ({ color, size }) => <Ionicons name="notifications-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          href: hasPermission('GUARDIAN_PORTAL_TRIP_VIEW') ? undefined : null,
          title: 'Profile',
          tabBarIcon: ({ color, size }) => <Ionicons name="person-outline" size={size} color={color} />,
        }}
      />
    </Tabs></RoleShell>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from '@components/ScreenErrorBoundary';
