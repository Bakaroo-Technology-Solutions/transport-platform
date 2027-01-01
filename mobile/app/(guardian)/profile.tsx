import { usePortalQuery as useQuery } from '@hooks/usePortalQuery';
import { DetailRow as Row } from '@components/DetailRow';
import { tripStatusLabel } from '@utils/tripPresentation';
import { requestErrorMessage } from '@utils/requestError';
import { screenPresentation } from '@theme/screenPresentation';
import { RefreshNotice } from '@components/RefreshNotice';
import { ScreenRefreshControl } from '@components/ScreenRefreshControl';
import { AccountActions } from '@components/AccountActions';
import { AppearancePreferenceCard } from '@components/AppearancePreferenceCard';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import React from 'react';
import { StyleSheet, ScrollView, Text, useWindowDimensions } from 'react-native';

import { riderPortalApi } from '@api/riderPortalApi';
import { useAuth } from '@auth/AuthContext';
import { LoadingState } from '@components/LoadingState';
import { EmptyState } from '@components/EmptyState';
import { AppCard } from '@components/ui';
import { Spacing, Typography } from '@theme/tokens';

export default function GuardianProfilePage() {
  const { hasPermission } = useAuth();
  const canViewProfile = hasPermission('GUARDIAN_PORTAL_TRIP_VIEW');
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
		queryKey: ['guardian-profile'],
		queryFn: ({ signal }) => riderPortalApi.getProfile(signal),
		enabled: canViewProfile,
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
			<AppCard style={styles.heroCard} noBorder>
				<Text accessibilityRole="header" style={styles.heroName}>{profile ? [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'Your account' : 'Your account'}</Text>
			</AppCard>

			{isError && profile ? <RefreshNotice onRetry={() => void refetch()} /> : null}
      {isError && !profile ? (
				<AppCard>
					<EmptyState
						title="Unable to load profile"
						description={requestErrorMessage(error)}
					/>
				</AppCard>
			) : !profile ? (
				<AppCard>
					<EmptyState
						title="Profile unavailable"
						description="Pull down to refresh or contact your transport provider."
					/>
				</AppCard>
			) : (
				<>

					<AppCard style={styles.section}>
						<Text accessibilityRole="header" style={styles.sectionTitle}>Contact</Text>
						<Row label="Phone" value={profile.phone} />
						<Row label="Email" value={profile.email ?? '—'} />
						<Row label="Status" value={tripStatusLabel(profile.status)} />
					</AppCard>

					<AppCard style={styles.section}>
						<Text accessibilityRole="header" style={styles.sectionTitle}>Addresses</Text>
						<Row label="Pickup" value={profile.defaultPickupAddress ?? '—'} />
						<Row label="Drop-off" value={profile.defaultDropoffAddress ?? '—'} />
					</AppCard>

					<AppCard style={styles.section}>
						<Text accessibilityRole="header" style={styles.sectionTitle}>Emergency contact</Text>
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

const createStyles = (colors: BrandColors) => StyleSheet.create({
	container: { flex: 1, backgroundColor: colors.background },
	content: { padding: Spacing.lg, paddingBottom: Spacing.xxxl, gap: Spacing.lg },
	heroCard: screenPresentation(colors).summary,

	heroName: { fontFamily: 'Manrope_700Bold', fontSize: Typography.sizeXl, color: colors.textPrimary },

	section: { gap: Spacing.sm },
	sectionTitle: screenPresentation(colors).sectionTitle,
});
