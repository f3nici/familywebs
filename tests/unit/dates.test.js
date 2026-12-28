import { describe, expect, test } from 'vitest';
import { APP_TIME_ZONE, dateInZone, formatDate, getAge, parseDate } from '../../src/lib/dates.js';

describe('formatDate', () => {
    test('shows the calendar date written, whatever the time zone', () => {
        expect(formatDate('1984-03-07')).toBe('7 Mar 1984');
        expect(formatDate('2000-12-31')).toBe('31 Dec 2000');
    });

    test('a FamilyBushes year-only date shows just the year', () => {
        expect(formatDate('1901-01-01')).toBe('1901');
        expect(formatDate('1901')).toBe('1901');
    });

    test('month style leaves the day out', () => {
        expect(formatDate('1984-03-07', 'month')).toBe('Mar 1984');
        expect(formatDate('1984-03')).toBe('Mar 1984');
    });

    test('empty and odd values', () => {
        expect(formatDate('')).toBe('');
        expect(formatDate(undefined)).toBe('');
        expect(formatDate('about 1900')).toBe('about 1900');
        expect(formatDate('1984-13-01')).toBe('1984-13-01');
    });

    test('a timestamp keeps its calendar date', () => {
        expect(formatDate('1984-03-07T23:30:00Z')).toBe('7 Mar 1984');
    });
});

describe('getAge', () => {
    const today = new Date(2026, 11, 15); // 15 Dec 2026, local time

    test('counts whole years, birthday not reached yet', () => {
        expect(getAge('1980-12-16', null, today)).toBe(45);
        expect(getAge('1980-12-15', null, today)).toBe(46);
    });

    test('age at death', () => {
        expect(getAge('1900-06-10', '1950-06-09')).toBe(49);
        expect(getAge('1900-06-10', '1950-06-10')).toBe(50);
    });

    test('year-only dates give the difference in years', () => {
        expect(getAge('1900-01-01', '1950-06-09')).toBe(50);
    });

    test('nonsense gives null', () => {
        expect(getAge('', null, today)).toBeNull();
        expect(getAge('2030-01-02', null, today)).toBeNull();
        expect(getAge('garbage', null, today)).toBeNull();
    });
});

test('parseDate rejects text that is not a date', () => {
    expect(parseDate('hello')).toBeNull();
    expect(parseDate(42)).toBeNull();
});

describe('time zone', () => {
    test('the app zone is Australia/Perth unless VITE_TZ sets another', () => {
        expect(APP_TIME_ZONE).toBe(import.meta.env.VITE_TZ || 'Australia/Perth');
    });

    test('today is the date in Perth, not the browser, near midnight', () => {
        // 16:30 UTC on 14 Dec is 00:30 on 15 Dec in Perth (UTC+8).
        expect(dateInZone(new Date('2026-12-14T16:30:00Z'), 'Australia/Perth')).toEqual({
            year: 2026,
            month: 12,
            day: 15,
        });
        expect(dateInZone(new Date('2026-12-14T15:59:00Z'), 'Australia/Perth')).toEqual({
            year: 2026,
            month: 12,
            day: 14,
        });
        expect(getAge('1980-12-15', null, new Date('2026-12-14T16:30:00Z'), 'Australia/Perth')).toBe(46);
        expect(getAge('1980-12-15', null, new Date('2026-12-14T15:30:00Z'), 'Australia/Perth')).toBe(45);
    });

    test('month and year ends roll over in the app zone', () => {
        expect(dateInZone(new Date('2026-11-30T16:00:00Z'), 'Australia/Perth')).toEqual({
            year: 2026,
            month: 12,
            day: 1,
        });
        expect(dateInZone(new Date('2026-12-31T16:00:00Z'), 'Australia/Perth')).toEqual({
            year: 2027,
            month: 1,
            day: 1,
        });
        expect(getAge('2000-12-01', null, new Date('2026-11-30T16:00:00Z'), 'Australia/Perth')).toBe(26);
    });

    test('dates of birth and death show as written, near midnight and month ends', () => {
        expect(formatDate('1950-01-31')).toBe('31 Jan 1950');
        expect(formatDate('2024-02-29')).toBe('29 Feb 2024');
        expect(formatDate('1999-12-31T23:59:59+08:00')).toBe('31 Dec 1999');
        expect(formatDate('2000-03-01T00:00:00Z')).toBe('1 Mar 2000');
    });
});
