import { BadRequestException } from '@nestjs/common';
import {
  DEFAULT_BUSINESS_TIMEZONE,
  startOfBusinessDay,
  endOfBusinessDay,
  toBusinessDayRange,
  formatBusinessDate,
  startOfBusinessWeek,
  startOfBusinessMonth,
  endOfBusinessMonth,
  startOfBusinessYear,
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

  describe('invalid calendar dates', () => {
    it.each([
      '2026-02-30',
      '2026-13-45',
      '2026-04-31',
      '2025-02-29',
      '2026-00-10',
      '2026-01-00',
      '2026-02-30T10:00:00.000Z',
      'not-a-date',
    ])('rejects invalid date "%s" with BadRequestException', (badDate) => {
      expect(() => startOfBusinessDay(badDate)).toThrow(BadRequestException);
      expect(() => endOfBusinessDay(badDate)).toThrow(BadRequestException);
      expect(() => toBusinessDayRange(badDate, undefined)).toThrow(
        BadRequestException,
      );
      expect(() => toBusinessDayRange(undefined, badDate)).toThrow(
        BadRequestException,
      );
    });
  });

  describe('DST nonexistent midnight (spring-forward at 00:00)', () => {
    it('advances to first valid instant for America/Sao_Paulo 2018-11-04', () => {
      const start = startOfBusinessDay('2018-11-04', 'America/Sao_Paulo');
      expect(start.toISOString()).toBe('2018-11-04T03:00:00.000Z');
      expect(formatBusinessDate(start, 'America/Sao_Paulo')).toBe('2018-11-04');
      // 1ms earlier must still be 2018-11-03 in America/Sao_Paulo
      expect(
        formatBusinessDate(new Date(start.getTime() - 1), 'America/Sao_Paulo'),
      ).toBe('2018-11-03');
    });

    it('advances to first valid instant for America/Havana 2026-03-08', () => {
      const start = startOfBusinessDay('2026-03-08', 'America/Havana');
      expect(start.toISOString()).toBe('2026-03-08T05:00:00.000Z');
      expect(formatBusinessDate(start, 'America/Havana')).toBe('2026-03-08');
      expect(
        formatBusinessDate(new Date(start.getTime() - 1), 'America/Havana'),
      ).toBe('2026-03-07');
    });
  });

  describe('business period helpers (week/month/year)', () => {
    it('formats business date in target timezone across UTC midnight', () => {
      // 2026-04-30 21:30 UTC is 2026-05-01 00:30 in Europe/Istanbul
      const instant = new Date('2026-04-30T21:30:00.000Z');
      expect(formatBusinessDate(instant, 'Europe/Istanbul')).toBe('2026-05-01');
      expect(formatBusinessDate(instant, 'UTC')).toBe('2026-04-30');
    });

    it('computes startOfBusinessWeek (Monday 00:00 in TZ)', () => {
      // 2026-05-03 is a Sunday; in Istanbul 2026-05-03T21:30Z is Monday 2026-05-04 00:30
      const sundayIstanbul = new Date('2026-05-03T12:00:00.000Z');
      expect(
        startOfBusinessWeek(sundayIstanbul, 'Europe/Istanbul').toISOString(),
      ).toBe('2026-04-26T21:00:00.000Z'); // Monday 2026-04-27 00:00 +03

      const earlyMondayIstanbul = new Date('2026-05-03T21:30:00.000Z');
      expect(
        startOfBusinessWeek(
          earlyMondayIstanbul,
          'Europe/Istanbul',
        ).toISOString(),
      ).toBe('2026-05-03T21:00:00.000Z'); // Monday 2026-05-04 00:00 +03
    });

    it('computes startOfBusinessMonth and endOfBusinessMonth in TZ', () => {
      // 2026-04-30T21:30Z is May 1 00:30 in Europe/Istanbul
      const instant = new Date('2026-04-30T21:30:00.000Z');
      expect(
        startOfBusinessMonth(instant, 'Europe/Istanbul').toISOString(),
      ).toBe('2026-04-30T21:00:00.000Z');
      expect(endOfBusinessMonth(instant, 'Europe/Istanbul').toISOString()).toBe(
        '2026-05-31T20:59:59.999Z',
      );

      // In UTC, the same instant is still April
      expect(startOfBusinessMonth(instant, 'UTC').toISOString()).toBe(
        '2026-04-01T00:00:00.000Z',
      );
      expect(endOfBusinessMonth(instant, 'UTC').toISOString()).toBe(
        '2026-04-30T23:59:59.999Z',
      );
    });

    it('computes startOfBusinessYear in TZ across New Year UTC boundary', () => {
      // 2025-12-31T22:00Z is 2026-01-01 01:00 in Europe/Istanbul
      const instant = new Date('2025-12-31T22:00:00.000Z');
      expect(
        startOfBusinessYear(instant, 'Europe/Istanbul').toISOString(),
      ).toBe('2025-12-31T21:00:00.000Z');
      expect(startOfBusinessYear(instant, 'UTC').toISOString()).toBe(
        '2025-01-01T00:00:00.000Z',
      );
    });
  });
});
