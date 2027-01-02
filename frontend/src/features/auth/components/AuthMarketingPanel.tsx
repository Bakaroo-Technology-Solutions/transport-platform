import { Box, Stack, Typography } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { BrandMark } from '../../../shared/components/BrandMark';
export function AuthMarketingPanel() {
  return <Stack sx={{ width: '100%', position: 'relative', zIndex: 1 }} justifyContent="space-between" spacing={6}>
    <Box sx={{ alignSelf: 'flex-start' }}><BrandMark inverse /></Box>
    <Box sx={{ maxWidth: 470 }}><Typography variant="overline" sx={{ color: '#B7D9D2' }}>Your operation. In focus.</Typography><Typography variant="h2" sx={{ fontSize: { lg: '3.2rem', xl: '3.8rem' }, lineHeight: 1.1, color: '#fff', mt: 3, mb: 3 }}>Good journeys<br/>start with a<br/><Box component="span" sx={{ color: '#B7D9D2' }}>clearer view.</Box></Typography><Typography sx={{ color: '#C9E8E1', maxWidth: 370, fontSize: '.95rem', lineHeight: 1.8 }}>Your people, schedules and daily operations. Connected in one focused workspace.</Typography>
      <Stack spacing={1.75} mt={4}>{['Keep the day moving', 'Connect your team', 'Stay on top of the details'].map(label => <Stack key={label} direction="row" spacing={1.5} alignItems="center"><CheckRoundedIcon sx={{ fontSize: 17, color: '#B7D9D2' }}/><Typography sx={{ fontSize: '.8rem', color: '#C9E8E1' }}>{label}</Typography></Stack>)}</Stack>
    </Box>
    <Box><Box component="svg" viewBox="0 0 500 100" aria-hidden="true" sx={{ width: '100%', maxWidth: 460, height: 90, mb: 3, overflow: 'visible' }}><path d="M0 75 H100 Q125 75 125 50 V35 Q125 12 150 12 H275 Q300 12 300 35 V65 Q300 88 325 88 H500" fill="none" stroke="#ffffff13" strokeWidth="18"/><path d="M0 75 H100 Q125 75 125 50 V35 Q125 12 150 12 H275 Q300 12 300 35 V65 Q300 88 325 88 H500" fill="none" stroke="#E76D2D" strokeWidth="2" strokeDasharray="5 7"/><circle cx="45" cy="75" r="7" fill="#0C5258" stroke="#B7D9D2" strokeWidth="2"/><circle cx="220" cy="12" r="7" fill="#E76D2D"/><circle cx="450" cy="88" r="7" fill="#0C5258" stroke="#B7D9D2" strokeWidth="2"/></Box><Typography sx={{ color: '#C9E8E1', fontSize: '.72rem' }}>Moving people. Connecting places.</Typography></Box>
  </Stack>;
}
