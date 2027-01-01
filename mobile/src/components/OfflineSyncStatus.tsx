import { useBrandingColors } from '@theme/BrandingContext';
import { Typography } from '@theme/tokens';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@auth/AuthContext';
import { mobileRoleGroup } from '@auth/access';
import { useOfflineQueue } from '@stores/offlineQueueStore';
import { AppButton } from './ui';
export function OfflineSyncStatus() {
  const colors = useBrandingColors();
  const { session, hasPermission } = useAuth();
  const router=useRouter();
  const { queue, conflicts }=useOfflineQueue();
  if(!session || mobileRoleGroup(session) !== '(driver)' || !hasPermission('DRIVER_PORTAL_RIDE_STATUS_UPDATE')) return null;
  const { id, tenantId, subscriptionRecovery } = session.identity;
  const owned=queue.filter(item=>item.userId===id && item.tenantId===tenantId);
  const reviews=conflicts.filter(item=>item.userId===id && item.tenantId===tenantId);
  const rideId=owned[0]?.rideId ?? reviews[0]?.rideId;
  if(!rideId) return subscriptionRecovery ? <View accessibilityRole="alert" style={{ padding: 12, backgroundColor: colors.warningSoft }}><Text style={{ color: colors.warning }}>Your company has an overdue subscription payment. You can finish trips already in progress; new trips are unavailable. Contact dispatch.</Text></View> : null;
  return <View accessibilityRole="alert" style={{ padding: 12, gap: 8, backgroundColor: colors.warningSoft }}>
    <Text style={{ fontFamily: Typography.fontBody, color: colors.warning, lineHeight: 22 }}>{owned.length} {owned.length === 1 ? 'update' : 'updates'} pending · {owned.filter(item=>item.failed).length + reviews.length} need attention. Stay signed in to sync. Signing out removes pending updates.</Text>
    <AppButton label="Review trip sync" variant="outlined" onPress={()=>router.push(`/(driver)/rides/${rideId}` as never)} />
  </View>;
}
