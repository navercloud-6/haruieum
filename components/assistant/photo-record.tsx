'use client';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { request } from '@/lib/adapters/trpc-client';
import { rpc } from '@/lib/adapters/trpc-client';
import type { Place } from '@/lib/modules/catalog/public';
import type { Journey } from '@/lib/modules/journeys/public';
import { type Capabilities, ErrorText } from './shared';
export function PhotoRecord({
  journey,
  place,
  capabilities,
  onSaved,
  onDraft,
}: {
  journey: Journey;
  place: Place;
  capabilities: Capabilities;
  onSaved: (j: Journey) => void;
  onDraft: (text: string) => void;
}) {
  const url = `/api/photos?journey=${journey.id}&place=${place.id}`;
  const [exists, setExists] = useState(false);
  const [version, setVersion] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [busyKind, setBusyKind] = useState<'upload' | 'write' | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [draft, setDraft] = useState('');
  useEffect(() => {
    let active = true;
    rpc.journeys.hasPhoto
      .query({ journeyId: journey.id, placeId: place.id })
      .then((exists) => {
        if (active) setExists(exists);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [journey.id, place.id]);
  async function upload() {
    if (!file) return;
    setBusyKind('upload');
    setError('');
    setStatus('');
    try {
      const r = await request(url, {
        method: 'POST',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      const d = await r.json();
      setExists(true);
      setVersion(Date.now());
      setDraft('');
      setFile(null);
      setStatus('사진을 저장했어요.');
      onSaved(d.journey);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyKind(null);
    }
  }
  async function write() {
    setBusyKind('write');
    setError('');
    setStatus('');
    try {
      const { draft: text } = await rpc.assistant.diary.mutate({
        journeyId: journey.id,
        placeId: place.id,
      });
      setDraft(text);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyKind(null);
    }
  }
  const busy = busyKind !== null;
  return (
    <section className="photo-record">
      <h3>사진으로 남기는 하루</h3>
      {exists && (
        <div className="detail-image">
          <Image
            fill
            unoptimized
            style={{ objectFit: 'fill' }}
            src={`${url}&v=${version}`}
            alt={`${place.name}에 저장한 나의 여행 사진`}
          />
        </div>
      )}
      <label htmlFor="visit-photo">방문 사진 (2MB 이하)</label>
      <input
        id="visit-photo"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          setFile(e.target.files?.[0] || null);
          setStatus('');
        }}
      />
      <div className="tool-actions">
        <button
          type="button"
          className="secondary"
          disabled={busy || !file}
          onClick={upload}
        >
          {busyKind === 'upload'
            ? '사진 저장 중…'
            : exists
              ? '사진 교체하기'
              : '사진 저장하기'}
        </button>
        <button
          type="button"
          className="secondary"
          disabled={busy || !exists || !capabilities.clova}
          onClick={write}
        >
          {busyKind === 'write'
            ? '일기 초안 만드는 중…'
            : '사진으로 일기 초안 만들기'}
        </button>
      </div>
      <p className="fine">
        사진은 내 여행 보관함에 비공개로 저장합니다. 초안 만들기를 누를 때만
        사진을 NAVER Cloud로 전송하며, AI 키가 없으면 사진 저장만 가능합니다.
      </p>
      {status && (
        <p className="tool-result" role="status">
          {status}
        </p>
      )}
      <ErrorText text={error} />
      {draft && (
        <div className="tool-result">
          <p>{draft}</p>
          <button
            type="button"
            className="secondary"
            onClick={() => onDraft(draft)}
          >
            이 초안을 메모에 넣기
          </button>
          <p className="fine">
            기존 메모를 초안으로 바꿔요. 수정한 뒤 ‘방문 기록 저장’을 눌러
            확정해 주세요.
          </p>
        </div>
      )}
    </section>
  );
}
