import { usePortalQuery as useQuery } from '@hooks/usePortalQuery';
import { ScreenTabs } from '@components/ScreenTabs';
import { formatDate } from '@utils/formatDate';
import { DetailRow as Row } from '@components/DetailRow';
import { tripStatusLabel } from '@utils/tripPresentation';
import { requestErrorMessage } from '@utils/requestError';
import { screenPresentation } from '@theme/screenPresentation';
import { RefreshNotice } from '@components/RefreshNotice';
import { ScreenRefreshControl } from '@components/ScreenRefreshControl';
import { DriverVehicles } from '@components/DriverVehicles';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { AccountActions } from '@components/AccountActions';
import { AppearancePreferenceCard } from '@components/AppearancePreferenceCard';
import React from 'react';
import {
  StyleSheet,
  ScrollView,
  View,
  Text,
  useWindowDimensions,
} from 'react-native';

import { useRouter } from 'expo-router';
import { driverPortalApi } from '@api/driverPortalApi';
import { useAuth } from '@auth/AuthContext';
import { LoadingState } from '@components/LoadingState';
import { EmptyState } from '@components/EmptyState';
import { AppButton, AppCard } from '@components/ui';
import { Spacing, Typography } from '@theme/tokens';

type ProfileTab = 'driver' | 'vehicle';

export default function DriverProfilePage() {
  const { hasPermission } = useAuth();
  const canViewProfile = hasPermission('DRIVER_PORTAL_ASSIGNMENT_VIEW');
  const canViewVehicle = hasPermission('DRIVER_PORTAL_VEHICLE_VIEW');
  const canViewCompliance = hasPermission('DRIVER_PORTAL_COMPLIANCE_VIEW');
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isCompact = width < 380;
  const [tab, setTab] = React.useState<ProfileTab>('driver');

  const {
    data: profile,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['driver-profile'],
    queryFn: ({ signal }) => driverPortalApi.getProfile(signal),
    enabled: canViewProfile,
  });
  React.useEffect(() => {
    if (!canViewVehicle && tab === 'vehicle') setTab('driver');
  }, [canViewVehicle, tab]);

  if (isLoading) return <LoadingState />;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        {
          paddingHorizontal: isCompact ? Spacing.md : Spacing.lg,
          gap: isCompact ? Spacing.md : Spacing.lg,
        },
      ]}
      refreshControl={<ScreenRefreshControl onRefresh={refetch} />}
    >
      <View style={styles.hero}>
        <Text accessibilityRole="header" style={styles.heroName}>
          {profile ? [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'Your account' : 'Your account'}
        </Text>
      </View>

      <ScreenTabs options={[{ value: 'driver', label: 'Details' }, ...(canViewVehicle ? [{ value: 'vehicle' as const, label: 'Vehicles' }] : [])]} value={tab} onChange={setTab} />

      {isError && profile ? <RefreshNotice onRetry={() => void refetch()} /> : null}
      {isError && !profile ? (
        <AppCard>
          <EmptyState
            actionLabel="Try again" onAction={() => void refetch()}
            title="Unable to load profile"
            description={
              requestErrorMessage(error)
            }
          />
        </AppCard>
      ) : !profile ? (
        <AppCard>
          <EmptyState
            title="Profile unavailable"
            description="Pull down to refresh or contact your transport provider."
          />
        </AppCard>
      ) : tab === 'driver' ? (
        <>

          <AppCard style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Contact</Text>
            <Row label="Email" value={profile.email ?? '—'} />
            <Row label="Phone" value={profile.phone} />
            <Row label="Status" value={tripStatusLabel(profile.status)} />
          </AppCard>

          <AppCard style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Qualifications</Text>
            <Row label="License expires" value={profile.licenseExpiryDate ? formatDate(profile.licenseExpiryDate) : 'Not provided'} />
            <Row
              label="Background check expires"
              value={profile.backgroundCheckExpiryDate ? formatDate(profile.backgroundCheckExpiryDate) : 'Not provided'}
            />
            <Row label="Drug test expires" value={profile.drugTestExpiryDate ? formatDate(profile.drugTestExpiryDate) : 'Not provided'} />
            <Row
              label="Training completed"
              value={profile.trainingCompletionDate ? formatDate(profile.trainingCompletionDate) : 'Not provided'}
            />
            {canViewCompliance ? <AppButton
              label="Upload driver license"
              variant="outlined"
              leftIcon="card-account-details-outline"
              onPress={() => router.push('/(driver)/compliance')}
            /> : null}
          </AppCard>

          <AppCard style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Emergency contact</Text>
            <Row label="Name" value={profile.emergencyContactName ?? '—'} />
            <Row label="Phone" value={profile.emergencyContactPhone ?? '—'} />
          </AppCard>

          <AppCard style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Availability</Text>
            <Text style={styles.note}>{profile.availabilitySummary || 'Not set'}</Text>
          </AppCard>
        </>
      ) : (
        <>
          <DriverVehicles showHeading={false} />
        </>
      )}
    {tab === 'driver' && <><AppearancePreferenceCard /><AccountActions /></>}
    </ScrollView>
  );
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxxl, gap: Spacing.lg },
  hero: screenPresentation(colors).summary,

  heroName: {
    fontFamily: 'Manrope_700Bold',
    fontSize: Typography.sizeXl,
    color: colors.textPrimary,
  },

  section: { gap: Spacing.sm },
  sectionTitle: screenPresentation(colors).sectionTitle,
  note: {
    fontFamily: 'Inter_400Regular',
    fontSize: Typography.sizeMd,
    color: colors.textPrimary,
  },
});
