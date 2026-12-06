import React from 'react';
import { RefreshControl } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { ScreenRefreshControl } from '../ScreenRefreshControl';

it('keeps native progress tied to the complete user refresh', async () => {
  let finish!: () => void;
  const update = jest.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  const view = render(<ScreenRefreshControl onRefresh={update} />);
  expect(screen.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(false);
  view.rerender(<ScreenRefreshControl onRefresh={update} />);
  expect(update).not.toHaveBeenCalled();
  act(() => { screen.UNSAFE_getByType(RefreshControl).props.onRefresh(); });
  expect(screen.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(true);
  await act(async () => { finish(); });
  expect(screen.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(false);
});
