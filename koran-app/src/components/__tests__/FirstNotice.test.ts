/** Der Pflicht-Hinweis steht vor der ersten Nutzung der App, und erst „Verstanden“ öffnet sie. */
import { act, createElement } from 'react';
import { createRoot } from 'test-renderer';

import { FirstNotice } from '../FirstNotice';
import { NOTICE_AR, NOTICE_DE } from '../TeacherNotice';

jest.mock('@/theme', () => {
  const tokens = jest.requireActual<typeof import('@/theme/tokens')>('@/theme/tokens');
  const any = new Proxy({}, { get: () => '#000' });
  return { useTheme: () => ({ ...tokens, quran: { fontFamily: tokens.QURAN_FONT }, colors: any, shadow: any, scheme: 'light' }) };
});
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('../Button', () => ({ Button: 'Button' }));
jest.mock('../Card', () => ({ Card: 'Card' }));

test('zeigt beide Sprachen und meldet „Verstanden“', async () => {
  const onDone = jest.fn();
  const root = createRoot();
  await act(async () => root.render(createElement(FirstNotice, { onDone })));
  const texts = root.container.queryAll((node) => node.type === 'Text').map((node) => node.children.join(''));
  expect(texts).toEqual(expect.arrayContaining([NOTICE_DE, NOTICE_AR]));
  const [button] = root.container.queryAll((node) => node.type === 'Button');
  expect(button.props.label).toBe('Verstanden');
  button.props.onPress();
  expect(onDone).toHaveBeenCalledTimes(1);
});
