import React from 'react';
import { render } from '@testing-library/react-native';
import BookingScreen from './BookingScreen';
import RiderSchedule from '../../app/(rider)/schedule';
import GuardianSchedule from '../../app/(guardian)/schedule';
jest.mock('../../src/screens/BookingScreen', () => ({
  __esModule: true,
  default: jest.fn(() => null),
}));

it.each([
  ['rider', RiderSchedule],
  ['guardian', GuardianSchedule],
])('renders booking for the %s schedule route', (_role, Screen) => {
  render(<Screen />);
  expect(jest.mocked(BookingScreen)).toHaveBeenCalled();
});
