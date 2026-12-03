import {
  DEFAULT_BUSINESS_TIMEZONE,
  startOfBusinessDay,
  endOfBusinessDay,
  toBusinessDayRange,
} from './date-range.util';

describe('date-range.util', () => {
  describe('Europe/Istanbul (UTC+3) calendar days', () => {
    it('computes start and end of a 30-day month without leaking next month', () => {
      const range = toBusinessDayRange('2026-04-01', '2026-04-30');

      expect(range.gte?.toISOString()).toBe('2026-03-31T21:00:00.000Z');
      expect(range.lte?.toISOString()).toBe('2026-04-30T20:59:59.999Z');

      // First millisecond of May 1 in Europe/Istanbul must fall outside April range
      const may1StartIstanbul = new Date('2026-04-30T21:00:00.000Z');
      expect(may1StartIstanbul.getTime()).toBeGreaterThan(range.lte!.getTime());
    });

    it('handles leap-year February boundaries', () => {
      const range = toBusinessDayRange(
        '2024-02-01',
        '2024-02-29',
        DEFAULT_BUSINESS_TIMEZONE,
      );

      expect(range.gte?.toISOString()).toBe('2024-01-31T21:00:00.000Z');
      expect(range.lte?.toISOString()).toBe('2024-02-29T20:59:59.999Z');
    });

    it('handles year boundaries', () => {
      const range = toBusinessDayRange('2026-12-01', '2026-12-31');

      expect(range.gte?.toISOString()).toBe('2026-11-30T21:00:00.000Z');
      expect(range.lte?.toISOString()).toBe('2026-12-31T20:59:59.999Z');
    });

    it('handles single-day Z-report range', () => {
      const range = toBusinessDayRange('2026-05-15', '2026-05-15');

      expect(range.gte?.toISOString()).toBe('2026-05-14T21:00:00.000Z');
      expect(range.lte?.toISOString()).toBe('2026-05-15T20:59:59.999Z');
    });
  });

  describe('other timezones (negative offsets and DST)', () => {
    it('handles negative offset in America/New_York (EDT, UTC-4)', () => {
      const range = toBusinessDayRange(
        '2026-04-01',
        '2026-04-30',
        'America/New_York',
      );

      expect(range.gte?.toISOString()).toBe('2026-04-01T04:00:00.000Z');
      expect(range.lte?.toISOString()).toBe('2026-05-01T03:59:59.999Z');
    });

    it('handles negative offset in America/New_York (EST, UTC-5)', () => {
      const range = toBusinessDayRange(
        '2026-01-01',
        '2026-01-31',
        'America/New_York',
      );

      expect(range.gte?.toISOString()).toBe('2026-01-01T05:00:00.000Z');
      expect(range.lte?.toISOString()).toBe('2026-02-01T04:59:59.999Z');
    });

    it('handles UTC timezone directly', () => {
      const range = toBusinessDayRange('2026-04-01', '2026-04-30', 'UTC');

      expect(range.gte?.toISOString()).toBe('2026-04-01T00:00:00.000Z');
      expect(range.lte?.toISOString()).toBe('2026-04-30T23:59:59.999Z');
    });
  });

  describe('ISO timestamp passthrough (no clamping)', () => {
    it('preserves full UTC ISO timestamps as-is', () => {
      const startIso = '2026-04-01T08:15:30.250Z';
      const endIso = '2026-04-30T20:59:59.999Z';

      expect(startOfBusinessDay(startIso).toISOString()).toBe(startIso);
      expect(endOfBusinessDay(endIso).toISOString()).toBe(endIso);

      const range = toBusinessDayRange(startIso, endIso);
      expect(range.gte?.toISOString()).toBe(startIso);
      expect(range.lte?.toISOString()).toBe(endIso);
    });

    it('preserves offset ISO timestamps without clamping to UTC end of day', () => {
      const isoWithOffset = '2026-04-30T15:30:00.000+03:00';
      expect(endOfBusinessDay(isoWithOffset).toISOString()).toBe(
        '2026-04-30T12:30:00.000Z',
      );
    });
  });

  describe('partial ranges', () => {
    it('omits undefined bounds', () => {
      const startOnly = toBusinessDayRange('2026-04-01', undefined);
      expect(startOnly.gte?.toISOString()).toBe('2026-03-31T21:00:00.000Z');
      expect('lte' in startOnly).toBe(false);

      const endOnly = toBusinessDayRange(undefined, '2026-04-30');
      expect('gte' in endOnly).toBe(false);
      expect(endOnly.lte?.toISOString()).toBe('2026-04-30T20:59:59.999Z');

      const empty = toBusinessDayRange(undefined, undefined);
      expect(empty).toEqual({});
    });
  });
});
