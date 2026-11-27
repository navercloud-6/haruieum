import assert from 'node:assert/strict';
import test from 'node:test';
import type { KeyboardEvent } from 'react';
import { mapButton } from '../components/map-button';

test('지도 도형은 클릭, Enter, Space만 선택으로 처리하고 기본 스크롤을 막는다', () => {
  let selected = 0;
  const button = mapButton(true, () => {
    selected++;
  });
  assert.equal(button.role, 'button');
  assert.equal(button.tabIndex, 0);
  assert.equal(button['aria-pressed'], true);
  button.onClick();
  assert.equal(selected, 1);
  for (const key of ['Enter', ' ', 'Tab']) {
    const event = new Event('keydown', { cancelable: true });
    Object.assign(event, { key });
    button.onKeyDown(event as unknown as KeyboardEvent<SVGElement>);
    assert.equal(event.defaultPrevented, key !== 'Tab');
  }
  assert.equal(selected, 3);
});
