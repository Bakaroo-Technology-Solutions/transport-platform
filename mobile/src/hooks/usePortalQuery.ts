import { useQuery, useInfiniteQuery, type QueryKey, type UseQueryOptions, type UseQueryResult,
  type InfiniteData, type UseInfiniteQueryOptions, type UseInfiniteQueryResult } from '@tanstack/react-query';
import { canShowCachedResource } from '@utils/requestError';

/** Keep recoverable network cache, but do not render a resource after access was denied or removed. */
export function usePortalQuery<TQuery = unknown, TError = Error, TData = TQuery, TKey extends QueryKey = QueryKey>(
  options: UseQueryOptions<TQuery, TError, TData, TKey>,
): UseQueryResult<TData, TError> {
  const result = useQuery(options);
  if (result.isError && !canShowCachedResource(result.error)) {
    return { ...result, data: undefined, isLoadingError: true, isRefetchError: false };
  }
  return result;
}

export function usePortalInfiniteQuery<TQuery = unknown, TError = Error, TData = InfiniteData<TQuery>, TKey extends QueryKey = QueryKey, TPage = unknown>(
  options: UseInfiniteQueryOptions<TQuery, TError, TData, TKey, TPage>,
): UseInfiniteQueryResult<TData, TError> {
  const result = useInfiniteQuery(options);
  if (result.isError && !canShowCachedResource(result.error)) {
    return { ...result, data: undefined, isLoadingError: true, isRefetchError: false, isFetchNextPageError: false, isFetchPreviousPageError: false };
  }
  return result;
}
