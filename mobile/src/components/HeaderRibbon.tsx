import { useMemo } from 'react';
import { Image } from 'expo-image';
import { fromByteArray } from 'base64-js';
import { useBrandingColors } from '@theme/BrandingContext';

/** Bundled vector geometry keeps the shallow ribbon crisp without network loading. */
export function HeaderRibbon() {
  const colors = useBrandingColors();
  const source = useMemo(() => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 26" preserveAspectRatio="none"><path fill="${colors.accent}" d="M0 0H1000V4C900 29 720 21 500 14C280 6 140 5 0 19Z"/><path fill="${colors.secondaryDark}" d="M0 0H1000C900 23 720 15 500 8C280 0 140 -1 0 13Z"/></svg>`;
    // Android's expo-image data loader always Base64-decodes data URIs.
    // This SVG contains only ASCII markup and hexadecimal color values.
    const bytes = Uint8Array.from(svg, character => character.charCodeAt(0));
    return { uri: `data:image/svg+xml;base64,${fromByteArray(bytes)}` };
  }, [colors.accent, colors.secondaryDark]);
  return <Image source={source} contentFit="fill" transition={0} accessible={false}
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ width: '100%', height: 26, flexShrink: 0, backgroundColor: colors.background }} />;
}
