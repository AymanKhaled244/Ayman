/** Fehlerliste nach dem Rezitieren: Jede Stelle hat die Knöpfe zum Vergleichen, ein Knopf schließt sie. */
import { act, createElement, type ComponentProps } from 'react';
import { createRoot, type Root } from 'test-renderer';

import type { Mistake } from '@/state/recitationSession';

import { ReviewSheet } from '../ReviewSheet';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/state/settings', () => {
  const { DEFAULT_SETTINGS } = jest.requireActual('@/state/settingsLogic');
  return { useSettings: () => ({ settings: DEFAULT_SETTINGS }) };
});

const clip = { startMs: 1000, endMs: 3000 };
const mistake = (kind: Mistake['kind'], verse: number, wordIndex: number, withClip = true): Mistake => ({
  kind, verse, wordIndex, expected: `w${verse}${wordIndex}`, ...(withClip ? { clip } : null),
});

let root: Root;
const props = { onClose: jest.fn(), onPlayWord: jest.fn(), onPlayOwn: jest.fn(), onStopOwn: jest.fn(), soundingKey: null, ownKey: null };
const show = (mistakes: Mistake[], more: Partial<ComponentProps<typeof ReviewSheet>> = {}) =>
  act(async () => root.render(createElement(ReviewSheet, { ...props, mistakes, ...more })));
/** Alle Knöpfe, deren vorgelesener Text so beginnt. */
const buttons = (start: string) =>
  root.container.queryAll((n) => n.props.accessibilityRole === 'button' && String(n.props.accessibilityLabel ?? '').startsWith(start));
const press = (n: ReturnType<typeof buttons>[number]) => act(async () => n.props.onClick({ stopPropagation() {} }));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  root = createRoot();
});
afterEach(() => act(async () => root.unmount()));

it('zeigt sofort jede Stelle mit „Du“ und „Richtig“', async () => {
  await show([mistake('wrong', 1, 0), mistake('vowel', 1, 2), mistake('missing', 2, 1), mistake('stuck', 2, 3)]);
  expect(buttons('Deine Stelle')).toHaveLength(4);
  expect(buttons('Richtige Aussprache')).toHaveLength(4);
  await press(buttons('Deine Stelle')[1]);
  expect(props.onPlayOwn).toHaveBeenCalledWith(clip, '1:2');
  await press(buttons('Richtige Aussprache')[3]);
  expect(props.onPlayWord).toHaveBeenCalledWith(2, 3);
});

it('ein Tipp auf „Fertig“ schließt sie, mehr Knöpfe gibt es nicht', async () => {
  await show([mistake('wrong', 1, 0, false)], { onPlayOwn: undefined });
  expect(buttons('')).toHaveLength(2); // Fertig, Richtig
  await press(buttons('Fertig')[0]);
  expect(props.onClose).toHaveBeenCalled();
});

it('klingt die eigene Stelle gerade, hält derselbe Knopf an', async () => {
  await show([mistake('wrong', 1, 0)], { ownKey: '1:0' });
  await press(buttons('Stopp')[0]);
  expect(props.onStopOwn).toHaveBeenCalled();
  expect(props.onPlayOwn).not.toHaveBeenCalled();
});

it('ganzer Vers ausgelassen: nur die eigene Stelle', async () => {
  await show([mistake('verse', 3, 0)]);
  expect(buttons('Deine Stelle')).toHaveLength(1);
  expect(buttons('Richtige Aussprache')).toHaveLength(0);
});
