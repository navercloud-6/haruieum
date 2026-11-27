import assert from 'node:assert/strict';
import test from 'node:test';
import { captionSource } from '../components/narration-audio';
import { placeNarration } from '../lib/modules/catalog/domain/catalog';

test('장소 안내 자막은 합성 원고의 주소와 고지를 포함하고 WebVTT 구문을 이스케이프한다', () => {
  const script = placeNarration({
    name: '공원 & 정원',
    description: '<산책>\n\n길 --> 호수',
    address: '수원시',
  });
  const source = captionSource(script, 65.5);
  assert.ok(source);
  const vtt = decodeURIComponent(source.slice(source.indexOf(',') + 1));
  assert.match(vtt, /^WEBVTT\n\n00:00:00\.000 --> 00:01:05\.500\n/);
  assert.match(
    vtt,
    /공원 &amp; 정원\. &lt;산책&gt; 길 --&gt; 호수 주소: 수원시/,
  );
  assert.match(vtt, /검토 전 관광 자료/);
});

test('음성 재생 시간이 확정되기 전에는 자막 URL을 만들지 않는다', () => {
  for (const duration of [0, Number.NaN, Infinity]) {
    assert.equal(captionSource('안내', duration), undefined);
  }
});
