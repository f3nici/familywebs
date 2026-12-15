import { describe, expect, test } from 'vitest';
import { strToU8, zipSync, unzipSync, strFromU8 } from 'fflate';
import {
    TreeFormatError, createEmptyTree, fileNameFor, nextPersonId, normalizeTree, parseTreeJson, serializeTree, uuid,
} from '../../src/lib/tree.js';
import { readFbft, toFbftTree, writeFbft } from '../../src/lib/fbft.js';

const base = () => ({
    id: 'abc',
    name: 'Test',
    people: {
        1: { name: 'A', surname: 'X', gender: 'MALE' },
        2: { name: 'B', surname: 'X', gender: 'FEMALE', maidenName: 'Y' },
        3: { name: 'C', surname: 'X' },
    },
    mariages: [['1', '2', '3']],
});

describe('nextPersonId', () => {
    test('one more than the highest number', () => {
        expect(nextPersonId({ 1: {}, 7: {}, 3: {} })).toBe('8');
        expect(nextPersonId({})).toBe('1');
    });
    test('ignores ids that are not numbers instead of producing NaN', () => {
        expect(nextPersonId({ abc: {}, 'p-2': {} })).toBe('1');
        expect(nextPersonId({ abc: {}, 4: {} })).toBe('5');
    });
});

test('uuid looks like a version 4 UUID', () => {
    expect(uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

describe('normalizeTree', () => {
    test('rejects things that are not trees, with a readable reason', () => {
        expect(() => normalizeTree(null)).toThrow(TreeFormatError);
        expect(() => normalizeTree([])).toThrow(TreeFormatError);
        expect(() => normalizeTree({ name: 'x' })).toThrow(/no "people"/);
        expect(() => normalizeTree({ people: [] })).toThrow(/array/);
        expect(() => normalizeTree({ people: {}, mariages: {} })).toThrow(/not a list/);
        expect(() => parseTreeJson('{oops')).toThrow(/not valid JSON/);
    });

    test('keeps a good tree as it is, unknown fields included', () => {
        const input = { ...base(), credits: 'me', category: 'family', custom: { a: 1 }, homePerson: '1' };
        input.people[1].attributes = { Job: 'Baker' };
        const tree = normalizeTree(input);
        expect(tree.people).toEqual(input.people);
        expect(tree.mariages).toEqual(input.mariages);
        expect(tree.custom).toEqual({ a: 1 });
        expect(tree.credits).toBe('me');
        expect(tree.homePerson).toBe('1');
    });

    test('repairs broken references without dropping real links', () => {
        const tree = normalizeTree({
            ...base(),
            homePerson: '42',
            mariages: [
                ['1', '2', '3', '99'], // 99 is nobody
                ['1', '98'], // partner who is nobody becomes null
                ['97', '96'], // nobody left: dropped
                'junk',
                ['2', null, '3', '3'], // a second family for 3 is kept, listed once
            ],
        });
        expect(tree.mariages).toEqual([['1', '2', '3'], ['1', null], ['2', null, '3']]);
        expect(tree.homePerson).toBeNull();
    });

    test('numeric ids in families become strings', () => {
        const tree = normalizeTree({ ...base(), mariages: [[1, 2, 3]] });
        expect(tree.mariages).toEqual([['1', '2', '3']]);
    });

    test('old index-based layout ids follow their family', () => {
        const tree = normalizeTree({
            ...base(),
            mariages: [['5', '6'], ['1', '2', '3']], // the first is dropped
            viewState: {
                nodes: [{ id: '1', x: 1, y: 2 }, { id: 'marriage-1', x: 3, y: 4 }],
                generationalView: { marriageNodePositions: [{ id: 'marriage-1', x: 5, y: 6 }] },
            },
        });
        expect(tree.viewState.nodes).toEqual([{ id: '1', x: 1, y: 2 }, { id: 'marriage-1-2', x: 3, y: 4 }]);
        expect(tree.viewState.generationalView.marriageNodePositions[0].id).toBe('marriage-1-2');
    });
});

describe('serializeTree', () => {
    test('keeps every field, adds what FamilyBushes requires, does not touch the original', () => {
        const tree = normalizeTree({ ...base(), events: ['$_BIRTH'] });
        tree.people[1].photos = [1, 'https://example.test/a.jpg'];
        tree.people[1].surnameAssumed = 'Z';
        const before = structuredClone(tree);
        const out = serializeTree(tree, { nodes: [{ id: '1', x: 0, y: 0 }] });
        expect(tree).toEqual(before);
        expect(out.schema).toMatch(/familybushes\.com/);
        expect(out.credits).toBe('');
        expect(out.events).toEqual(['$_BIRTH']);
        expect(out.attributes).toEqual([]);
        expect(out.people[1].photos).toEqual([1, 'https://example.test/a.jpg']);
        expect(out.people[1].surnameAssumed).toBe('Z');
        expect(out.people[2].surnameAssumed).toBe('Y');
        expect(out.people[2].maidenName).toBe('Y');
        expect(out.viewState.nodes).toHaveLength(1);
        expect(normalizeTree(JSON.parse(JSON.stringify(out))).people).toEqual(out.people);
    });

    test('a new tree has the required fields', () => {
        const tree = createEmptyTree('Mine');
        expect(tree).toMatchObject({ name: 'Mine', credits: '', people: {}, mariages: [] });
    });
});

describe('.fbft archives', () => {
    const archive = (json, extra = {}) => zipSync({
        'family_tree.json': strToU8(typeof json === 'string' ? json : JSON.stringify(json)),
        'images/1.jpg': new Uint8Array([1, 2, 3]),
        ...extra,
    });

    test('reads the tree from a FamilyBushes archive', () => {
        const tree = readFbft(archive({
            ...base(),
            people: { ...base().people, 4: { name: 'D', gender: 'UNKNOWN', surnameAssumed: 'W' } },
            mariages: [['1', '2', '3'], [null, '4']],
        }));
        expect(Object.keys(tree.people)).toEqual(['1', '2', '3', '4']);
        expect(tree.mariages).toEqual([['1', '2', '3'], [null, '4']]);
    });

    test('says clearly what is wrong with a bad archive', () => {
        expect(() => readFbft(strToU8('{"people":{}}'))).toThrow(/not a FamilyBushes/);
        expect(() => readFbft(zipSync({ 'other.txt': strToU8('hi') }))).toThrow(/no family_tree\.json/);
        expect(() => readFbft(archive('{nope'))).toThrow(/not valid JSON/);
    });

    test('writes an archive FamilyBushes can read back', () => {
        const tree = normalizeTree(base());
        tree.people[1].gender = 'OTHER';
        tree.people[1].photos = [3, 'https://example.test/p.jpg'];
        tree.people[1].events = [
            { type: '$_DEATH', dateStart: '1990-05-01' },
            { type: '$_BIRTH', dateStart: '1920' },
            { type: '$_LIVED_AT', dateStart: '' },
        ];
        const files = unzipSync(writeFbft(tree));
        const out = JSON.parse(strFromU8(files['family_tree.json']));
        expect(out.people[1].gender).toBe('UNKNOWN');
        expect(out.people[1].photos).toEqual(['https://example.test/p.jpg']);
        expect(out.people[1].events.map(e => e.dateStart)).toEqual(['1920-01-01', '1990-05-01']);
        expect(out.people[2].surnameAssumed).toBe('Y');
        expect(readFbft(writeFbft(tree)).mariages).toEqual(tree.mariages);
        // The tree in the app keeps its own values.
        expect(tree.people[1].gender).toBe('OTHER');
        expect(toFbftTree(tree).people[3].gender).toBeUndefined();
    });

    test('a child in two families stays only in the first for FamilyBushes', () => {
        const tree = normalizeTree({ ...base(), mariages: [['1', '2', '3'], ['1', null, '3']] });
        expect(tree.mariages).toEqual([['1', '2', '3'], ['1', null, '3']]);
        expect(toFbftTree(tree).mariages).toEqual([['1', '2', '3'], ['1', null]]);
    });
});

test('file names are safe to save', () => {
    expect(fileNameFor({ name: 'Smith / Jones: "tree"' }, 'json')).toBe('Smith Jones tree.json');
    expect(fileNameFor({ name: '' }, 'fbft')).toBe('family_tree.fbft');
});
