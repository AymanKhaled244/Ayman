/** Fehlerliste im Ergebnis: Jede markierte Stelle hat die Knöpfe zum Vergleichen. */
import { act, createElement, type ComponentProps } from 'react';
import { createRoot, type Root } from 'test-renderer';

import type { Mistake } from '@/state/recitationSession';

import { ResultSummary } from '../ResultSummary';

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
const props = {
  startVerse: 1, nextVerse: 1, onAgain: jest.fn(), onContinue: jest.fn(), onRestart: jest.fn(),
  onPlayWord: jest.fn(), onPlayOwn: jest.fn(), onStopOwn: jest.fn(),
};
const render = (mistakes: Mistake[], more: Partial<ComponentProps<typeof ResultSummary>> = {}) =>
  act(async () =>
    root.render(
      createElement(ResultSummary, {
        ...props,
        summary: { correct: 5, recited: 5 + mistakes.length, mistakes, unsure: [{ verse: 9, wordIndex: 0, expected: 'w90', clip }], unheard: 0 },
        ...more,
      }),
    ),
  );
/** Alle Knöpfe, deren vorgelesener Text so beginnt. */
const buttons = (start: string) =>
  root.container.queryAll((n) => n.props.accessibilityRole === 'button' && String(n.props.accessibilityLabel ?? '').startsWith(start));
const press = (n: ReturnType<typeof buttons>[number]) => act(async () => n.props.onClick({ stopPropagation() {} }));

/** Zeichnen und die Stellen aufklappen. */
const show = async (...args: Parameters<typeof render>) => {
  await render(...args);
  const [places] = root.container.queryAll((n) => n.props.accessibilityRole === 'button' && /^\d+ Stelle/.test(String(n.props.accessibilityLabel ?? '')));
  if (places) await press(places);
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  root = createRoot();
});
afterEach(() => act(async () => root.unmount()));

it('zeigt zuerst nur das Ergebnis, damit die Seite sichtbar bleibt', async () => {
  await render([mistake('wrong', 1, 0)]);
  expect(buttons('Deine Stelle')).toHaveLength(0);
  expect(buttons('2 Stellen')).toHaveLength(1);
});

it('falsch, Vokal, ausgelassen und nicht sicher: eigene Stelle und richtige Aussprache nebeneinander', async () => {
  await show([mistake('wrong', 1, 0), mistake('vowel', 1, 2), mistake('missing', 2, 1)]);
  expect(buttons('Deine Stelle')).toHaveLength(4);
  expect(buttons('Richtige Aussprache')).toHaveLength(4);
  await press(buttons('Deine Stelle')[1]);
  expect(props.onPlayOwn).toHaveBeenCalledWith(clip, '1:2');
  await press(buttons('Richtige Aussprache')[3]);
  expect(props.onPlayWord).toHaveBeenCalledWith(9, 0);
});

it('klingt die eigene Stelle gerade, hält derselbe Knopf an', async () => {
  await show([mistake('wrong', 1, 0)], { ownKey: '1:0' });
  await press(buttons('Stopp')[0]);
  expect(props.onStopOwn).toHaveBeenCalled();
  expect(props.onPlayOwn).not.toHaveBeenCalled();
});

it('ganzer Vers ausgelassen: nur die eigene Stelle; ohne Aufnahme nur die richtige Aussprache', async () => {
  await show([mistake('verse', 3, 0)]);
  expect(buttons('Richtige Aussprache')).toHaveLength(1);
  await show([mistake('wrong', 1, 0)], { onPlayOwn: undefined });
  expect(buttons('Deine Stelle')).toHaveLength(0);
  expect(buttons('Richtige Aussprache')).toHaveLength(2);
});
