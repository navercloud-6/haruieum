'use client';
import { useMemo, useState } from 'react';
import type { Place } from '@/lib/modules/catalog/public';
import { PlaceCard } from './place-card';
import { PlaceMap } from './place-map';

const PAGE_SIZE = 18;

export function PlaceCatalog({
  places,
  regions,
  filtered,
  selection,
  query,
  region,
  viewMode,
  hidden,
  hideFilters = false,
  naverMapClientId = '',
  onQuery,
  onRegion,
  onViewMode,
  onToggle,
  onDetail,
}: {
  places: Place[];
  regions: string[];
  filtered: Place[];
  selection: string[];
  query: string;
  region: string;
  viewMode: 'grid' | 'map';
  hidden: boolean;
  hideFilters?: boolean;
  naverMapClientId?: string;
  onQuery: (query: string) => void;
  onRegion: (region: string) => void;
  onViewMode: (mode: 'grid' | 'map') => void;
  onToggle: (id: string) => void;
  onDetail: (place: Place) => void;
}) {
  const [page, setPage] = useState({ query, region, count: PAGE_SIZE });
  const hasFilter = query.trim() !== '' || region !== '전체';

  if (page.query !== query || page.region !== region) {
    setPage({ query, region, count: PAGE_SIZE });
  }
  const visibleCount = page.count;

  const visiblePlaces = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount],
  );
  const selectionSet = useMemo(() => new Set(selection), [selection]);
  const remaining = Math.max(0, filtered.length - visiblePlaces.length);

  return (
    <section
      id="places"
      className="catalog"
      hidden={hidden}
      aria-labelledby="catalog-title"
    >
      <div className="catalog-heading">
        <div>
          <span className="city-explorer-eyebrow">전체 관광지 목록</span>
          <h2 id="catalog-title">
            {query.trim()
              ? `"${query.trim()}" 검색 결과`
              : '경기도 전체 관광지'}
          </h2>
          <p>
            {hideFilters
              ? '상단 AI 여행 검색창에서 테마·지역을 바꾸거나 카드와 지도를 전환해 살펴보세요.'
              : '장소 이름·지역·태그로 검색하거나 카드와 지도를 전환해 살펴보세요.'}
          </p>
        </div>
      </div>
      <div className="catalog-toolbar">
        {!hideFilters && (
          <div className="filters">
            <label className="search">
              <span className="sr-only">장소 검색</span>
              <input
                type="search"
                placeholder="장소 이름·지역·취향 검색"
                value={query}
                onChange={(e) => onQuery(e.target.value)}
              />
              <span aria-hidden="true">⌕</span>
            </label>
            <label>
              <span className="sr-only">지역 선택 (AI 추천에도 적용)</span>
              <select value={region} onChange={(e) => onRegion(e.target.value)}>
                {regions.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        <div className="catalog-header-actions">
          <span className="total">
            {region === '전체' ? '전체' : region} {filtered.length}곳
          </span>
          {hasFilter && (
            <button
              type="button"
              className="detail-link"
              onClick={() => {
                onQuery('');
                onRegion('전체');
              }}
            >
              필터 초기화
            </button>
          )}
          <fieldset className="view-toggle" aria-label="장소 보기 방식">
            <button
              type="button"
              className={
                viewMode === 'grid' ? 'view-button active' : 'view-button'
              }
              aria-pressed={viewMode === 'grid'}
              onClick={() => onViewMode('grid')}
            >
              카드 보기
            </button>
            <button
              type="button"
              className={
                viewMode === 'map' ? 'view-button active' : 'view-button'
              }
              aria-pressed={viewMode === 'map'}
              onClick={() => onViewMode('map')}
            >
              지도 보기
            </button>
          </fieldset>
        </div>
      </div>
      <p className="catalog-note">
        검토 전 관광 자료입니다. 방문 전 공식 안내에서 운영·요금·예약을 확인해
        주세요.
      </p>
      {!filtered.length ? (
        <div className="empty">
          <h3>조건에 맞는 장소가 없어요.</h3>
          <p>검색어나 지역 필터를 바꿔 다시 찾아보세요.</p>
          <div className="empty-actions">
            <button
              type="button"
              className="secondary"
              onClick={() => {
                onQuery('');
                onRegion('전체');
              }}
            >
              전체 장소 보기
            </button>
          </div>
        </div>
      ) : viewMode === 'map' ? (
        <PlaceMap
          places={places}
          visiblePlaces={filtered}
          routeIds={selection}
          naverMapClientId={naverMapClientId}
          onToggle={onToggle}
          onDetail={onDetail}
        />
      ) : (
        <>
          <div className="place-grid">
            {visiblePlaces.map((p) => (
              <PlaceCard
                key={p.id}
                place={p}
                selected={selectionSet.has(p.id)}
                onDetail={onDetail}
                onToggle={onToggle}
              />
            ))}
          </div>
          {remaining > 0 && (
            <div className="catalog-pagination">
              <span className="total">
                {visiblePlaces.length} / {filtered.length}곳 표시 중
              </span>
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  setPage((prev) => ({
                    ...prev,
                    count: prev.count + PAGE_SIZE,
                  }))
                }
              >
                장소 더 보기 (+{Math.min(PAGE_SIZE, remaining)}곳)
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
