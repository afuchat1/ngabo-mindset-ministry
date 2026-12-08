import { queryOptions } from '@tanstack/react-query';
import { listUpdateAds } from './updates-ads.functions';
export const updateAdsOptions = queryOptions({ queryKey: ['updates-ads'], queryFn: () => listUpdateAds(), staleTime: 0, refetchInterval: 60000 });
