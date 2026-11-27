'use client';

import { useState } from 'react';

// 합성 음성에는 단어별 시각 정보가 없어 원고 전체를 한 구간으로 제공한다.
export function captionSource(script: string, duration: number) {
  if (!Number.isFinite(duration) || duration <= 0) return undefined;
  const end = new Date(Math.ceil(duration * 1000)).toISOString().slice(11, 23);
  const text = script
    .trim()
    .replace(/\s+/g, ' ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  const vtt = `WEBVTT\n\n00:00:00.000 --> ${end}\n${text}\n`;
  return `data:text/vtt;charset=utf-8,${encodeURIComponent(vtt)}`;
}

export function NarrationAudio({
  src,
  label,
  lang,
  script,
  autoPlay,
}: {
  src: string;
  label: string;
  lang: 'ko' | 'en';
  script: string;
  autoPlay?: boolean;
}) {
  const [duration, setDuration] = useState(0);
  const captions = captionSource(script, duration);
  return (
    <audio
      controls
      autoPlay={autoPlay}
      src={src}
      aria-label={label}
      onDurationChange={(event) => setDuration(event.currentTarget.duration)}
    >
      <track
        key={captions}
        kind="captions"
        src={captions}
        srcLang={lang}
        label={lang === 'ko' ? '한국어' : 'English'}
        default
      />
    </audio>
  );
}
