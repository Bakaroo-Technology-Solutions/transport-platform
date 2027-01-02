import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Redirect, useRouter, useSegments } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useBrandingColors } from '@theme/BrandingContext';
import { mobileCanAccessPage, mobileDefaultRoute, mobileRoleGroup } from '@auth/access';
import { TenantHeader } from './TenantHeader';
import { useAuth } from '@auth/AuthContext';

export function RoleShell({ role, children }: { role: 'driver' | 'rider' | 'guardian'; children: ReactNode }) {
  const colors = useBrandingColors();
  const { session, hasPermission } = useAuth();
  const router = useRouter();
  const segments = useSegments() as readonly string[];
  const page = segments[1] ?? 'index';
  const home = page === 'index';
  const roleGroup = `(${role})` as '(driver)' | '(rider)' | '(guardian)';
  const detail = segments.length > 2 && segments[2] !== 'index';
  const titles: Record<string, string> = { rides: detail ? 'Trip details' : 'Trips', routes: detail ? 'Route manifest' : 'Routes', profile: 'Profile', notifications: 'Alerts', compliance: 'Documents & compliance', vehicle: 'My vehicles', riders: 'Linked riders', billing: 'Billing & payments', payments: 'Earnings' };
  const back = () => {
    // Keep portal navigation deterministic when a screen is opened from a
    // notification, dashboard shortcut, or external deep link.
    const destination = detail && ['rides', 'routes'].includes(page)
      ? `/(${role})/${page}`
      : `/(${role})`;
    router.replace(destination as never);
  };
  if (!session || session.identity.mustChangePassword || mobileRoleGroup(session) !== roleGroup
    || !mobileCanAccessPage(session, roleGroup, page)) return <Redirect href={mobileDefaultRoute(session) as never} />;
  return <View style={[styles.shell, { backgroundColor: colors.background }]}>
    <View style={[styles.header, { backgroundColor: colors.background }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={home ? 'Open account' : 'Go back'} hitSlop={4} style={styles.iconButton} onPress={home ? () => router.push(`/(${role})/profile` as never) : back}>
        <MaterialCommunityIcons accessible={false} name={home ? 'account-circle-outline' : 'arrow-left'} size={23} color={colors.textPrimary} />
      </Pressable>
      <View style={styles.center}><TenantHeader tenantId={session?.identity.tenantId} variant="appHeader" pageTitle={home ? undefined : titles[page]} /></View>
      {home && hasPermission('NOTIFICATION_VIEW')
        ? <Pressable accessibilityRole="button" accessibilityLabel="Open notifications" style={styles.iconButton} onPress={() => router.push(`/(${role})/notifications` as never)}><MaterialCommunityIcons accessible={false} name="bell-outline" color={colors.textPrimary} size={23} /></Pressable>
        : <View style={styles.iconButton} />}
    </View>
    <View style={[styles.body, { backgroundColor: colors.background }]}>{children}</View>
  </View>;
}
const styles = StyleSheet.create({
  shell: { flex: 1 },
  header: { minHeight: 60, paddingTop: 2, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', paddingBottom: 2 },
  iconButton: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  body: { flex: 1, overflow: 'hidden' },
});
