import { useEffect, useLayoutEffect, useRef, type ReactElement } from 'react';
import { FlatList, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { PAGE_COUNT } from '@/quran/pages';

export interface PagePagerProps {
  /** Aufgeschlagene Seite (1 bis 604) */
  page: number;
  /** Selbst geblättert */
  onTurn: (page: number) => void;
  renderPage: (page: number) => ReactElement;
  width: number;
  enabled: boolean;
}

const PAGES: readonly number[] = Array.from({ length: PAGE_COUNT }, (_, i) => i + 1);

/** Blättern im Mushaf: wie im Buch liegt die nächste Seite links. Im Browser: `PagePager.web.tsx`. */
export function PagePager({ page, onTurn, renderPage, width, enabled }: PagePagerProps) {
  const list = useRef<FlatList<number>>(null);
  /** Seite, die zu sehen ist oder gleich zu sehen sein wird */
  const shown = useRef(page);
  /** Die App blättert gerade selbst dorthin; was dabei vorbeizieht, zählt nicht. */
  const heading = useRef<number | null>(null);
  const turn = useRef(onTurn);
  useLayoutEffect(() => {
    turn.current = onTurn;
  });

  useEffect(() => {
    if (shown.current === page) return;
    // Nur zur Nachbarseite wird geblättert. Ein weiter Sprung liefe sichtbar durch alle Seiten dazwischen.
    const near = Math.abs(shown.current - page) === 1;
    shown.current = page;
    heading.current = page;
    list.current?.scrollToIndex({ index: page - 1, animated: near });
  }, [page]);

  const onScroll = ({ nativeEvent: { contentOffset } }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const at = contentOffset.x / width;
    const next = Math.round(at) + 1;
    if (Math.abs(at + 1 - next) * width > 2) return; // noch unterwegs
    if (heading.current !== null) {
      if (next === heading.current) heading.current = null;
      return;
    }
    if (next === shown.current || next < 1 || next > PAGE_COUNT) return;
    shown.current = next;
    turn.current(next);
  };

  return (
    <FlatList
      ref={list}
      data={PAGES}
      keyExtractor={String}
      renderItem={({ item }) => renderPage(item)}
      extraData={renderPage}
      horizontal
      pagingEnabled
      inverted
      scrollEnabled={enabled}
      showsHorizontalScrollIndicator={false}
      initialScrollIndex={page - 1}
      getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
      onScroll={onScroll}
      onScrollBeginDrag={() => {
        heading.current = null;
      }}
      scrollEventThrottle={16}
      initialNumToRender={1}
      maxToRenderPerBatch={1}
      windowSize={3}
    />
  );
}
