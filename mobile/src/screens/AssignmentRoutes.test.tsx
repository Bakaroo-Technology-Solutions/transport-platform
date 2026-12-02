import React from 'react';
import { render, screen } from '@testing-library/react-native';
import RiderSchedule from '../../app/(rider)/schedule';
import GuardianSchedule from '../../app/(guardian)/schedule';
jest.mock('../../src/screens/BookingScreen', () => ({
  __esModule: true,
  default: () => {
    const React = require('react');
    const { Text } = require('react-native');
    return React.createElement(Text, null, 'Booking screen');
  },
}));

it.each([
  ['rider', RiderSchedule],
  ['guardian', GuardianSchedule],
])('renders booking for the %s schedule route', (_role, Screen) => {
  render(<Screen />);
  expect(screen.getByText('Booking screen')).toBeTruthy();
});
