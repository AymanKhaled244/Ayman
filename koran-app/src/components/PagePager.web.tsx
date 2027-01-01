import { useLayoutEffect, useRef, type ComponentRef } from 'react';
import { View } from 'react-native';

import { PAGE_COUNT } from '@/quran/pages';

import type { PagePagerProps } from './PagePager';

/** So weit muss der Finger waagerecht wandern */
const SWIPE = 45;

/**
 * Blättern im Browser: Es gibt immer nur die eine Seite, ein Wischen nach rechts schlägt die nächste auf. Eine Liste zum Scrollen
 * wie am Handy meldet in Safari nicht zuverlässig, welche Seite gerade zu sehen ist.
 */
export function PagePager({ page, onTurn, renderPage, width, enabled }: PagePagerProps) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const now = useRef({ page, onTurn, enabled });
  useLayoutEffect(() => {
    now.current = { page, onTurn, enabled };
  });

  useLayoutEffect(() => {
    const element = box.current as unknown as HTMLElement;
    let from: { x: number; y: number } | null = null;
    const start = (e: TouchEvent) => {
      from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    };
    const end = (e: TouchEvent) => {
      if (!from || !now.current.enabled) return;
      const dx = e.changedTouches[0].clientX - from.x;
      const dy = e.changedTouches[0].clientY - from.y;
      from = null;
      if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      e.preventDefault(); // sonst zählt das Wischen auch als Tipp auf ein Wort
      const next = now.current.page + (dx > 0 ? 1 : -1);
      if (next >= 1 && next <= PAGE_COUNT) now.current.onTurn(next);
    };
    element.addEventListener('touchstart', start, { passive: true });
    element.addEventListener('touchend', end, { passive: false });
    return () => {
      element.removeEventListener('touchstart', start);
      element.removeEventListener('touchend', end);
    };
  }, []);

  return (
    <View ref={box} style={{ width, flex: 1 }}>
      <View key={page} style={{ flex: 1 }}>
        {renderPage(page)}
      </View>
    </View>
  );
}
