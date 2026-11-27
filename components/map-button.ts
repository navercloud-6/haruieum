import type { KeyboardEvent } from 'react';

// SVG의 path와 g는 HTML button을 자식으로 둘 수 없어 키보드 조작도 직접 처리한다.
export function mapButton(pressed: boolean, select: () => void) {
  return {
    role: 'button',
    tabIndex: 0,
    'aria-pressed': pressed,
    onClick: select,
    onKeyDown(event: KeyboardEvent<SVGElement>) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        select();
      }
    },
  };
}
