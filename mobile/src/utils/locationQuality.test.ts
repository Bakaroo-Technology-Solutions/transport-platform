import { locationAge, validCoordinates } from './locationQuality';
it.each([[NaN, 0], [91, 0], [0, -181], ['42', 0], [undefined, null]])('rejects invalid coordinates %s, %s', (lat, lon) => {
  expect(validCoordinates(lat, lon)).toBe(false);
});
it('accepts equator and boundary coordinates', () => {
  expect(validCoordinates(0, 0)).toBe(true);
  expect(validCoordinates(-90, 180)).toBe(true);
});
it('distinguishes stale, malformed and future timestamps', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  expect(locationAge(now - 120000, now)).toBe(120000);
  expect(locationAge('bad', now)).toBeNull();
  expect(locationAge(now + 31000, now)).toBeNull();
  expect(locationAge(now + 1000, now)).toBe(0);
});
