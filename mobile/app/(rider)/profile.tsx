import { RefreshNotice } from '@components/RefreshNotice';
import { ScreenRefreshControl } from '@components/ScreenRefreshControl';
import { AccountActions } from '@components/AccountActions';
import { AppearancePreferenceCard } from '@components/AppearancePreferenceCard';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import React from 'react';
import { StyleSheet, ScrollView, View, Text, useWindowDimensions } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { riderPortalApi } from '@api/riderPortalApi';
import { LoadingState } from '@components/LoadingState';
import { EmptyState } from '@components/EmptyState';
import { AppCard } from '@components/ui';
import { Spacing, Typography } from '@theme/tokens';

export default function RiderProfilePage() {
  const styles = useThemedStyles(createStyles);
  const { width } = useWindowDimensions();
  const isCompact = width < 380;
  const {
    data: profile,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['rider-profile'],
    queryFn: () => riderPortalApi.getProfile(),
  });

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
        <Text style={styles.heroName}>{profile ? `${profile.firstName} ${profile.lastName}` : 'Your account'}</Text>
      </View>

      {isError && profile ? <RefreshNotice onRetry={() => void refetch()} /> : null}
      {isError && !profile ? (
        <AppCard>
          <EmptyState
            actionLabel="Try again" onAction={() => void refetch()}
            title="Unable to load profile"
            description={error instanceof Error ? error.message : 'Pull to refresh and try again.'}
          />
        </AppCard>
      ) : !profile ? (
        <AppCard>
          <EmptyState
            title="Profile unavailable"
            description="No rider profile data was returned yet. Pull down to refresh."
          />
        </AppCard>
      ) : (
        <>

          <AppCard style={styles.section}>
            <Text style={styles.sectionTitle}>Contact</Text>
            <Row label="Email" value={profile.email ?? '—'} />
            <Row label="Phone" value={profile.phone} />
            <Row label="Status" value={profile.status} />
          </AppCard>

          <AppCard style={styles.section}>
            <Text style={styles.sectionTitle}>Addresses</Text>
            <Row label="Default Pickup" value={profile.defaultPickupAddress ?? '—'} />
            <Row label="Default Drop-off" value={profile.defaultDropoffAddress ?? '—'} />
          </AppCard>

          <AppCard style={styles.section}>
            <Text style={styles.sectionTitle}>Emergency Contact</Text>
            <Row label="Name" value={profile.emergencyContactName ?? '—'} />
            <Row label="Phone" value={profile.emergencyContactPhone ?? '—'} />
          </AppCard>
        </>
      )}
    <AppearancePreferenceCard />
    <AccountActions />
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const rowStyles = useThemedStyles(createRowStyles);
  return (
    <View style={rowStyles.row}>
      <Text style={rowStyles.label}>{label}</Text>
      <Text style={rowStyles.value}>{value}</Text>
    </View>
  );
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: Spacing.lg, gap: Spacing.lg },
  hero: {
    backgroundColor: colors.surface,
    borderWidth: 0, borderColor: colors.border,
    borderRadius: 16,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },

  heroName: {
    fontFamily: 'Manrope_700Bold',
    fontSize: Typography.sizeXl,
    color: colors.textPrimary,
  },
  section: { gap: Spacing.sm },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: Typography.sizeSm, color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.6 },
});

const createRowStyles = (colors: BrandColors) => StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.sm, paddingVertical: Spacing.xs },
  label: { fontFamily: 'Inter_600SemiBold', fontSize: Typography.sizeSm, color: colors.textSecondary, width: 110 },
  value: { fontFamily: 'Inter_400Regular', fontSize: Typography.sizeSm, color: colors.textPrimary, flex: 1 },
});
