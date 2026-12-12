import React from 'react';
import { View, type ViewProps } from 'react-native';

interface MockMapViewProps extends ViewProps {
  children?: React.ReactNode;
  region?: unknown;
  mapType?: string;
}

interface MockMarkerProps {
  title: string;
}

export const mockAnimateToRegion = jest.fn();
const MockMapView = React.forwardRef(function MockMapView({ children, testID, accessibilityLabel }: MockMapViewProps, ref) {
  React.useImperativeHandle(ref, () => ({ animateToRegion: mockAnimateToRegion }));
  return (
    <View testID={testID} accessibilityLabel={accessibilityLabel}>
      {children}
    </View>
  );
});
export default MockMapView;

export function Marker({ title }: MockMarkerProps) {
  return <View accessibilityLabel={title} />;
}

export function UrlTile() {
  return null;
}

export function Polyline() { return <View testID="travelled-path" />; }
