import { UserFacingError } from '@utils/UserFacingError';
import { requestErrorMessage } from '@utils/requestError';
import { Disclosure } from '@components/Disclosure';
import { useSubmissionGuard } from '@hooks/useSubmissionGuard';
import { usePortalQuery as useQuery } from '@hooks/usePortalQuery';
import { useUnsavedChanges } from '@hooks/useUnsavedChanges';
import { canShowCachedResource } from '@utils/requestError';
import { RefreshNotice } from '@components/RefreshNotice';
import { formatMoney } from '@utils/formatMoney';
import { DetailRow as Row } from '@components/DetailRow';
import { TripRoute } from '@components/TripRoute';
import { screenPresentation } from '@theme/screenPresentation';
import { ScreenRefreshControl } from '@components/ScreenRefreshControl';
import { TripContactCard } from '@components/TripContactCard';
import * as Location from 'expo-location';
import {tripEvidenceApi} from '@api/tripEvidenceApi';
import {TripDeliveryEvidence} from '@components/TripDeliveryEvidence';
import { useTripScreenVisible, foregroundTripRefreshOptions } from '@hooks/useTripScreenVisible';
import { FormScrollView } from '@components/FormScrollView';
import { isTrackableTrip } from '@utils/tripPresentation';
import { useBrandingColors } from '@theme/BrandingContext';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { RequestError } from '@components/RequestError';
import { SupportContact } from '@components/SupportContact';
import React from 'react';
import {
  StyleSheet,
  View,
  Text,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import NetInfo, { useNetInfo } from '@react-native-community/netinfo';
import { startTripTracking, stopTripTracking, useTrackingState } from '../../../src/tracking/activeTrip';
import { driverPortalApi, type DriverRideAction } from '@api/driverPortalApi';
import { useOfflineQueue, pendingTripStatus } from '@stores/offlineQueueStore';
import { AppBadge, AppButton, AppInput } from '@components/ui';
import { LoadingState } from '@components/LoadingState';
import { Spacing, Typography } from '@theme/tokens';
import { formatShortDateTime } from '@utils/formatDate';
import { createIdempotencyKey } from '@utils/idempotencyKey';
import { useAuth } from '@auth/AuthContext';
import * as Linking from 'expo-linking';

const PRIMARY_STATUS_ACTIONS: Record<string, { action: DriverRideAction; label: string } | undefined> = {
  ASSIGNED: { action: 'driver-en-route', label: 'Head to pickup' },
  DRIVER_EN_ROUTE: { action: 'arrived', label: 'Mark arrived' },
  ARRIVED: { action: 'picked-up', label: 'Confirm pickup' },
  PICKED_UP: { action: 'dropped-off', label: 'Confirm drop-off' },
  DROPPED_OFF: { action: 'complete', label: 'Complete trip' },
};

const SECONDARY_STATUS_ACTIONS: Record<string, { action: DriverRideAction; label: string }[]> = {

  DRIVER_EN_ROUTE: [{ action: 'failed', label: 'Report failed trip' }],
  ARRIVED: [
    { action: 'no-show', label: 'Mark no-show' },
    { action: 'failed', label: 'Report failed trip' },
  ],
  PICKED_UP: [{ action: 'failed', label: 'Report failed trip' }],
  DROPPED_OFF: [{ action: 'failed', label: 'Report failed trip' }],
};

async function stopTrackingSafely(trip: Parameters<typeof stopTripTracking>[0]) {
  try { await stopTripTracking(trip); }
  catch { Alert.alert('Tracking cleanup incomplete', 'Location uploads are paused. Close the app and check location permission in Settings before continuing.'); }
}

export default function DriverRideDetailPage() {
  const styles = useThemedStyles(createStyles);
  const screenVisible = useTripScreenVisible();
  const colors = useBrandingColors();
  const { rideId } = useLocalSearchParams<{ rideId: string }>();
  const validRideId = typeof rideId === 'string' && /^[1-9]\d*$/.test(rideId) && Number.isSafeInteger(Number(rideId));
  const router = useRouter();
  const qc = useQueryClient();
  const network = useNetInfo();
  const { enqueue, queue, conflicts, dismissConflict, retry, cancelTripActions } = useOfflineQueue();
  const { session, hasPermission } = useAuth();
  const canViewAssignments = hasPermission('DRIVER_PORTAL_ASSIGNMENT_VIEW');
  const canUpdateRide = hasPermission('DRIVER_PORTAL_RIDE_STATUS_UPDATE');
  const canSubmitEvidence = hasPermission('DRIVER_PORTAL_EVIDENCE_SUBMIT');
  const canViewEarnings = hasPermission('DRIVER_EARNINGS_VIEW_OWN');
  const actionInFlightRef = React.useRef(false);
  const noteSubmission = useSubmissionGuard();
  const [note, setNote] = React.useState('');
  useUnsavedChanges(Boolean(note.trim()));
  const [odometerMiles, setOdometerMiles] = React.useState('');
  const [deliveryReady,setDeliveryReady]=React.useState(false);

  const { data: serverRide, isPending: isLoading, isError, error, refetch } = useQuery({
    queryKey: ['driver-ride', rideId],
    ...foregroundTripRefreshOptions,
    queryFn: ({ signal }) => driverPortalApi.getRide(Number(rideId), signal),
    enabled: screenVisible && validRideId && canViewAssignments,
  });

  const ride = serverRide && session?.identity.tenantId ? { ...serverRide,
    status: pendingTripStatus(serverRide.status, serverRide.id, { tenantId: session.identity.tenantId, userId: session.identity.id }, queue) as typeof serverRide.status,
  } : serverRide;
  const { data: earnings } = useQuery({
    queryKey: ['driver-payments'],
    queryFn: ({ signal }) => driverPortalApi.getPayments(signal),
    enabled: canViewEarnings && serverRide?.status === 'COMPLETED',
  });
  const rideEarnings = earnings?.entries.find(entry => entry.rideId === serverRide?.id && entry.entryType === 'EARNED');
  const pendingActions = queue.filter(item => item.rideId === Number(rideId) && item.userId === session?.identity.id && item.tenantId === session?.identity.tenantId);
  const blockedActions = pendingActions.some(item => item.failed) || conflicts.some(item => item.rideId === Number(rideId) && item.userId === session?.identity.id && item.tenantId === session?.identity.tenantId);

  async function refreshTrip() {
    if (!screenVisible) return;
    await refetch();
  }

  const { mutate: performAction, isPending: actionPending } = useMutation({
    mutationFn: async ({ action, idempotencyKey }: { action: DriverRideAction; idempotencyKey: string }) => {
      if (!canUpdateRide || (['arrived', 'picked-up', 'dropped-off', 'complete'].includes(action) && !canSubmitEvidence)) {
        throw new UserFacingError('You no longer have permission to update this trip.');
      }
      if (['arrived','picked-up','dropped-off'].includes(action)) {
        if (action !== 'arrived' && !/^\d{1,8}(\.\d)?$/.test(odometerMiles)) throw new UserFacingError('Enter the vehicle odometer reading in miles, to at most one decimal place.');
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== 'granted') throw new UserFacingError('Location permission is required to verify this milestone.');
        let locationTimeout: ReturnType<typeof setTimeout> | undefined;
        let fix: Location.LocationObject;
        try {
          fix = await Promise.race([
            Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High}),
            new Promise<never>((_resolve,reject)=>{ locationTimeout=setTimeout(()=>reject(new UserFacingError('Location timed out. Enable precise location, move to a clear area and retry.')),20000); }),
          ]);
        } finally { if (locationTimeout) clearTimeout(locationTimeout); }
        if (fix.mocked) throw new UserFacingError('Mocked location cannot verify a trip milestone.');
        await driverPortalApi.captureRideLocationSnapshot(Number(rideId), {latitude:fix.coords.latitude,longitude:fix.coords.longitude,accuracyMeters:fix.coords.accuracy,capturedAt:new Date(fix.timestamp).toISOString()});
        await tripEvidenceApi.capture(Number(rideId),action.toUpperCase().replace(/-/g,'_'),action==='arrived'?undefined:Number(odometerMiles),false);
      }
      return driverPortalApi.postRideAction(Number(rideId), action, idempotencyKey, ride?.status);
    },
    onSuccess: (updatedRide) => {
      setOdometerMiles('');
      qc.setQueryData(['driver-ride', rideId], updatedRide);
      if (!isTrackableTrip(updatedRide.status) && session?.identity.tenantId) void stopTrackingSafely({ rideId: updatedRide.id, tenantId: session.identity.tenantId, userId: session.identity.id });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => console.warn('Trip haptic feedback unavailable'));
      void qc.invalidateQueries();
    },
    onError: (err: Error) => { void qc.invalidateQueries(); Alert.alert('Trip not updated', requestErrorMessage(err, 'Refresh the trip and try again.')); },
    onSettled: () => {
      actionInFlightRef.current = false;
    },
  });

  const saveNote = useMutation({
    mutationFn: () => {
      if (!canUpdateRide) throw new UserFacingError('You no longer have permission to update this trip.');
      return driverPortalApi.addRideNote(Number(rideId), note.trim());
    },
    onSuccess: (updatedRide) => { setNote(''); qc.setQueryData(['driver-ride', rideId], updatedRide); void qc.invalidateQueries(); },
    onError: () => Alert.alert('Note could not be saved', 'Your note is still here. Check your connection and try again.'),
    onSettled: noteSubmission.end,
  });

  async function handleAction(action: DriverRideAction, label: string) {
    if (!canUpdateRide || (['arrived', 'picked-up', 'dropped-off', 'complete'].includes(action) && !canSubmitEvidence)) return;
    if (actionInFlightRef.current || blockedActions) {
      return;
    }
    actionInFlightRef.current = true;
    let net;
    try {
      net = await NetInfo.fetch();
    } catch {
      actionInFlightRef.current = false;
      Alert.alert('Connection unavailable', 'Try the trip action again when your connection is available.');
      return;
    }
    if (!net.isConnected || net.isInternetReachable === false || pendingActions.length > 0) {
      if (['arrived','picked-up','dropped-off','complete'].includes(action)) {
        actionInFlightRef.current=false;
        Alert.alert('Online verification required','Location milestones and completion require a connection so delivery evidence can be verified. Reconnect and refresh this trip.');
        return;
      }
      if (!session?.identity.tenantId || !ride) {
        actionInFlightRef.current = false;
        return;
      }
      Alert.alert('Confirm offline action', `${label}? This update will sync when you reconnect.`, [
        { text: 'Cancel', style: 'cancel', onPress: () => { actionInFlightRef.current = false; } },
        { text: 'Confirm', onPress: () => {
          enqueue(Number(rideId), action, { tenantId: session.identity.tenantId!, userId: session.identity.id }, ride.status);
          if (['dropped-off', 'failed', 'no-show', 'complete'].includes(action)) {
            void stopTrackingSafely({ rideId: Number(rideId), tenantId: session.identity.tenantId!, userId: session.identity.id });
          }
          actionInFlightRef.current = false;
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => console.warn('Trip haptic feedback unavailable'));
          Alert.alert('Offline', `Action "${label}" will sync when you're back online.`);
        } },
      ], { cancelable: true, onDismiss: () => { actionInFlightRef.current = false; } });
      return;
    }
    Alert.alert('Confirm', `${label}?`, [
      {
        text: 'Cancel',
        style: 'cancel',
        onPress: () => {
          actionInFlightRef.current = false;
        },
      },
      {
        text: 'Confirm',
        onPress: () => {
          performAction({ action, idempotencyKey: createIdempotencyKey('driver-action') });

        },
      },
    ], {
      cancelable: true,
      onDismiss: () => {
        actionInFlightRef.current = false;
      },
    });
  }

  const { data: rideActions } = useQuery({ queryKey: ["ride-actions"], queryFn: ({ signal }) => driverPortalApi.getRideActions(signal), staleTime: 3600000, enabled: canViewAssignments });
  const tracking = useTrackingState();
  React.useEffect(() => {
    if (!ride || !session?.identity.tenantId) return;
    if (canUpdateRide && ['DRIVER_EN_ROUTE', 'ARRIVED', 'PICKED_UP'].includes(ride.status)) {
      void startTripTracking({ rideId: ride.id, tenantId: session.identity.tenantId, userId: session.identity.id })
        .catch(() => Alert.alert('Tracking unavailable', 'Check location permission in Settings.'));
    } else if (['DROPPED_OFF', 'COMPLETED', 'CANCELLED', 'FAILED', 'RIDER_NO_SHOW', 'MISSED'].includes(ride.status)) {
      void stopTrackingSafely({ rideId: ride.id, tenantId: session.identity.tenantId, userId: session.identity.id });
    } else if (!canUpdateRide) {
      void stopTrackingSafely({ rideId: ride.id, tenantId: session.identity.tenantId, userId: session.identity.id });
    }
  }, [canUpdateRide, ride?.status, rideId, session?.identity.id]);

  if (!validRideId) return <RequestError message="This trip link is invalid. Open a trip from your list." retryLabel="Back to trips" onRetry={() => router.replace("/(driver)/rides")} />;
  if (isLoading) return <LoadingState />;
  if (!ride || (isError && !canShowCachedResource(error))) return <RequestError error={error} onRetry={() => void refetch()} />;

  const suggestedPrimaryAction = rideActions?.[ride.status] ?? PRIMARY_STATUS_ACTIONS[ride.status];
  const canPerformAction = (action: DriverRideAction) => canUpdateRide
    && (!['arrived', 'picked-up', 'dropped-off', 'complete'].includes(action) || canSubmitEvidence);
  const primaryAction = suggestedPrimaryAction && canPerformAction(suggestedPrimaryAction.action) ? suggestedPrimaryAction : undefined;
  const fallbackAction = PRIMARY_STATUS_ACTIONS[ride.status];
  const primaryLabel = fallbackAction && fallbackAction.action === primaryAction?.action
    ? fallbackAction.label : primaryAction?.label ?? '';
  const secondaryActions = (SECONDARY_STATUS_ACTIONS[ride.status] ?? []).filter(item => canPerformAction(item.action));
  const currentRideId = Number(rideId);
  const queuedAction = session?.identity.tenantId
    ? queue.find((item) => item.rideId === currentRideId
      && item.tenantId === session.identity.tenantId
      && item.userId === session.identity.id)
    : undefined;
  const actionConflict = session?.identity.tenantId
    ? conflicts.find((conflict) => conflict.rideId === currentRideId
      && conflict.tenantId === session.identity.tenantId
      && conflict.userId === session.identity.id)
    : undefined;

  return (
    <FormScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<ScreenRefreshControl onRefresh={refreshTrip} />}
    >
      {isError ? <RefreshNotice onRetry={() => void refetch()} /> : null}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <Text style={styles.heroTitle}>{ride.riderName || 'Rider not provided'}</Text>
          <AppBadge status={network.isConnected && network.isInternetReachable !== false ? 'ACTIVE' : 'PENDING'} label={network.isConnected && network.isInternetReachable !== false ? 'Online' : 'Offline'} />
        </View>
        <Text style={styles.rideNumberHero}>{ride.rideNumber}</Text>
        <View style={styles.heroMetaRow}>
          <Text style={styles.heroSchedule}>{formatShortDateTime(ride.scheduledPickupAt)}</Text>
          <AppBadge status={ride.status} />
          {pendingActions.length > 0 ? <Text style={styles.instructions}>Pending on this device • dispatch last confirmed {serverRide?.status.replace(/_/g, " ")}</Text> : null}
        </View>
      </View>



      {canViewEarnings && ride.status === 'COMPLETED' ? (
        <View style={styles.earningsCard}>
          <Text style={styles.earningsTitle}>Trip earnings</Text>
          {rideEarnings ? (
            <>
              <Text style={styles.earningsAmount}>
                {rideEarnings.amount == null
                  ? 'Amount not calculated yet'
                  : formatMoney(rideEarnings.amount, rideEarnings.currency)}
              </Text>
              <Text style={styles.instructions}>
                {rideEarnings.status === 'PENDING_CALCULATION'
                  ? 'Awaiting calculation.'
                  : rideEarnings.status === 'PENDING_REVIEW'
                    ? 'Awaiting provider approval.'
                    : 'Approved by your transport provider.'}
              </Text>
            </>
          ) : (
            <Text style={styles.instructions}>
              Earnings will appear after the trip charge is calculated.
            </Text>
          )}
        </View>
      ) : null}

      {canUpdateRide && isTrackableTrip(ride.status) && (<Text accessibilityRole="text" style={{ fontFamily: Typography.fontBody, color: colors.textSecondary, lineHeight: 22 }}>{tracking.rideId === ride.id ? tracking.message : 'Tracking is off for this trip'}{tracking.rideId === ride.id && tracking.lastSyncedAt ? ` • Last synced ${new Date(tracking.lastSyncedAt).toLocaleTimeString()}` : ""}</Text>)}

      {ride.linkedRideId ? <Text style={styles.instructions}>This is the {ride.journeyLeg?.toLowerCase()} leg. The paired journey has a separate assignment and completion status. Contact dispatch for changes.</Text> : null}
      <Section title={['PICKED_UP', 'DROPPED_OFF', 'COMPLETED'].includes(ride.status) ? 'Drop-off' : 'Pickup'}>
        <Text selectable style={styles.instructions}>{(['PICKED_UP', 'DROPPED_OFF', 'COMPLETED'].includes(ride.status) ? ride.dropoffAddress : ride.pickupAddress) || 'Address not provided'}</Text>
      </Section>
      {/* Action */}
      {canUpdateRide && canSubmitEvidence && ['ARRIVED','PICKED_UP'].includes(ride.status)?<AppInput label="Vehicle odometer (miles)" value={odometerMiles} onChangeText={setOdometerMiles} keyboardType="decimal-pad" placeholder="e.g. 43210.5" />:null}
      {(primaryAction || secondaryActions.length > 0) && (
        <Section title="Trip actions">
          <Text style={styles.instructions}>Use trip controls while stopped.</Text>
          <View style={styles.primaryActionRow}>
            <View style={styles.primaryActionSlot}>
              <AppButton
                label="Navigate"
                leftIcon="navigation-variant-outline"
                variant="outlined"
                onPress={() => {
                  const target = ['PICKED_UP', 'DROPPED_OFF'].includes(ride.status) ? ride.dropoffAddress : ride.pickupAddress;
                  if (!target) { Alert.alert('Address unavailable', 'Contact dispatch for the destination.'); return; }
                  void Linking.openURL(`https://maps.google.com/?q=${encodeURIComponent(target)}`).catch(() => Alert.alert('Maps unavailable', 'Open your maps app or contact dispatch for directions.'));
                }}
                fullWidth
              />
            </View>
            {primaryAction ? (
              <View style={styles.primaryActionSlot}>
                <AppButton
                  label={primaryLabel}
                  onPress={() => handleAction(primaryAction.action, primaryLabel)}
                  loading={actionPending}
                  disabled={blockedActions || (primaryAction.action === 'complete' && !deliveryReady)}
                  fullWidth
                  size="lg"
                />
              </View>
            ) : null}
          </View>
          {secondaryActions.length > 0 ? (
            <View style={styles.secondaryActionGroup}>
              {secondaryActions.map((item) => (
                <AppButton
                  key={item.action}
                  label={item.label}
                  onPress={() => handleAction(item.action, item.label)}
                  disabled={actionPending || blockedActions}
                  variant="outlined"
                  fullWidth
                />
              ))}
            </View>
          ) : null}
        </Section>
      )}
      {['DROPPED_OFF', 'COMPLETED'].includes(ride.status) ? <TripDeliveryEvidence rideId={ride.id} status={ride.status} driver onReadinessChange={setDeliveryReady} destination={ride.dropoffAddress ?? undefined} />
        : <Disclosure title="Delivery requirements"><TripDeliveryEvidence rideId={ride.id} status={ride.status} driver onReadinessChange={setDeliveryReady} destination={ride.dropoffAddress ?? undefined} /></Disclosure>}
      {(ride.wheelchairRequired || ride.escortRequired || ride.companionCount > 0) ? <Section title="Passenger needs">
        {ride.wheelchairRequired ? <Row label="Needs" value="Wheelchair required" /> : null}
        {ride.escortRequired ? <Row label="Escort" value="Required" /> : null}
        {ride.companionCount > 0 ? (
          <Row label="Companions" value={String(ride.companionCount)} />
        ) : null}
      </Section> : null}

      <Disclosure title="Trip details">
      {/* Schedule */}
      <Section title="Schedule">
        <Row label="Pickup" value={formatShortDateTime(ride.scheduledPickupAt)} />
        {ride.scheduledDropoffAt ? (
          <Row label="Drop-off" value={formatShortDateTime(ride.scheduledDropoffAt)} />
        ) : null}
      </Section>

      {/* Addresses */}
      <Section title="Route">
        <TripRoute pickup={ride.pickupAddress} dropoff={ride.dropoffAddress} />
      </Section>

      <TripContactCard title="Rider" name={ride.riderName} phone={ride.riderPhone} callLabel="Call rider" />
      <TripContactCard title="Guardian" name={ride.guardianName} phone={ride.guardianPhone} callLabel="Call guardian" emptyLabel="No guardian listed for this trip" />

      </Disclosure>

      {/* Instructions */}
      {ride.specialInstructions ? (
        <Section title="Special instructions">
          <Text style={styles.instructions}>{ride.specialInstructions}</Text>
        </Section>
      ) : null}

      <Disclosure title="Trip notes">
        {ride.operationalNotes ? <Text style={styles.instructions}>{ride.operationalNotes}</Text> : null}
        {canUpdateRide ? <>
          <AppInput label="Trip note" value={note} onChangeText={setNote} multiline numberOfLines={3} maxLength={2000} showCount editable={!saveNote.isPending} />
          <AppButton label="Save note" onPress={() => { if (noteSubmission.begin()) saveNote.mutate(); }} loading={saveNote.isPending} disabled={!note.trim() || network.isConnected === false || network.isInternetReachable === false} />
          {network.isConnected === false || network.isInternetReachable === false ? <Text style={styles.instructions}>Connect to save a trip note.</Text> : null}
        </> : null}
      </Disclosure>

      {canUpdateRide && queuedAction ? (
        <View style={styles.queuedActionState}>
          <Text style={styles.queuedActionTitle}>Trip action queued</Text>
          <Text style={styles.queuedActionText}>
            {queuedAction.failed ? queuedAction.error : `${queuedAction.action.replace(/-/g, " ")} will sync when a connection is available.`}
          </Text>
          {queuedAction.failed ? <AppButton label="Retry sync" onPress={() => retry(queuedAction.id)} /> : null}
          <AppButton label="Discard unsent trip updates" variant="ghost" onPress={() => Alert.alert('Discard unsent updates?', 'These milestones will not reach dispatch. Contact dispatch to reconcile what happened before discarding.', [
            { text: 'Keep updates', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: () => { if (session?.identity.tenantId) cancelTripActions(Number(rideId), { tenantId: session.identity.tenantId, userId: session.identity.id }); void refetch(); } },
          ])} />
        </View>
      ) : null}

      {canUpdateRide && actionConflict ? (
        <View style={styles.conflictActionState}>
          <Text style={styles.conflictActionTitle}>Trip action needs review</Text>
          <Text style={styles.conflictActionText}>
            The trip is now {actionConflict.currentStatus.replace(/_/g, ' ').toLowerCase()}. Refresh the trip before choosing another action.
          </Text>
          <AppButton
            label="Dismiss"
            variant="outlined"
            onPress={() => dismissConflict(actionConflict.id)}
          />
        </View>
      ) : null}


      <SupportContact />
    </FormScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const sectionStyles = useThemedStyles(createSectionStyles);
  return (
    <View style={sectionStyles.container}>
      <Text accessibilityRole="header" style={sectionStyles.title}>{title}</Text>
      <View style={sectionStyles.body}>{children}</View>
    </View>
  );
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxxl, gap: Spacing.lg },
  heroCard: screenPresentation(colors).summary,
  earningsCard: screenPresentation(colors).summary,
  earningsTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: Typography.sizeMd,
    color: colors.textPrimary,
  },
  earningsAmount: {
    fontFamily: 'Manrope_700Bold',
    fontSize: Typography.sizeXl,
    color: colors.textPrimary,
  },
  heroTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: Typography.sizeMd,
    color: colors.textPrimary,
  },
  rideNumberHero: {
    fontFamily: 'Manrope_700Bold',
    fontSize: Typography.sizeXxl,
    color: colors.textPrimary,
  },
  heroMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroSchedule: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: Typography.sizeSm,
    color: colors.textPrimary,
  },
  instructions: {
    fontFamily: 'Inter_400Regular',
    fontSize: Typography.sizeMd,
    color: colors.textPrimary,
  },
  queuedActionState: {
    borderLeftWidth: 0,
    borderLeftColor: colors.warning,
    backgroundColor: colors.warningSoft,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  queuedActionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: Typography.sizeMd,
    color: colors.warning,
  },
  queuedActionText: {
    fontFamily: 'Inter_400Regular',
    fontSize: Typography.sizeSm,
    color: colors.warning,
  },
  conflictActionState: {
    borderLeftWidth: 0,
    borderLeftColor: colors.error,
    backgroundColor: colors.errorSoft,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  conflictActionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: Typography.sizeMd,
    color: colors.error,
  },
  conflictActionText: {
    fontFamily: 'Inter_400Regular',
    fontSize: Typography.sizeSm,
    color: colors.error,
  },
  primaryActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  primaryActionSlot: {
    flex: 1,
    minWidth: 140,
  },
  secondaryActionGroup: {
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
});

const createSectionStyles = (colors: BrandColors) => StyleSheet.create({
  container: {
    borderWidth: 0,
    borderColor: colors.border,
    gap: 0,
    backgroundColor: colors.surface, borderRadius: 16, overflow: 'hidden',
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: Typography.sizeLg,
    color: colors.textPrimary,
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    backgroundColor: colors.surfaceMuted,
  },
  body: { padding: Spacing.md, gap: Spacing.sm },
});
