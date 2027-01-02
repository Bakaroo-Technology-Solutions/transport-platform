import React from 'react';
import { ActivityIndicator } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BrandingColorsContext } from '@theme/BrandingContext';
import { DarkColors, LightColors } from '@theme/tokens';
import { AppButton } from './AppButton';

jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
}));

const filledVariants = ['primary', 'secondary', 'destructive'] as const;
const foreground = (colors: typeof DarkColors, variant: typeof filledVariants[number]) => variant === 'primary' ? colors.onPrimary : variant === 'secondary' ? colors.onSecondary : colors.onError;

describe('AppButton filled variants', () => {
  it.each(filledVariants)('uses the accessible dark foreground for %s content', variant => {
    const view = render(
      <BrandingColorsContext.Provider value={DarkColors}>
        <AppButton label="Continue" onPress={jest.fn()} variant={variant} leftIcon="check" rightIcon="arrow-right" />
      </BrandingColorsContext.Provider>,
    );

    expect(screen.getByText('Continue')).toHaveStyle({ color: foreground(DarkColors, variant) });
    expect(view.UNSAFE_getAllByType(MaterialCommunityIcons).map(icon => icon.props.color)).toEqual([
      foreground(DarkColors, variant),
      foreground(DarkColors, variant),
    ]);
  });

  it.each(filledVariants)('uses the accessible light foreground for %s content', variant => {
    const view = render(
      <BrandingColorsContext.Provider value={LightColors}>
        <AppButton label="Continue" onPress={jest.fn()} variant={variant} leftIcon="check" rightIcon="arrow-right" />
      </BrandingColorsContext.Provider>,
    );

    expect(screen.getByText('Continue')).toHaveStyle({ color: foreground(LightColors, variant) });
    expect(view.UNSAFE_getAllByType(MaterialCommunityIcons).map(icon => icon.props.color)).toEqual([
      foreground(LightColors, variant),
      foreground(LightColors, variant),
    ]);
  });

  it.each(filledVariants)('uses the semantic dark foreground for the %s loading indicator', variant => {
    const view = render(
      <BrandingColorsContext.Provider value={DarkColors}>
        <AppButton label="Continue" onPress={jest.fn()} variant={variant} loading />
      </BrandingColorsContext.Provider>,
    );

    expect(view.UNSAFE_getByType(ActivityIndicator).props.color).toBe(foreground(DarkColors, variant));
  });
});

it('retains label and icon geometry while a button is busy', () => {
  const view = render(<AppButton label="Save changes" leftIcon="check" onPress={jest.fn()} />);
  view.rerender(<AppButton label="Save changes" leftIcon="check" loading onPress={jest.fn()} />);
  expect(screen.getByText('Save changes', { includeHiddenElements: true })).toBeTruthy();
  expect(view.UNSAFE_getAllByType(MaterialCommunityIcons)).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
});
