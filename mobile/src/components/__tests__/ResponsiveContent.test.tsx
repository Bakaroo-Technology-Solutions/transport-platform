import React from 'react';
import * as Native from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { DetailRow } from '../DetailRow';
import { ScreenTabs } from '../ScreenTabs';
import { TripRoute } from '../TripRoute';

jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: 'Icon' }));
afterEach(() => jest.restoreAllMocks());

it.each([{ width: 320, fontScale: 1 }, { width: 430, fontScale: 2 }])('keeps long contact values readable at %j', dimensions => {
  jest.spyOn(Native, 'useWindowDimensions').mockReturnValue({ ...dimensions, height: 800, scale: 1 });
  render(<DetailRow label="Emergency contact" value="Alexandria Montgomery · +1 (202) 555-0100 ext 123" />);
  expect(Native.StyleSheet.flatten(screen.UNSAFE_getByType(Native.View).props.style).flexDirection).toBe('column');
  expect(screen.getByText('Alexandria Montgomery · +1 (202) 555-0100 ext 123')).toHaveStyle({ width: '100%', textAlign: 'left' });
  expect(screen.getByText('Alexandria Montgomery · +1 (202) 555-0100 ext 123').props.numberOfLines).toBeUndefined();
});

it('keeps all trip filters selectable with enlarged text', () => {
  jest.spyOn(Native, 'useWindowDimensions').mockReturnValue({ width: 320, height: 640, scale: 1, fontScale: 2 });
  const change = jest.fn();
  render(<ScreenTabs options={[{ value: 'assigned', label: 'Assigned' }, { value: 'completed', label: 'Completed' }, { value: 'cancelled', label: 'Cancelled' }]} value="assigned" onChange={change} />);
  expect(screen.getByRole('tab', { name: 'Assigned' })).toBeSelected();
  expect(screen.getByRole('tab', { name: 'Completed' })).toHaveStyle({ flexBasis: '100%', minHeight: 48 });
  fireEvent.press(screen.getByRole('tab', { name: 'Completed' }));
  expect(change).toHaveBeenCalledWith('completed');
});

it('distinguishes full route addresses and does not imply a missing stop is scheduled', () => {
  render(<TripRoute pickup="123 Very Long Street, Building 4, Entrance B, Springfield" dropoff={null} />);
  expect(screen.getByText('Pickup')).toBeTruthy();
  expect(screen.getByText('Drop-off')).toBeTruthy();
  expect(screen.getByText('123 Very Long Street, Building 4, Entrance B, Springfield').props.numberOfLines).toBeUndefined();
  expect(screen.getByText('Not provided')).toBeTruthy();
});
