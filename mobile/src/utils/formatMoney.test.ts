import { formatMoney } from './formatMoney';
it('formats zero and signed amounts without changing their values', () => {
  expect(formatMoney(0, 'USD')).toContain('0.00');
  expect(formatMoney(-125.5, 'USD')).toContain('125.50');
  expect(formatMoney(-125.5, 'USD')).toContain('-');
});
it('keeps incomplete or malformed billing data from crashing the screen', () => {
  expect(formatMoney(NaN, 'USD')).toBe('—');
  expect(formatMoney(null, 'USD')).toBe('—');
  expect(formatMoney(125, 'bad-currency')).toBe('BAD-CURRENCY 125.00');
  expect(formatMoney(125, null)).toBe('125.00');
});
