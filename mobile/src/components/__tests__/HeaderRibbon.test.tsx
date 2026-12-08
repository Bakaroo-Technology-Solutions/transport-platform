import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { Image } from 'expo-image';
import { toByteArray } from 'base64-js';
import { BrandingColorsContext } from '@theme/BrandingContext';
import { DarkColors, LightColors } from '@theme/tokens';
import { HeaderRibbon } from '../HeaderRibbon';

it.each([LightColors, DarkColors])('supplies valid Base64 SVG to the Android image loader in either appearance', colors => {
  render(<BrandingColorsContext.Provider value={colors}><HeaderRibbon /></BrandingColorsContext.Provider>);
  const uri: string = screen.UNSAFE_getByType(Image).props.source.uri;
  expect(uri).toMatch(/^data:image\/svg\+xml;base64,/);
  const encoded = uri.split(',')[1];
  expect(encoded).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
  expect(encoded.length % 4).toBe(0);
  const svg = String.fromCharCode(...toByteArray(encoded));
  expect(svg).toContain('viewBox="0 0 1000 26"');
  expect(svg).toContain(`fill="${colors.accent}"`);
  expect(svg).toContain(`fill="${colors.secondaryDark}"`);
  expect(svg).toMatch(/^<svg[^>]*>.*<\/svg>$/);
});
