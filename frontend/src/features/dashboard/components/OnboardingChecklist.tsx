import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Checkbox, Link, Paper, Stack, Typography, Button } from '@mui/material';
import { useAuth } from '../../auth/context/AuthContext';
const steps = [
  ['Company settings', '/company/settings', 'COMPANY_SETTINGS_VIEW'],
  ['Submit transport compliance for approval', '/company/transport-compliance', 'TENANT_TRANSPORT_COMPLIANCE_VIEW'],
  ['Invite operations staff', '/company/users', 'USER_VIEW'],
  ['Add drivers', '/company/drivers', 'DRIVER_VIEW'],
  ['Add vehicles and compliance documents', '/company/vehicles', 'VEHICLE_VIEW'],
  ['Add riders and guardians', '/company/riders', 'RIDER_VIEW'],
  ['Create and dispatch the first ride', '/company/rides', 'RIDE_VIEW'],
];
export function OnboardingChecklist() {
  const { session, hasPermission } = useAuth();
  const permittedSteps = steps.filter(([, , permission]) => hasPermission(permission));
  const key = `onboarding:${session?.identity.tenantId}:${session?.identity.id}`;
  const [done, setDone] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(key) ?? '[]'); } catch { return []; } });
  const [expanded, setExpanded] = useState(false);
  function toggle(title: string) {
    const next = done.includes(title) ? done.filter(value => value !== title) : [...done, title];
    setDone(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* completion is still usable for this session */ }
  }
  if (!permittedSteps.length) return null;
  const permittedTitles = new Set<string>(permittedSteps.map(([title]) => title));
  const completedCount = done.filter((title) => permittedTitles.has(title)).length;
  return <Paper variant="outlined" sx={{ p: 2 }}><Stack spacing={1}>
    <Typography variant="h6">Set up your transport operation • {completedCount}/{permittedSteps.length}</Typography>
    <Typography variant="body2">Follow these steps and mark each complete when ready. Dispatch remains blocked until transport compliance is approved.</Typography>
    <Button onClick={() => setExpanded(!expanded)}>{expanded ? 'Hide checklist' : 'Show checklist'}</Button>
    {expanded ? permittedSteps.map(([title, path]) => <Stack key={title} direction="row" alignItems="center"><Checkbox checked={done.includes(title)} onChange={() => toggle(title)} inputProps={{ 'aria-label': `Mark ${title} complete` }} /><Link component={RouterLink} to={path}>{title}</Link></Stack>) : null}
  </Stack></Paper>;
}
