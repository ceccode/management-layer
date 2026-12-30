import { describe, expect, it } from 'vitest';
import { historyBefore, lookbackDaysSince, type PastEdition } from '../src/report/history.js';
import { composeContext } from '../src/rag/buildRag.js';

describe('lookbackDaysSince', () => {
  const now = new Date('2026-12-15T03:14:00.000Z');

  it('reaches back to where the previous edition stopped', () => {
    expect(lookbackDaysSince('2026-12-07T15:14:00.000Z', now, 7)).toBe(7.5);
  });

  it('never looks back less than the configured days', () => {
    expect(lookbackDaysSince('2026-12-14T03:14:00.000Z', now, 7)).toBe(7);
  });

  it('keeps to the configured days when the previous edition is too far back', () => {
    expect(lookbackDaysSince('2026-11-20T00:00:00.000Z', now, 7)).toBe(7);
  });

  it('keeps to the configured days when there is no previous edition to go by', () => {
    expect(lookbackDaysSince(undefined, now, 7)).toBe(7);
    expect(lookbackDaysSince('not a date', now, 7)).toBe(7);
    expect(lookbackDaysSince('2026-12-20T00:00:00.000Z', now, 7)).toBe(7);
  });
});

describe('historyBefore', () => {
  const editions: PastEdition[] = [
    { date: '2026-12-07', collectedUntil: '2026-12-07T17:00:00.000Z', urls: ['https://a.example/1'] },
    { date: '2026-11-30', urls: ['https://a.example/0'] },
    { date: '2026-12-15', collectedUntil: '2026-12-15T03:14:00.000Z', urls: ['https://a.example/2'] },
  ];

  it('takes the end of the window from the latest edition before the date', () => {
    expect(historyBefore(editions, '2026-12-15').collectedUntil).toBe('2026-12-07T17:00:00.000Z');
  });

  it('lists what the editions before the date published', () => {
    expect([...historyBefore(editions, '2026-12-15').publishedUrls].sort()).toEqual([
      'https://a.example/0',
      'https://a.example/1',
    ]);
  });

  it('is empty before the first edition', () => {
    expect(historyBefore(editions, '2026-11-30')).toEqual({ collectedUntil: undefined, publishedUrls: new Set() });
  });
});

describe('composeContext', () => {
  const week = (date: string, words: number) => ({ date, sections: Array(words).fill('parola').join(' ') });

  it('carries every week that fits the budget', () => {
    const context = composeContext([week('2026-12-21', 10), week('2026-12-15', 10)], 100);

    expect(context).toContain('Settimana: 2026-12-21');
    expect(context).toContain('Settimana: 2026-12-15');
  });

  it('shortens the week that overflows the budget instead of dropping it and the ones after', () => {
    const context = composeContext([week('2026-12-21', 10), week('2026-12-15', 10)], 15);

    expect(context).toContain('Settimana: 2026-12-15');
    expect(context.match(/parola/g)).toHaveLength(15);
  });

  it('skips a week with no analysis', () => {
    expect(composeContext([{ date: '2026-12-21', sections: '' }], 100)).toBe('');
  });
});
