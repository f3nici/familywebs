import { describe, expect, test } from 'vitest';
import { formatDate, getAge, parseDate } from '../../src/lib/dates.js';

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
