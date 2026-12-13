import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { usePortalQuery } from './usePortalQuery';

it.each([403, 404, 410])('hides a previously cached resource after status %s', async status => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['protected-resource'], { riderName: 'Synthetic rider' });
  const { result, unmount } = renderHook(() => usePortalQuery({ queryKey: ['protected-resource'], queryFn: async () => { throw { response: { status } }; } }), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.data).toBeUndefined();
  unmount(); client.clear();
});
it('retains authorized cached data through a network interruption', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['protected-resource'], { riderName: 'Synthetic rider' });
  const { result, unmount } = renderHook(() => usePortalQuery({ queryKey: ['protected-resource'], queryFn: async () => { throw new Error('Network Error'); } }), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await act(async () => { await client.refetchQueries({ queryKey: ['protected-resource'] }); });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.data).toEqual({ riderName: 'Synthetic rider' });
  unmount(); client.clear();
});
