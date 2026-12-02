import { FormScrollView } from '@components/FormScrollView';
import { runtimeApi } from '@api/runtimeApi';
import { useBrandingColors } from '@theme/BrandingContext';
import { useThemedStyles } from '@theme/ThemeProvider';
import type { BrandColors } from '@theme/branding';
import { createIdempotencyKey } from '@utils/idempotencyKey';
import React from 'react';
import { Alert, StyleSheet, Text, View, Switch, TouchableOpacity, useWindowDimensions } from 'react-native';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { AppButton, AppCard, AppInput } from '@components/ui';
import { SectionHeader } from '@components/SectionHeader';
import { Spacing, Typography } from '@theme/tokens';
import { useAuth } from '@auth/AuthContext';
import { DateTimeField } from '@components/DateTimeField';
import { riderPortalApi } from '@api/riderPortalApi';

type ServiceType = import('@api/generated/contracts').RiderGuardianPortalRideCreateRequest['serviceType'];
type TripType = import('@api/generated/contracts').RiderGuardianPortalRideCreateRequest['tripType'];
type TripPurpose = NonNullable<import('@api/generated/contracts').RiderGuardianPortalRideCreateRequest['tripPurpose']>;
type FundingSource = NonNullable<import('@api/generated/contracts').RiderGuardianPortalRideCreateRequest['fundingSource']>;

interface FormState {
  pickupAddressLine1: string;
  pickupCity: string;
  pickupState: string;
  pickupZipCode: string;
  pickupCountry: string;
  dropoffAddressLine1: string;
  dropoffCity: string;
  dropoffState: string;
  dropoffZipCode: string;
  dropoffCountry: string;
  scheduledPickupAt: string;
  returnPickupAt: string;
  returnDropoffAt: string;
  specialInstructions: string;
  companionCount: string;
}

const SERVICE_OPTIONS: Array<{ label: string; value: ServiceType }> = [
  { label: 'General', value: 'GENERAL_TRANSPORT' },
  { label: 'School', value: 'SCHOOL_TRANSPORT' },
  { label: 'NEMT', value: 'NEMT' },
  { label: 'Dialysis', value: 'DIALYSIS' },
  { label: 'Employer commuter', value: 'EMPLOYER_COMMUTER' },
  { label: 'ADA paratransit', value: 'ADA_PARATRANSIT' },
  { label: 'Shuttle', value: 'SHUTTLE' },
  { label: 'Other', value: 'OTHER' },
];

export default function RiderSchedulePage() {
  const styles = useThemedStyles(createStyles);
  const colors = useBrandingColors();
  const requestKey = React.useRef(createIdempotencyKey("booking"));
  const router = useRouter();
  const { session } = useAuth();
  const guardian = session?.identity.roles.includes('ROLE_GUARDIAN');
  const scope = guardian ? 'guardian' : 'rider';
  const { data: capabilities, isLoading: capabilitiesLoading, isError: capabilitiesError, refetch: retryCapabilities } = useQuery({ queryKey: ["booking-capabilities"], queryFn: runtimeApi.capabilities });
  const profile = capabilities?.serviceProfile;
  const bookingPolicy = profile?.bookingPolicy;
  const bookingAllowed = guardian
    ? bookingPolicy?.guardianBooking === true
    : bookingPolicy?.riderSelfServiceBooking === true;
  const serviceOptions = profile?.serviceTypes?.length
    ? SERVICE_OPTIONS.filter((option) => profile.serviceTypes?.includes(option.value))
    : SERVICE_OPTIONS;
  const [riderId, setRiderId] = React.useState<number | undefined>();
  const [wheelchairRequired, setWheelchairRequired] = React.useState(false);
  const [escortRequired, setEscortRequired] = React.useState(false);
  const { data: riders, isError: ridersError, refetch: retryRiders } = useQuery({ queryKey: ['booking-riders'], queryFn: riderPortalApi.getLinkedRiders, enabled: !!guardian });
  const { width } = useWindowDimensions();
  const isCompact = width < 380;
  const qc = useQueryClient();
  const [tripType, setTripType] = React.useState<TripType>('ONE_WAY');
  const [serviceType, setServiceType] = React.useState<ServiceType>('GENERAL_TRANSPORT');
  const [tripPurpose, setTripPurpose] = React.useState<TripPurpose | undefined>();
  const [fundingSource, setFundingSource] = React.useState<FundingSource | undefined>();
  const [form, setForm] = React.useState<FormState>({
    pickupAddressLine1: '',
    pickupCity: '',
    pickupState: '',
    pickupZipCode: '',
    pickupCountry: 'US',
    dropoffAddressLine1: '',
    dropoffCity: '',
    dropoffState: '',
    dropoffZipCode: '',
    dropoffCountry: 'US',
    scheduledPickupAt: '',
    returnPickupAt: '',
    returnDropoffAt: '',
    specialInstructions: '',
    companionCount: '0',
  });

  React.useEffect(() => {
    if (!profile) return;
    if (serviceOptions.length && !serviceOptions.some((option) => option.value === serviceType)) {
      setServiceType(serviceOptions[0].value);
    }
    if (profile.tripPurposes?.length
      && (!tripPurpose || !profile.tripPurposes.includes(tripPurpose))) {
      setTripPurpose(profile.tripPurposes[0]);
    }
    if (profile.fundingSources?.length
      && (!fundingSource || !profile.fundingSources.includes(fundingSource))) {
      setFundingSource(profile.fundingSources[0]);
    }
  }, [profile, serviceOptions, serviceType, tripPurpose, fundingSource]);

  const { data: locations } = useQuery({ queryKey: ['booking-locations', riderId], queryFn: () => riderPortalApi.savedLocations(riderId), enabled: !guardian || !!riderId });
  function useLocation(side: 'pickup' | 'dropoff', location: NonNullable<typeof locations>[number]) {
    requestKey.current = createIdempotencyKey('booking');
    setForm(previous => ({ ...previous,
      [`${side}AddressLine1`]: location.addressLine1, [`${side}City`]: location.city,
      [`${side}State`]: location.state, [`${side}ZipCode`]: location.zipCode, [`${side}Country`]: location.country,
    }));
  }
  const { mutate: createRide, isPending } = useMutation({
    mutationFn: () => {
      const payload = {
        ...buildPayload(form, serviceType, tripType, tripPurpose, fundingSource),
        riderId,
        wheelchairRequired,
        escortRequired,
      };
      return riderPortalApi.createRide(payload, requestKey.current);
    },
    onSuccess: (ride) => {
      qc.invalidateQueries();
      qc.invalidateQueries({ queryKey: ['rider-next-rides'] });
      qc.invalidateQueries({ queryKey: ['rider-dashboard'] });
      Alert.alert('Ride Requested', `Ride ${ride.rideNumber} was created.`, [
        { text: 'OK', onPress: () => router.push(`/(${scope})/rides/${ride.id}` as never) },
      ]);
    },
    onError: (error: Error) => {
      Alert.alert('Unable to Request Ride', error.message);
    },
  });

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    requestKey.current = createIdempotencyKey("booking");
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  React.useEffect(() => { requestKey.current = createIdempotencyKey("booking"); }, [riderId, wheelchairRequired, escortRequired, tripType, serviceType, tripPurpose, fundingSource]);

  function submit() {
    const validationError = validateForm(form);
    if (validationError) {
      Alert.alert('Missing Information', validationError);
      return;
    }
    if (profile?.tripPurposes?.length && !tripPurpose) {
      Alert.alert('Missing Information', 'Choose a trip purpose.');
      return;
    }
    if (profile?.fundingSources?.length && !fundingSource) {
      Alert.alert('Missing Information', 'Choose a funding source.');
      return;
    }
    if (guardian && !riderId) { Alert.alert('Choose a rider', 'Select the rider for this booking.'); return; }
    if (tripType === 'ROUND_TRIP' && (!form.returnPickupAt || !form.returnDropoffAt || form.returnPickupAt <= form.scheduledPickupAt || form.returnDropoffAt < form.returnPickupAt)) {
      Alert.alert('Return times required', 'Choose a return pickup after the outbound pickup and a return drop-off after that.'); return;
    }
    Alert.alert('Review request', `${form.pickupAddressLine1} → ${form.dropoffAddressLine1}\nPickup: ${form.scheduledPickupAt.replace('T', ' ')}${tripType === 'ROUND_TRIP' ? `\nReturn: ${form.returnPickupAt.replace('T', ' ')}` : ''}`, [
      { text: 'Edit', style: 'cancel' }, { text: 'Request ride', onPress: () => createRide() },
    ]);
  }

  if (capabilitiesLoading) {
    return (
      <FormScrollView style={styles.container} contentContainerStyle={styles.content}>
        <AppCard><Text style={styles.note}>Loading tenant booking settings…</Text></AppCard>
      </FormScrollView>
    );
  }
  if (capabilitiesError || !capabilities) {
    return (
      <FormScrollView style={styles.container} contentContainerStyle={styles.content}>
        <AppCard>
          <Text style={styles.note}>Booking settings could not be loaded.</Text>
          <AppButton label="Retry" onPress={() => void retryCapabilities()} />
        </AppCard>
      </FormScrollView>
    );
  }
  if (!bookingAllowed) {
    return (
      <FormScrollView style={styles.container} contentContainerStyle={styles.content}>
        <AppCard>
          <SectionHeader title="Booking unavailable" />
          <Text style={styles.note}>
            {guardian
              ? 'Guardian booking is disabled for this transportation provider.'
              : 'Rider self-service booking is disabled for this transportation provider.'}
          </Text>
        </AppCard>
      </FormScrollView>
    );
  }

  return (
    <FormScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        {
          paddingHorizontal: isCompact ? Spacing.md : Spacing.lg,
          gap: isCompact ? Spacing.sm : Spacing.md,
        },
      ]}
    >
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>Schedule a Ride</Text>
        <Text style={styles.heroSubtitle}>Create your next transportation request.</Text>
      </View>

      {guardian ? <AppCard><SectionHeader title="Rider" />
        {ridersError ? <AppButton label="Retry loading riders" onPress={() => void retryRiders()} /> : null}
        {riders?.length === 0 ? <Text style={styles.note}>No riders are linked to your account. Contact your transport provider before requesting a ride.</Text> : null}
        {(riders ?? []).map(rider => <OptionPill key={rider.id} label={rider.riderDisplayName} active={riderId === rider.id} onPress={() => { setRiderId(rider.id); setWheelchairRequired(!!rider.wheelchairRequired); setEscortRequired(!!rider.escortRequired); }} />)}
      </AppCard> : null}
      <AppCard>
        <SectionHeader title="Trip Type" />
        {tripType === 'ROUND_TRIP' ? <Text style={styles.note}>Round trips share one assignment and trip status. Book two one-way rides when the return needs its own driver or tracking.</Text> : null}
        <View style={styles.optionRow}>
          <OptionPill label="One Way" active={tripType === 'ONE_WAY'} onPress={() => setTripType('ONE_WAY')} />
          <OptionPill label="Round Trip" active={tripType === 'ROUND_TRIP'} onPress={() => setTripType('ROUND_TRIP')} />
        </View>
      </AppCard>

      {profile?.tripPurposes?.length || profile?.fundingSources?.length ? (
        <AppCard>
          <SectionHeader title="Trip purpose and funding" />
          {profile.tripPurposes?.length ? (
            <View style={styles.optionRowWrap}>
              {profile.tripPurposes.map((purpose) => (
                <OptionPill
                  key={purpose}
                  label={purpose.replace(/_/g, ' ')}
                  active={tripPurpose === purpose}
                  onPress={() => setTripPurpose(purpose)}
                />
              ))}
            </View>
          ) : null}
          {profile.fundingSources?.length ? (
            <View style={styles.optionRowWrap}>
              {profile.fundingSources.map((source) => (
                <OptionPill
                  key={source}
                  label={source.replace(/_/g, ' ')}
                  active={fundingSource === source}
                  onPress={() => setFundingSource(source)}
                />
              ))}
            </View>
          ) : null}
        </AppCard>
      ) : null}

      <AppCard>
        <SectionHeader title="Service" />
        <View style={styles.optionRowWrap}>
          {serviceOptions.map((option) => (
            <OptionPill
              key={option.value}
              label={option.label}
              active={serviceType === option.value}
              onPress={() => setServiceType(option.value)}
            />
          ))}
        </View>
      </AppCard>

      <AppCard>
        <SectionHeader title="From" />
        {(locations ?? []).filter(location => !form.pickupAddressLine1 || location.addressLine1.toLowerCase().includes(form.pickupAddressLine1.toLowerCase())).slice(0, 3).map(location =>
          <AppButton key={JSON.stringify(location)} variant="ghost" label={`Use ${location.addressLine1}, ${location.city}`} onPress={() => useLocation('pickup', location)} />)}
        <View style={styles.fields}>
          <AppInput label="Address" value={form.pickupAddressLine1} onChangeText={(v) => update('pickupAddressLine1', v)} placeholder="123 Main St" autoCapitalize="words" />
          <AppInput label="City" value={form.pickupCity} onChangeText={(v) => update('pickupCity', v)} placeholder="Springfield" autoCapitalize="words" />
          <View style={[styles.splitRow, isCompact && styles.splitRowCompact]}>
            <AppInput style={styles.splitInput} label="State" value={form.pickupState} onChangeText={(v) => update('pickupState', v)} placeholder="CA" autoCapitalize="characters" />
            <AppInput style={styles.splitInput} label="Zip" value={form.pickupZipCode} onChangeText={(v) => update('pickupZipCode', v)} placeholder="90210" keyboardType="numeric" />
          </View>
          <AppInput label="Country" value={form.pickupCountry} onChangeText={(v) => update('pickupCountry', v)} placeholder="USA" autoCapitalize="words" />
        </View>
      </AppCard>

      <AppCard>
        <SectionHeader title="To" />
        {(locations ?? []).filter(location => !form.dropoffAddressLine1 || location.addressLine1.toLowerCase().includes(form.dropoffAddressLine1.toLowerCase())).slice(0, 3).map(location =>
          <AppButton key={JSON.stringify(location)} variant="ghost" label={`Use ${location.addressLine1}, ${location.city}`} onPress={() => useLocation('dropoff', location)} />)}
        <View style={styles.fields}>
          <AppInput label="Address" value={form.dropoffAddressLine1} onChangeText={(v) => update('dropoffAddressLine1', v)} placeholder="456 Oak Ave" autoCapitalize="words" />
          <AppInput label="City" value={form.dropoffCity} onChangeText={(v) => update('dropoffCity', v)} placeholder="Springfield" autoCapitalize="words" />
          <View style={[styles.splitRow, isCompact && styles.splitRowCompact]}>
            <AppInput style={styles.splitInput} label="State" value={form.dropoffState} onChangeText={(v) => update('dropoffState', v)} placeholder="CA" autoCapitalize="characters" />
            <AppInput style={styles.splitInput} label="Zip" value={form.dropoffZipCode} onChangeText={(v) => update('dropoffZipCode', v)} placeholder="90210" keyboardType="numeric" />
          </View>
          <AppInput label="Country" value={form.dropoffCountry} onChangeText={(v) => update('dropoffCountry', v)} placeholder="USA" autoCapitalize="words" />
        </View>
      </AppCard>

      <AppCard>
        <SectionHeader title="Trip time and assistance" subtitle={`Company timezone: ${capabilities.operationalSettings.timezone}`} />
        <View style={styles.fields}>
          <DateTimeField timezone={capabilities.operationalSettings.timezone} label="Pickup" value={form.scheduledPickupAt} onChange={v => update('scheduledPickupAt', v)} />
          {tripType === 'ROUND_TRIP' ? <><DateTimeField timezone={capabilities.operationalSettings.timezone} label="Return pickup" value={form.returnPickupAt} onChange={v => update('returnPickupAt', v)} /><DateTimeField timezone={capabilities.operationalSettings.timezone} label="Return drop-off" value={form.returnDropoffAt} onChange={v => update('returnDropoffAt', v)} /></> : null}
          <View style={styles.assistanceRow}><Text style={styles.assistanceLabel}>Wheelchair required</Text><Switch trackColor={{ false: colors.borderStrong, true: colors.primary }} thumbColor={colors.white} accessibilityLabel="Wheelchair required" value={wheelchairRequired} onValueChange={setWheelchairRequired} /></View>
          <View style={styles.assistanceRow}><Text style={styles.assistanceLabel}>Escort required</Text><Switch trackColor={{ false: colors.borderStrong, true: colors.primary }} thumbColor={colors.white} accessibilityLabel="Escort required" value={escortRequired} onValueChange={setEscortRequired} /></View>
          <AppInput
            label="Companions"
            value={form.companionCount}
            onChangeText={(v) => update('companionCount', v)}
            placeholder="0"
            keyboardType="numeric"
          />
          <AppInput
            label="Special Instructions"
            value={form.specialInstructions}
            onChangeText={(v) => update('specialInstructions', v)}
            placeholder="Optional notes for dispatch"
            autoCapitalize="sentences"
            multiline
            numberOfLines={4}
          />
        </View>
      </AppCard>

      <AppButton label="Review ride request" fullWidth onPress={submit} loading={isPending} />
      <Text style={styles.note}>Your request is sent to dispatch for confirmation. Times follow your transport company’s local schedule.</Text>
    </FormScrollView>
  );
}

function OptionPill({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const styles = useThemedStyles(createStyles);
  return (
    <TouchableOpacity
      accessibilityRole="radio" accessibilityState={{ selected: active }} accessibilityLabel={label}
      style={[styles.pill, active && styles.pillActive, { minHeight: 48, justifyContent: "center" }]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <Text style={[styles.pillLabel, active && styles.pillLabelActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function validateForm(form: FormState): string | null {
  if (!form.pickupAddressLine1.trim()) return 'Pickup address is required.';
  if (!form.pickupCity.trim()) return 'Pickup city is required.';
  if (!form.pickupState.trim()) return 'Pickup state is required.';
  if (!form.pickupZipCode.trim()) return 'Pickup zip code is required.';
  if (!form.pickupCountry.trim()) return 'Pickup country is required.';
  if (!form.dropoffAddressLine1.trim()) return 'Drop-off address is required.';
  if (!form.dropoffCity.trim()) return 'Drop-off city is required.';
  if (!form.dropoffState.trim()) return 'Drop-off state is required.';
  if (!form.dropoffZipCode.trim()) return 'Drop-off zip code is required.';
  if (!form.dropoffCountry.trim()) return 'Drop-off country is required.';
  if (!form.scheduledPickupAt.trim()) return 'Scheduled pickup time is required.';
  if (Number.isNaN(Date.parse(form.scheduledPickupAt.trim()))) {
    return 'Choose a valid pickup date and time.';
  }
  const companions = Number(form.companionCount || '0');
  if (!Number.isInteger(companions) || companions < 0 || companions > 10) {
    return 'Companions must be a number from 0 to 10.';
  }
  return null;
}

function buildPayload(
  form: FormState,
  serviceType: ServiceType,
  tripType: TripType,
  tripPurpose?: TripPurpose,
  fundingSource?: FundingSource,
) {
  return {
    serviceType,
    tripType,
    tripPurpose,
    fundingSource,
    pickupAddressLine1: form.pickupAddressLine1.trim(),
    pickupCity: form.pickupCity.trim(),
    pickupState: form.pickupState.trim(),
    pickupZipCode: form.pickupZipCode.trim(),
    pickupCountry: form.pickupCountry.trim(),
    dropoffAddressLine1: form.dropoffAddressLine1.trim(),
    dropoffCity: form.dropoffCity.trim(),
    dropoffState: form.dropoffState.trim(),
    dropoffZipCode: form.dropoffZipCode.trim(),
    dropoffCountry: form.dropoffCountry.trim(),
    scheduledPickupAt: form.scheduledPickupAt.trim(),
    returnPickupAt: tripType === 'ROUND_TRIP' ? form.returnPickupAt : undefined,
    returnDropoffAt: tripType === 'ROUND_TRIP' ? form.returnDropoffAt : undefined,
    companionCount: Number(form.companionCount || '0'),
    specialInstructions: form.specialInstructions.trim() || undefined,
  };
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  hero: {
    backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border,
    borderRadius: 8,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  heroTitle: {
    fontFamily: 'Manrope_700Bold',
    fontSize: Typography.sizeXl,
    color: colors.textPrimary,
  },
  heroSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: Typography.sizeSm,
    color: colors.textPrimary,
    opacity: 0.9,
  },
  optionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  optionRowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  pill: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    backgroundColor: colors.surface,
  },
  pillActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  pillLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: Typography.sizeSm,
    color: colors.textSecondary,
  },
  pillLabelActive: {
    color: colors.surface,
  },
  assistanceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md, minHeight: 52 },
  assistanceLabel: { flex: 1, fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, color: colors.textPrimary },
  fields: {
    gap: Spacing.sm,
  },
  splitRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  splitRowCompact: {
    flexDirection: 'column',
  },
  splitInput: {
    flex: 1,
  },
  note: {
    fontFamily: 'Inter_400Regular',
    fontSize: Typography.sizeSm,
    color: colors.textSecondary,
    lineHeight: 20,
  },
});
