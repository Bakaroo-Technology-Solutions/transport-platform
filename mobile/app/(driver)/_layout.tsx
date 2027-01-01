import { RoleShell } from '@components/RoleShell';
import { useRoleTabOptions } from '@hooks/useRoleTabOptions';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@auth/AuthContext';

export default function DriverLayout() {
  const screenOptions = useRoleTabOptions();
  const { hasPermission, hasAnyPermission } = useAuth();
  return (
    <RoleShell role="driver"><Tabs backBehavior="history"
      screenOptions={screenOptions}
    >
      <Tabs.Screen
        name="index"
        options={{
          href: hasPermission('DRIVER_PORTAL_ASSIGNMENT_VIEW') ? undefined : null,
          title: 'Home',
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'home' : 'home-outline'} size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="rides"
        options={{
          href: hasPermission('DRIVER_PORTAL_ASSIGNMENT_VIEW') ? undefined : null,
          title: 'Trips',
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'car' : 'car-outline'} size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="routes"
        options={{
          href: hasPermission('DRIVER_PORTAL_ASSIGNMENT_VIEW') ? undefined : null,
          title: 'Routes',
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'map' : 'map-outline'} size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="payments"
        options={{
          href: hasAnyPermission(['DRIVER_EARNINGS_VIEW_OWN', 'DRIVER_PAYOUT_VIEW_OWN']) ? undefined : null,
          title: 'Earnings',
          tabBarIcon: ({ color, size }) => <Ionicons name="cash-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen name="notifications" options={{ href: null }} />
      <Tabs.Screen
        name="compliance"
        options={{
          href: hasPermission('DRIVER_PORTAL_COMPLIANCE_VIEW') ? undefined : null,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          href: hasPermission('DRIVER_PORTAL_ASSIGNMENT_VIEW') ? undefined : null,
          title: 'Profile',
          tabBarIcon: ({ color, size }) => <Ionicons name="person-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen name="vehicle" options={{ href: hasPermission('DRIVER_PORTAL_VEHICLE_VIEW') ? undefined : null }} />
    </Tabs></RoleShell>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from '@components/ScreenErrorBoundary';
