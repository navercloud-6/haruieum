'use client';
import { useQuery } from '@tanstack/react-query';
import type { Place } from '@/lib/modules/catalog/public';
import { useTRPC } from '../query-provider';

export type { Capabilities } from '@/lib/kernel/ports';
export type { History } from '@/lib/modules/assistant/public';

export function ErrorText({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="tool-error">
      {text}
    </p>
  ) : null;
}

export function groupPlacesByRegion(places: readonly Place[]) {
  const map = new Map<string, Place[]>();
  for (const place of places) {
    const list = map.get(place.region) ?? [];
    list.push(place);
    map.set(place.region, list);
  }
  return [...map.entries()];
}

export function regionOptions<T extends { region: string }>(region: string) {
  return {
    trpc: { abortOnUnmount: true },
    select(data: T) {
      if (data.region !== region)
        throw new Error('선택한 지역의 정보를 확인하지 못했어요.');
      return data;
    },
  };
}

export function useForecast(region: string) {
  const trpc = useTRPC();
  return useQuery(
    trpc.weather.forecast.queryOptions({ region }, regionOptions(region)),
  );
}
