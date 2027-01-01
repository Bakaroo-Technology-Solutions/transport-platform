import React from 'react';
import { render, screen } from '@testing-library/react-native';
import DriverPaymentsPage from '../../../app/(driver)/payments';
import RiderBillingPage from '../../../app/(rider)/billing';

const mockRefetch = jest.fn();
let mockResults: Record<string, { data?: unknown; isError?: boolean }>;
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@auth/AuthContext', () => ({ useAuth: () => ({ hasPermission: () => true }) }));
jest.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ removeQueries: jest.fn() }),
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    isLoading: false, isError: false, refetch: mockRefetch,
    ...mockResults[queryKey[0]],
  }),
}));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: 'Icon' }));
jest.mock('@components/SupportContact', () => ({ SupportContact: () => null }));
jest.mock('@components/DetailSheet', () => ({ DetailSheet: () => null }));

const notice = 'Updates are unavailable. Showing the last loaded information.';
const page = { items: [], totalPages: 0 };
beforeEach(() => {
  mockResults = {
    'driver-payments': { data: { currency: 'USD', earnedTotal: 0, pendingTotal: 0, pendingReviewTotal: 0, entries: [] } },
    'driver-payouts': { data: { paidAmount: 0, outstanding: 0, payouts: [] } },
    'rider-invoices': { data: page },
    'rider-payments': { data: page },
  };
});

it('shows a load error without claiming cached payouts exist on initial failure', () => {
  mockResults['driver-payouts'] = { isError: true };
  render(<DriverPaymentsPage />);
  expect(screen.getByText('We couldn’t load this')).toBeTruthy();
  expect(screen.queryByText(notice)).toBeNull();
  expect(screen.getByText('Approved earnings')).toBeTruthy();
});

it('retains cached payouts and explains a failed refresh', () => {
  mockResults['driver-payouts'].isError = true;
  render(<DriverPaymentsPage />);
  expect(screen.getByText(notice)).toBeTruthy();
  expect(screen.getByText('Payouts')).toBeTruthy();
  expect(screen.queryByText('We couldn’t load this')).toBeNull();
});

it.each(['rider-invoices', 'rider-payments'])('does not claim cached billing for an uncached %s failure', key => {
  mockResults[key] = { isError: true };
  render(<RiderBillingPage />);
  expect(screen.getByText(key === 'rider-invoices' ? 'Invoices couldn’t be loaded.' : 'Payments couldn’t be loaded.')).toBeTruthy();
  expect(screen.queryByText(notice)).toBeNull();
});

it.each(['rider-invoices', 'rider-payments'])('explains a failed %s refresh when that query retains data', key => {
  mockResults[key].isError = true;
  render(<RiderBillingPage />);
  expect(screen.getByText(notice)).toBeTruthy();
});

it('labels balances and retains record actions when a currency code is malformed', () => {
  mockResults['rider-invoices'] = { data: { items: [{ id: 1, invoiceNumber: 'INV-1', invoiceDate: '2026-12-01', status: 'OVERDUE', currency: 'bad-currency', balanceDue: 125 }], totalPages: 1 } };
  mockResults['rider-payments'] = { data: { items: [{ id: 2, paymentNumber: 'PAY-2', paymentDate: '2026-12-01', status: 'PAID', currency: 'USD', amount: 50 }], totalPages: 1 } };
  render(<RiderBillingPage />);
  expect(screen.getByText('Balance due')).toBeTruthy();
  expect(screen.getByText('BAD-CURRENCY 125.00')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'View invoice INV-1' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Payment record PAY-2' })).toBeTruthy();
});
