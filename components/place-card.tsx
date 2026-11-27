import { memo } from 'react';
import type { Place } from '@/lib/modules/catalog/public';
import { placeLabelBadges } from '@/lib/modules/catalog/public';
import { PlaceImage } from './place-image';

export const PlaceCard = memo(function PlaceCard({
  place: p,
  selected,
  onDetail,
  onToggle,
}: {
  place: Place;
  selected: boolean;
  onDetail: (place: Place) => void;
  onToggle: (id: string) => void;
}) {
  return (
    <article className={selected ? 'place selected' : 'place'}>
      <button
        type="button"
        className="place-photo"
        onClick={() => onDetail(p)}
        aria-label={`${p.name} 상세 보기`}
      >
        <PlaceImage
          image={p.image}
          sizes="(max-width: 760px) calc(100vw - 36px), (max-width: 960px) calc((100vw - 68px) / 2), (max-width: 1400px) calc((100vw - 136px) / 3), 422px"
          fallback={<span className="no-photo">경기도의 또 다른 풍경</span>}
        />
        <span className="region-label">{p.region}</span>
        {selected && <span className="selected-badge">담은 장소</span>}
      </button>
      <div className="place-body">
        <div className="tags">
          {placeLabelBadges(p).join(' · ') || '경기 여행'}
        </div>
        <h3>
          <button
            type="button"
            className="text-button"
            onClick={() => onDetail(p)}
          >
            {p.name}
          </button>
        </h3>
        <p>{p.description}</p>
        <div className="place-bottom">
          <button
            type="button"
            className="detail-link"
            onClick={() => onDetail(p)}
          >
            장소 상세
          </button>
          <button
            type="button"
            className={selected ? 'add selected' : 'add'}
            aria-pressed={selected}
            onClick={() => onToggle(p.id)}
          >
            {selected ? '담기 취소' : '여행에 담기'}
          </button>
        </div>
      </div>
    </article>
  );
});
