import { locationAge, validCoordinates, LOCATION_STALE_MS } from '@utils/locationQuality';
import { travelledPathSegments, travelledPathRegion, type TravelledPoint } from '@utils/travelledPath';
import React, { useEffect, useMemo, useState } from 'react';
import { usePullToRefresh } from '@hooks/usePullToRefresh';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { AppButton } from '@components/ui';
import { Spacing, Typography } from '@theme/tokens';

interface TripTrackingCardProps {
  title?: string;
  history?: TravelledPoint[];
  historyError?: boolean;
  snapshot: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number | null;
    speedMps?: number | null;
    capturedAt: string;
  } | null;
  pickupAddress?: string | null;
  dropoffAddress?: string | null;
  rideStatus?: string;
  onRefresh?: () => void | Promise<unknown>;
  refreshing?: boolean;
  error?: boolean;
  autoShowMap?: boolean;
  mapOnly?: boolean;
}


function formatSpeed(speedMps?: number | null) {
  if (typeof speedMps !== 'number' || !Number.isFinite(speedMps) || speedMps < 0) return '-';
  return `${(speedMps * 3.6).toFixed(1)} km/h`;
}

const EMPTY_HISTORY: TravelledPoint[] = [];

export function TripTrackingCard({
  title = 'Route Tracking',
  history = EMPTY_HISTORY,
  historyError = false,
  snapshot,
  pickupAddress,
  dropoffAddress,
  rideStatus,
  onRefresh,
  refreshing = false,
  error = false,
  autoShowMap = false,
  mapOnly = false,
}: TripTrackingCardProps) {
  const styles = useThemedStyles(createStyles);
  const [showMap, setShowMap] = useState(false);
  const [details, setDetails] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const age = snapshot ? locationAge(snapshot.capturedAt, now) : null;
  const ageMinutes = age == null ? null : Math.floor(age / 60000);
  const freshness = age == null ? 'Location update time is unavailable. Refresh tracking.'
    : age >= LOCATION_STALE_MS ? `Location may be stale (${ageMinutes} minutes ago).` : 'Latest reported location';
  const validLocation = snapshot != null && validCoordinates(snapshot.latitude, snapshot.longitude);
  const mapVisible = mapOnly || autoShowMap || showMap;
  const riderPickedUp = rideStatus === 'PICKED_UP';
  const segments = useMemo(() => travelledPathSegments(history), [history]);
  const latitude = validLocation ? snapshot?.latitude : undefined;
  const longitude = validLocation ? snapshot?.longitude : undefined;
  const mapRegion = useMemo(() => travelledPathRegion([
    ...segments.flat(),
    ...(latitude != null && longitude != null ? [{ latitude, longitude }] : []),
  ]), [segments, latitude, longitude]);
  const manualRefresh = usePullToRefresh(() => Promise.resolve(onRefresh?.()));

  const refreshControl = onRefresh ? (
    <AppButton
      label="Refresh"
      accessibilityLabel="Refresh Tracking"
      onPress={() => { void manualRefresh.onRefresh().catch(() => undefined); }}
      loading={manualRefresh.refreshing}
      disabled={refreshing}
      variant="outlined"
      size="sm"
    />
  ) : null;

  const map = (
    <View style={[styles.mapContainer, mapOnly && styles.fullMap]}>
          <MapView
            accessibilityLabel="Map showing the latest shared ride location"
            testID="ride-location-map"
            style={[styles.map, mapOnly && styles.fullMap]}
            region={mapRegion}
            mapType="standard"
            showsUserLocation={false}
            showsCompass
            zoomEnabled
            scrollEnabled
          >
            {segments.map((segment, index) => <Polyline
              key={`travelled-${index}`}
              coordinates={segment.map(point => ({ latitude: point.latitude, longitude: point.longitude }))}
              strokeColor={styles.path.color}
              strokeWidth={4}
            />)}
            {validLocation && snapshot ? <Marker
              coordinate={{ latitude: snapshot.latitude, longitude: snapshot.longitude }}
              title={age == null || age >= LOCATION_STALE_MS ? 'Last known driver location' : riderPickedUp ? 'Rider and assigned driver' : 'Assigned driver'}
              description={riderPickedUp
                ? 'The rider is traveling with the driver.'
                : 'Latest location reported by the assigned driver.'}
            /> : null}
          </MapView>
          {onRefresh ? <View style={styles.mapRefresh}>{refreshControl}</View> : null}
          </View>
  );
  if (mapOnly) return <View style={styles.fullMap}>
    {map}
    <View style={styles.mapNotice} pointerEvents="none">
      <Text accessibilityRole={error ? 'alert' : 'text'} style={styles.emptyText}>{error
        ? 'Location updates could not be loaded. Check your connection and refresh tracking.'
        : !snapshot ? 'Waiting for the driver’s first location update.'
        : !validLocation ? 'The latest location cannot be shown on the map.'
        : age == null || age >= LOCATION_STALE_MS ? freshness
        : riderPickedUp ? 'The rider is on board. The pin shows the assigned driver’s latest reported location.' : 'Latest reported driver location'}</Text>
      {historyError ? <Text style={styles.emptyText}>The recorded path could not be loaded. Press Refresh to try again.</Text> : null}
    </View>
  </View>;

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {!mapVisible ? refreshControl : null}
      </View>
      <View style={styles.body}>
        {mapVisible ? map : null}
        {mapVisible ? <Text style={styles.emptyText}>
          {historyError ? 'The recorded path could not be loaded. Press Refresh to try again.'
            : segments.length ? 'Recorded route. Gaps indicate missing location updates.'
            : 'The travelled path will appear once enough reliable GPS reports are recorded.'}
        </Text> : null}
        {error ? <Text accessibilityRole="alert" style={styles.emptyText}>Location updates could not be loaded. Check your connection and refresh tracking.</Text> : null}
        {snapshot ? (
          <>
            {validLocation && !mapVisible ? <AppButton label="Show map" variant="outlined" onPress={() => setShowMap(true)} /> : null}
            {mapVisible && validLocation ? (
              <Text style={styles.emptyText}>
                {riderPickedUp
                  ? 'The rider is on board. The pin shows the assigned driver’s latest reported location.'
                  : 'The pin shows the assigned driver’s latest reported location.'}
              </Text>
            ) : null}
            {mapVisible && !validLocation ? <Text style={styles.emptyText}>The latest location cannot be shown on the map.</Text> : null}
            <Text style={styles.emptyText}>{freshness}</Text>
            {pickupAddress ? <Row label="Pickup" value={pickupAddress} /> : null}
            {dropoffAddress ? <Row label="Drop-off" value={dropoffAddress} /> : null}
            <Row label="Updated" value={age == null ? 'Unavailable' : new Date(snapshot.capturedAt).toLocaleString()} />
            <AppButton label={details ? "Hide location details" : "Location details"} variant="ghost" onPress={() => setDetails(!details)} />
            {details ? <>
            <Row label="Accuracy" value={typeof snapshot.accuracyMeters === 'number' && Number.isFinite(snapshot.accuracyMeters) && snapshot.accuracyMeters >= 0 ? `${snapshot.accuracyMeters.toFixed(1)} m` : '-'} />
            <Row label="Speed" value={formatSpeed(snapshot.speedMps)} />
            <Row
              label="Location"
              value={validLocation ? `${snapshot.latitude.toFixed(6)}, ${snapshot.longitude.toFixed(6)}` : 'Unavailable'}
            />
            </> : null}
          </>
        ) : (
          <>
            <Text style={styles.emptyText}>
              Waiting for the driver’s first location update. The map pin will appear when location sharing is active and the driver’s app has a connection.
            </Text>
          </>
        )}
      </View>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
  section: { borderWidth: 0, borderColor: colors.border, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    backgroundColor: colors.surfaceMuted,
  },
  path: { color: colors.primary },
  fullMap: { flex: 1, width: '100%', height: '100%', borderRadius: 0 },
  mapNotice: { position: 'absolute', left: Spacing.sm, bottom: Spacing.sm, right: Spacing.sm, borderRadius: 8, padding: Spacing.sm, backgroundColor: colors.surface },
  mapContainer: { position: 'relative' },
  mapRefresh: { position: 'absolute', top: Spacing.sm, right: Spacing.sm },
  sectionTitle: {
    flex: 1,
    fontFamily: 'Inter_700Bold',
    fontSize: Typography.sizeXs,
    color: colors.textSecondary,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  body: { padding: Spacing.md, gap: Spacing.sm },
  map: {
    width: '100%',
    height: 280,
    borderRadius: 14,
    backgroundColor: colors.canvas,
  },
  row: { flexDirection: 'row', gap: Spacing.sm },
  label: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: Typography.sizeSm,
    color: colors.textSecondary,
    width: 72,
  },
  value: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: Typography.sizeSm,
    color: colors.textPrimary,
  },
  emptyText: {
    fontFamily: 'Inter_400Regular',
    fontSize: Typography.sizeSm,
    color: colors.textSecondary,
  },
});
