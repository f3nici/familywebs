import { describe, expect, test } from 'vitest';
import { LIMITS, cleanPerson, cleanTreeName, findSameFamily, findSamePerson } from '../../src/lib/validate.js';
import { getInitials } from '../../src/lib/people.js';

describe('cleanPerson', () => {
    test('trims names and refuses an empty or all-space first name', () => {
        expect(cleanPerson({ name: '   ', surname: 'Hale' }).error).toBe('Enter a first name.');
        expect(cleanPerson({ name: '', surname: 'Hale' }).error).toBe('Enter a first name.');
        expect(cleanPerson({ name: '  Rose ', surname: ' Hale  ' }).person).toMatchObject({
            name: 'Rose',
            surname: 'Hale',
        });
    });

    test('a surname is needed only when asked for', () => {
        expect(cleanPerson({ name: 'Rose', surname: ' ' }, { requireSurname: true }).error).toBe('Enter a surname.');
        expect(cleanPerson({ name: 'Rose', surname: ' ' }).person.surname).toBe('');
    });

    test('emoji and Arabic names save as typed', () => {
        expect(cleanPerson({ name: '🌸 Rose', surname: 'محمد' }).person).toMatchObject({
            name: '🌸 Rose',
            surname: 'محمد',
        });
    });

    test('every text field has a length limit with a plain message', () => {
        expect(cleanPerson({ name: 'a'.repeat(LIMITS.name) }).person).toBeTruthy();
        expect(cleanPerson({ name: 'a'.repeat(LIMITS.name + 1) }).error).toBe(
            'First name is too long. Use at most 200 characters.',
        );
        expect(cleanPerson({ name: 'Rose', surname: 'b'.repeat(201) }).error).toMatch(/^Surname is too long/);
        expect(cleanPerson({ name: 'Rose', maidenName: 'c'.repeat(201) }).error).toMatch(/^Maiden name is too long/);
        expect(cleanPerson({ name: 'Rose', information: 'x'.repeat(LIMITS.information + 1) }).error).toBe(
            'Notes are too long. Use at most 50,000 characters.',
        );
    });

    test('a 5,000 word note fits, keeping its spacing', () => {
        const note = '  Line one\n\n' + 'word '.repeat(5000);
        expect(cleanPerson({ name: 'Rose', information: note }).person.information).toBe(note);
        expect(cleanPerson({ name: 'Rose', information: '   \n ' }).person.information).toBe('');
    });
});

test('cleanTreeName trims, refuses empty and caps the length', () => {
    expect(cleanTreeName('  Hale Family ')).toEqual({ name: 'Hale Family' });
    expect(cleanTreeName('   ').error).toBe('Enter a name for the tree.');
    expect(cleanTreeName('x'.repeat(101)).error).toMatch(/too long/);
});

describe('duplicates', () => {
    const born = date => [{ type: '$_BIRTH', dateStart: date }];
    const people = { 1: { name: 'Rose ', surname: 'HALE', events: born('1986-12-05') } };

    test('the same name and birth date, in any case or spacing, is found', () => {
        expect(findSamePerson(people, { name: 'rose', surname: ' hale', events: born('1986-12-05') })).toBe('1');
        expect(findSamePerson(people, { name: 'Rose', surname: 'Hale', events: born('1990-01-01') })).toBeNull();
        expect(findSamePerson(people, { name: 'Rosa', surname: 'Hale', events: born('1986-12-05') })).toBeNull();
    });

    test('the same partners, in either order, are found', () => {
        const mariages = [
            ['1', '2', '3'],
            ['4', null],
        ];
        expect(findSameFamily(mariages, '1', '2')).toBe(0);
        expect(findSameFamily(mariages, '2', '1')).toBe(0);
        expect(findSameFamily(mariages, '4', null)).toBe(1);
        expect(findSameFamily(mariages, '4', '')).toBe(1);
        expect(findSameFamily(mariages, '1', '4')).toBe(-1);
        expect(findSameFamily(mariages, '1', '2', 0)).toBe(-1);
    });
});

describe('getInitials', () => {
    test('keeps emoji, flags and combined letters whole', () => {
        expect(getInitials('Ann Mary Smith')).toBe('AM');
        expect(getInitials('A 😀')).toBe('A😀');
        expect(getInitials('👨‍👩‍👧 Fam')).toBe('👨‍👩‍👧F');
        expect(getInitials('🇦🇺 Mate')).toBe('🇦🇺M');
        expect(getInitials('e\u0301mile')).toBe('E\u0301');
    });

    test('Arabic names and empty names', () => {
        expect(getInitials('محمد علي')).toBe('مع');
        expect(getInitials('   ')).toBe('?');
        expect(getInitials(undefined)).toBe('?');
    });
});
