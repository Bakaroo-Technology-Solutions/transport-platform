import { tripStatusLabel } from '@utils/tripPresentation';
import { StyleSheet, View, Text, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useBrandingColors } from '@theme/BrandingContext';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { AppBadge } from './ui';
import { TripRoute } from './TripRoute';
import { Radius, Spacing, Typography } from '@theme/tokens';
import type { DriverPortalRideSummaryRecord } from '@api/driverPortalApi';
import { formatShortDateTime } from '@utils/formatDate';

export function RideCard({ ride, onPress, showStatus = true }: {
  ride: DriverPortalRideSummaryRecord; onPress: () => void; showStatus?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const colors = useBrandingColors();
  return <Pressable accessibilityRole="button" accessibilityLabel={`${ride.rideNumber}. ${ride.riderName || 'Rider not provided'}. ${tripStatusLabel(ride.status)}. ${formatShortDateTime(ride.scheduledPickupAt)}. Pickup: ${ride.pickupAddress || 'Not provided'}. Drop-off: ${ride.dropoffAddress || 'Not provided'}.`}
    accessibilityHint="Opens the schedule, route, and trip actions" onPress={onPress}
    style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
    <View style={styles.header}>
      <Text style={styles.rideNumber}>{ride.rideNumber}</Text>
      {showStatus ? <AppBadge status={ride.status} /> : null}
    </View>
    <View style={styles.person}>
      <Text style={styles.riderName}>{ride.riderName || 'Rider not provided'}</Text>
      {ride.guardianName ? <Text style={styles.meta}>Guardian: {ride.guardianName}</Text> : null}
      {ride.journeyLeg ? <Text style={styles.meta}>{ride.journeyLeg === 'RETURN' ? 'Return trip' : 'Outbound trip'}</Text> : null}
    </View>
    <TripRoute pickup={ride.pickupAddress} dropoff={ride.dropoffAddress} />
    <View style={styles.footer}>
      <View style={styles.schedule}><MaterialCommunityIcons accessible={false} name="clock-outline" size={17} color={colors.textSecondary} /><Text style={styles.time}>{formatShortDateTime(ride.scheduledPickupAt)}</Text></View>
      <MaterialCommunityIcons accessible={false} name="chevron-right" size={22} color={colors.primary} />
    </View>
  </Pressable>;
}
const createStyles = (colors: BrandColors) => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.md },
  pressed: { opacity: 0.8 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm, justifyContent: 'space-between' },
  rideNumber: { flexShrink: 1, fontFamily: Typography.fontBodyMedium, fontSize: Typography.sizeSm, color: colors.textSecondary },
  person: { gap: Spacing.xs },
  riderName: { fontFamily: Typography.fontHeading, fontSize: Typography.sizeXl, color: colors.textPrimary },
  meta: { fontFamily: Typography.fontBody, fontSize: Typography.sizeSm, color: colors.textSecondary, lineHeight: 20 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: Spacing.md },
  schedule: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  time: { flex: 1, fontFamily: Typography.fontBodyMedium, fontSize: Typography.sizeSm, color: colors.textSecondary, lineHeight: 21 },
});
