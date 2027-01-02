/// <reference types="jest" />
import { createRequestLimit } from '../requestLimit';

describe('request limit', () => {
  it('allows a burst up to the limit, then again when the window has passed', () => {
    let t = 1000;
    const limit = createRequestLimit(3, 60_000, () => t);
    expect([limit.take(), limit.take(), limit.take(), limit.take()]).toEqual([true, true, true, false]);
    t += 59_999;
    expect(limit.take()).toBe(false);
    t += 1;
    expect(limit.take()).toBe(true);
  });

  it('keeps quiet as long as the service asks, but never longer than ten minutes', () => {
    let t = 0;
    const limit = createRequestLimit(100, 60_000, () => t);
    limit.pause(5);
    t = 4_999;
    expect(limit.take()).toBe(false);
    t = 5_000;
    expect(limit.take()).toBe(true);
    limit.pause(1e9);
    t += 10 * 60_000;
    expect(limit.take()).toBe(true);
    limit.pause(NaN);
    t += 29_000;
    expect(limit.take()).toBe(false);
    t += 1_000;
    expect(limit.take()).toBe(true);
  });

  it('recovers when the clock is set back', () => {
    let t = 1e12;
    const limit = createRequestLimit(1, 60_000, () => t);
    expect(limit.take()).toBe(true);
    limit.pause(60);
    t = 1e9;
    expect(limit.take()).toBe(true);
  });
});
