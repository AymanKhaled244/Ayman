/** Pflicht-Hinweis der Quran Muaalem License 1.1: Wortlaut, Größe und Leserichtung dürfen sich nicht aus Versehen ändern. */
import { act, createElement } from 'react';
import { StyleSheet } from 'react-native';
import { createRoot } from 'test-renderer';

import { type as textSizes } from '@/theme/tokens';

import { NOTICE_AR, NOTICE_DE, TeacherNotice } from '../TeacherNotice';

jest.mock('@/theme', () => {
  const { fonts, QURAN_FONT, type } = jest.requireActual<typeof import('@/theme/tokens')>('@/theme/tokens');
  return { useTheme: () => ({ type, fonts, quran: { fontFamily: QURAN_FONT }, colors: { ink: '#000' }, space: { sm: 12 } }) };
});

test('beide Sprachen ganz, in normaler Textgröße, Arabisch von rechts nach links und vorlesbar', async () => {
  const root = createRoot();
  await act(async () => root.render(createElement(TeacherNotice)));
  const [german, arabic] = root.container.queryAll((node) => node.type === 'Text');
  expect(german.children).toEqual([NOTICE_DE]);
  expect(arabic.children).toEqual([NOTICE_AR]);
  expect(arabic.props.accessibilityLabel).toBe(NOTICE_AR);
  for (const { props } of [german, arabic]) {
    expect(StyleSheet.flatten(props.style).fontSize).toBeGreaterThanOrEqual(textSizes.body.fontSize);
    expect(props.maxFontSizeMultiplier).toBeUndefined();
  }
  expect(StyleSheet.flatten(arabic.props.style).writingDirection).toBe('rtl');
});

test('die vier Pflicht-Aussagen stehen darin', () => {
  for (const part of ['künstlicher Intelligenz', 'ausschließlich als Unterstützung', 'keinen fachkundigen, autorisierten Lehrer', 'mündliche Überlieferung (Mushafahah)']) {
    expect(NOTICE_DE).toContain(part);
  }
});
