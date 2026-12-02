import {
  Alert,
  Button,
  Checkbox,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useState, type ReactNode } from "react";
import { getApiErrorMessage } from "../../../shared/api/client";
import { PageCard } from "../../../shared/components/PageCard";
import { useToast } from "../../../shared/providers/ToastProvider";
import { useRuntimeCapabilities } from "../../runtime/context/RuntimeCapabilitiesContext";
import { settingsApi } from "../api/settingsApi";
import type {
  TenantServiceConfigurationRequest,
  TenantServiceConfigurationResponse,
} from "../../../shared/api/generated/contracts";

type Configuration = TenantServiceConfigurationRequest;
type ServiceProfile = Configuration["serviceProfile"];
type Module = Configuration["enabledModules"][number];
type ServiceType = Configuration["serviceTypes"][number];
type FundingSource = Configuration["fundingSources"][number];
type RiderField = Configuration["requiredRiderInformation"][number];
type TripPurpose = Configuration["tripPurposes"][number];
type BillingModel = Configuration["billingModels"][number];
type NotificationChannel = Configuration["notificationChannels"][number];
type DriverRequirement = Configuration["driverComplianceRequirements"][number];
type Report = Configuration["reportingPreferences"][number];
type OperatingHours = Configuration["operatingHours"][number];
type Holiday = Configuration["holidays"][number];

const profiles: Array<{ value: ServiceProfile; label: string }> = [
  { value: "DSS_TRANSPORTATION", label: "DSS transportation" },
  { value: "MEDICAID_NEMT", label: "Medicaid / NEMT transportation" },
  { value: "SCHOOL_TRANSPORTATION", label: "School transportation" },
  { value: "SENIOR_TRANSPORTATION", label: "Senior transportation" },
  { value: "HEALTHCARE_TRANSPORTATION", label: "Healthcare transportation" },
  { value: "COMMUNITY_TRANSPORTATION", label: "Community transportation" },
  { value: "GENERAL_TRANSPORTATION", label: "General transportation" },
];

const modules: Module[] = [
  "BILLING", "NOTIFICATIONS", "COMPLIANCE", "INCIDENTS", "REPORTS",
  "DISPATCH", "ROUTES", "RECURRING_RIDES", "PORTAL_DRIVER",
  "PORTAL_RIDER_GUARDIAN", "PORTAL_ORGANIZATION",
];
const serviceTypes: ServiceType[] = [
  "GENERAL_TRANSPORT", "SCHOOL_TRANSPORT", "NEMT", "DIALYSIS",
  "EMPLOYER_COMMUTER", "ADA_PARATRANSIT", "SHUTTLE", "OTHER",
];
const fundingSources: FundingSource[] = [
  "MEDICAID", "DSS", "SCHOOL_DISTRICT", "PRIVATE_PAY", "GRANT", "CONTRACT", "OTHER",
];
const riderFields: RiderField[] = [
  "DATE_OF_BIRTH", "EMAIL", "HOME_ADDRESS", "EMERGENCY_CONTACT", "MOBILITY_NEEDS", "ORGANIZATION",
];
const tripPurposes: TripPurpose[] = [
  "MEDICAL_APPOINTMENT", "DIALYSIS", "EDUCATION", "EMPLOYMENT", "FOOD_ACCESS", "SOCIAL", "OTHER",
];
const billingModels: BillingModel[] = ["CONTRACT", "PRIVATE_PAY", "SPONSORED", "INTERNAL", "OTHER"];
const notificationChannels: NotificationChannel[] = ["IN_APP", "EMAIL"];
const driverRequirements: DriverRequirement[] = [
  "DRIVER_LICENSE", "BACKGROUND_CHECK", "DRUG_TEST", "CPR_FIRST_AID",
  "NEMT_CERTIFICATION", "SCHOOL_TRANSPORT_PERMIT", "PROFILE_PHOTO",
  "INSURANCE_PROOF", "W9", "CONTRACT_AGREEMENT", "OTHER",
];
const reports: Report[] = [
  "DRIVER", "VEHICLE", "RIDER", "RIDE", "ROUTE", "INVOICE", "PAYMENT", "COMPLIANCE", "INCIDENT",
];
const days: OperatingHours["dayOfWeek"][] = [
  "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY",
];

function label(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part === "nemt" ? "NEMT" : part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function emptyConfiguration(): Configuration {
  return {
    serviceProfile: "GENERAL_TRANSPORTATION",
    enabledModules: modules,
    bookingPolicy: {
      riderSelfServiceBooking: false,
      guardianBooking: false,
      dispatcherCreatedBooking: true,
      tripApprovalRequired: false,
      medicaidEligibilityRequired: false,
    },
    serviceTypes,
    fundingSources: [],
    requiredRiderInformation: [],
    tripPurposes: [],
    billingModels,
    operatingHours: [],
    holidays: [],
    notificationChannels,
    driverComplianceRequirements: ["DRIVER_LICENSE", "BACKGROUND_CHECK", "DRUG_TEST", "CONTRACT_AGREEMENT"],
    reportingPreferences: reports,
  };
}

function fromResponse(response: TenantServiceConfigurationResponse): Configuration {
  const defaults = emptyConfiguration();
  return {
    serviceProfile: response.serviceProfile ?? defaults.serviceProfile,
    enabledModules: response.enabledModules ?? defaults.enabledModules,
    bookingPolicy: response.bookingPolicy ?? defaults.bookingPolicy,
    serviceTypes: response.serviceTypes ?? defaults.serviceTypes,
    fundingSources: response.fundingSources ?? defaults.fundingSources,
    requiredRiderInformation: response.requiredRiderInformation ?? defaults.requiredRiderInformation,
    tripPurposes: response.tripPurposes ?? defaults.tripPurposes,
    billingModels: response.billingModels ?? defaults.billingModels,
    operatingHours: response.operatingHours ?? defaults.operatingHours,
    holidays: response.holidays ?? defaults.holidays,
    notificationChannels: response.notificationChannels ?? defaults.notificationChannels,
    driverComplianceRequirements: response.driverComplianceRequirements ?? defaults.driverComplianceRequirements,
    reportingPreferences: response.reportingPreferences ?? defaults.reportingPreferences,
  };
}

function EnumOptions<T extends string>({
  options,
  value,
  disabledOptions,
  onChange,
}: {
  options: T[];
  value: T[];
  disabledOptions?: T[];
  onChange: (next: T[]) => void;
}) {
  function toggle(option: T, checked: boolean) {
    onChange(checked ? [...value, option] : value.filter((item) => item !== option));
  }

  return (
    <Stack direction="row" flexWrap="wrap" columnGap={2} rowGap={0.25}>
      {options.map((option) => (
        <FormControlLabel
          key={option}
          label={label(option)}
          control={
            <Checkbox
              checked={value.includes(option)}
              disabled={disabledOptions?.includes(option)}
              onChange={(event) => toggle(option, event.target.checked)}
            />
          }
        />
      ))}
    </Stack>
  );
}

export function TenantServiceProfileSettings() {
  const { showError, showSuccess } = useToast();
  const { reloadCapabilities } = useRuntimeCapabilities();
  const [configuration, setConfiguration] = useState<Configuration>(emptyConfiguration);
  const [entitledModules, setEntitledModules] = useState<Module[]>(modules);
  const [updatedBy, setUpdatedBy] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadConfiguration() {
    setLoading(true);
    try {
      const response = await settingsApi.getTenantServiceConfiguration();
      setConfiguration(fromResponse(response));
      setEntitledModules(response.entitledModules ?? modules);
      setUpdatedBy(response.updatedBy ?? null);
      setUpdatedAt(response.updatedAt ?? null);
      setError(null);
    } catch (caughtError) {
      setError(getApiErrorMessage(caughtError, "Tenant service settings could not be loaded."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadConfiguration();
  }, []);

  function update<K extends keyof Configuration>(key: K, value: Configuration[K]) {
    setConfiguration((current) => ({ ...current, [key]: value }));
  }

  function updateBookingPolicy(
    key: keyof Configuration["bookingPolicy"],
    value: boolean,
  ) {
    setConfiguration((current) => ({
      ...current,
      bookingPolicy: { ...current.bookingPolicy, [key]: value },
    }));
  }

  async function save() {
    setSaving(true);
    try {
      const response = await settingsApi.updateTenantServiceConfiguration(configuration);
      setConfiguration(fromResponse(response));
      setEntitledModules(response.entitledModules ?? modules);
      setUpdatedBy(response.updatedBy ?? null);
      setUpdatedAt(response.updatedAt ?? null);
      await reloadCapabilities();
      showSuccess("Tenant service settings saved.");
    } catch (caughtError) {
      showError(caughtError, "Tenant service settings could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  function addOperatingDay(day: OperatingHours["dayOfWeek"]) {
    if (configuration.operatingHours.some((hours) => hours.dayOfWeek === day)) return;
    update("operatingHours", [
      ...configuration.operatingHours,
      { dayOfWeek: day, opensAt: "09:00", closesAt: "17:00" },
    ]);
  }

  function updateHours(day: OperatingHours["dayOfWeek"], key: "opensAt" | "closesAt", value: string) {
    update("operatingHours", configuration.operatingHours.map((hours) =>
      hours.dayOfWeek === day ? { ...hours, [key]: value } : hours,
    ));
  }

  function addHoliday() {
    const date = new Date().toISOString().slice(0, 10);
    if (configuration.holidays.some((holiday) => holiday.date === date)) return;
    update("holidays", [...configuration.holidays, { date, name: "" }]);
  }

  function updateHoliday(index: number, key: "date" | "name", value: string) {
    update("holidays", configuration.holidays.map((holiday, holidayIndex) =>
      holidayIndex === index ? { ...holiday, [key]: value } : holiday,
    ));
  }

  const invalidHolidays =
    configuration.holidays.some((holiday) => !holiday.date || !holiday.name.trim())
    || new Set(configuration.holidays.map((holiday) => holiday.date)).size !== configuration.holidays.length;
  const invalidHours = configuration.operatingHours.some((hours) => hours.opensAt >= hours.closesAt);

  return (
    <PageCard>
      <Stack spacing={2.5}>
        <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={2}>
          <div>
            <Typography variant="h5">Transportation service profile</Typography>
            <Typography color="text.secondary">
              Configure the modules and operating policies for this tenant.
            </Typography>
          </div>
          <Button
            variant="contained"
            onClick={() => void save()}
            disabled={loading || Boolean(error) || saving || invalidHolidays || invalidHours}
          >
            Save service profile
          </Button>
        </Stack>

        {error ? (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void loadConfiguration()}>Retry</Button>}>
            {error}
          </Alert>
        ) : null}
        {updatedAt ? (
          <Alert severity="info">
            Last configuration update: {updatedBy ?? "Unknown administrator"} · {new Date(updatedAt).toLocaleString()}
          </Alert>
        ) : null}
        {invalidHolidays || invalidHours ? (
          <Alert severity="warning">Enter valid, unique holiday dates and names, and ensure each operating day opens before it closes.</Alert>
        ) : null}

        <FormControl fullWidth disabled={loading}>
          <InputLabel id="service-profile-label">Transportation profile</InputLabel>
          <Select
            labelId="service-profile-label"
            label="Transportation profile"
            value={configuration.serviceProfile}
            onChange={(event) => update("serviceProfile", event.target.value as ServiceProfile)}
          >
            {profiles.map((profile) => (
              <MenuItem key={profile.value} value={profile.value}>{profile.label}</MenuItem>
            ))}
          </Select>
        </FormControl>

        <SettingsSection title="Application modules">
          <EnumOptions
            options={modules}
            value={configuration.enabledModules}
            disabledOptions={modules.filter((module) => !entitledModules.includes(module))}
            onChange={(value) => update("enabledModules", value)}
          />
          {entitledModules.length < modules.length ? (
            <Alert severity="info">Unavailable modules are disabled by the tenant subscription.</Alert>
          ) : null}
        </SettingsSection>

        <SettingsSection title="Booking and approval policies">
          <PolicySwitch label="Rider self-service booking" value={Boolean(configuration.bookingPolicy.riderSelfServiceBooking)}
            onChange={(value) => updateBookingPolicy("riderSelfServiceBooking", value)} />
          <PolicySwitch label="Guardian booking" value={Boolean(configuration.bookingPolicy.guardianBooking)}
            onChange={(value) => updateBookingPolicy("guardianBooking", value)} />
          <PolicySwitch label="Dispatcher-created booking" value={Boolean(configuration.bookingPolicy.dispatcherCreatedBooking)}
            onChange={(value) => updateBookingPolicy("dispatcherCreatedBooking", value)} />
          <PolicySwitch label="Require trip approval before scheduling" value={Boolean(configuration.bookingPolicy.tripApprovalRequired)}
            onChange={(value) => updateBookingPolicy("tripApprovalRequired", value)} />
          <PolicySwitch label="Require verified Medicaid eligibility for NEMT" value={Boolean(configuration.bookingPolicy.medicaidEligibilityRequired)}
            onChange={(value) => updateBookingPolicy("medicaidEligibilityRequired", value)} />
        </SettingsSection>

        <SettingsSection title="Service types and funding">
          <Typography variant="subtitle2">Enabled service types</Typography>
          <EnumOptions options={serviceTypes} value={configuration.serviceTypes}
            onChange={(value) => update("serviceTypes", value)} />
          <Typography variant="subtitle2">Funding sources</Typography>
          <EnumOptions options={fundingSources} value={configuration.fundingSources}
            onChange={(value) => update("fundingSources", value)} />
        </SettingsSection>

        <SettingsSection title="Rider information and trip purposes">
          <Typography variant="subtitle2">Required rider information</Typography>
          <EnumOptions options={riderFields} value={configuration.requiredRiderInformation}
            onChange={(value) => update("requiredRiderInformation", value)} />
          <Typography variant="subtitle2">Allowed trip purposes</Typography>
          <EnumOptions options={tripPurposes} value={configuration.tripPurposes}
            onChange={(value) => update("tripPurposes", value)} />
        </SettingsSection>

        <SettingsSection title="Billing and reporting">
          <Typography variant="subtitle2">Billing models</Typography>
          <EnumOptions options={billingModels} value={configuration.billingModels}
            onChange={(value) => update("billingModels", value)} />
          <Typography variant="subtitle2">Reports</Typography>
          <EnumOptions options={reports} value={configuration.reportingPreferences}
            onChange={(value) => update("reportingPreferences", value)} />
        </SettingsSection>

        <SettingsSection title="Operating hours and holidays">
          <FormControl fullWidth>
            <InputLabel id="add-operating-day-label">Add operating day</InputLabel>
            <Select
              labelId="add-operating-day-label"
              label="Add operating day"
              value=""
              onChange={(event) => addOperatingDay(event.target.value as OperatingHours["dayOfWeek"])}
            >
              {days.filter((day) => !configuration.operatingHours.some((hours) => hours.dayOfWeek === day))
                .map((day) => <MenuItem key={day} value={day}>{label(day)}</MenuItem>)}
            </Select>
          </FormControl>
          {configuration.operatingHours.map((hours) => (
            <Stack key={hours.dayOfWeek} direction={{ xs: "column", sm: "row" }} spacing={2}>
              <Typography sx={{ minWidth: 120, alignSelf: "center" }}>{label(hours.dayOfWeek)}</Typography>
              <TextField label="Opens" type="time" value={hours.opensAt} onChange={(event) => updateHours(hours.dayOfWeek, "opensAt", event.target.value)} />
              <TextField label="Closes" type="time" value={hours.closesAt} onChange={(event) => updateHours(hours.dayOfWeek, "closesAt", event.target.value)} />
              <Button onClick={() => update("operatingHours", configuration.operatingHours.filter((item) => item.dayOfWeek !== hours.dayOfWeek))}>Remove</Button>
            </Stack>
          ))}
          <Button onClick={addHoliday}>Add holiday</Button>
          {configuration.holidays.map((holiday, index) => (
            <Stack key={`${holiday.date}-${index}`} direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField label="Holiday date" type="date" value={holiday.date} onChange={(event) => updateHoliday(index, "date", event.target.value)} />
              <TextField label="Holiday name" value={holiday.name} onChange={(event) => updateHoliday(index, "name", event.target.value)} fullWidth />
              <Button onClick={() => update("holidays", configuration.holidays.filter((_, holidayIndex) => holidayIndex !== index))}>Remove</Button>
            </Stack>
          ))}
        </SettingsSection>

        <SettingsSection title="Notifications and driver compliance">
          <Typography variant="subtitle2">Notification channels</Typography>
          <EnumOptions options={notificationChannels} value={configuration.notificationChannels}
            onChange={(value) => update("notificationChannels", value)} />
          <Typography variant="subtitle2">Required driver compliance documents</Typography>
          <EnumOptions options={driverRequirements} value={configuration.driverComplianceRequirements}
            onChange={(value) => update("driverComplianceRequirements", value)} />
        </SettingsSection>
      </Stack>
    </PageCard>
  );
}

function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack spacing={1}>
      <Typography variant="h6">{title}</Typography>
      {children}
    </Stack>
  );
}

function PolicySwitch({ label: text, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <FormControlLabel
      label={text}
      control={<Checkbox checked={value} onChange={(event) => onChange(event.target.checked)} />}
    />
  );
}
