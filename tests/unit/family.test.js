import { describe, expect, test } from 'vitest';
import { calculateRelationship, listFamilies, marriageNodeId, relationshipsToHome } from '../../src/lib/family.js';

const person = (name, gender) => ({ name, surname: 'Test', gender });

// Grandparents 1+2 -> children 3 (m) and 4 (f).
// 3 + 5 -> 6 (m), 7 (f). 4 + 8 -> 9 (f).
// 6 + 10 -> 11 (m). 9 alone -> 12 (f, single parent).
// 3 + 13 (second partner) -> 14 (half sibling of 6 and 7).
const tree = {
    people: {
        1: person('Grandpa', 'MALE'),
        2: person('Grandma', 'FEMALE'),
        3: person('Dad', 'MALE'),
        4: person('Aunty', 'FEMALE'),
        5: person('Mum', 'FEMALE'),
        6: person('Me', 'MALE'),
        7: person('Sis', 'FEMALE'),
        8: person('Uncle by marriage', 'MALE'),
        9: person('Cousin', 'FEMALE'),
        10: person('Wife', 'FEMALE'),
        11: person('Son', 'MALE'),
        12: person('Cousin kid', 'FEMALE'),
        13: person('Dad second partner', 'FEMALE'),
        14: person('Half bro', 'MALE'),
    },
    mariages: [
        ['1', '2', '3', '4'],
        ['3', '5', '6', '7'],
        ['4', '8', '9'],
        ['6', '10', '11'],
        ['9', null, '12'],
        ['3', '13', '14'],
    ],
};

const rel = to => calculateRelationship('6', to, tree);

describe('calculateRelationship from "Me"', () => {
    test.each([
        ['6', 'Self'],
        ['10', 'Spouse'],
        ['3', 'Parent'],
        ['11', 'Child'],
        ['7', 'Sibling'],
        ['14', 'Sibling'],
        ['1', 'Grandparent'],
        ['4', 'Aunt'],
        ['9', '1st Cousin'],
        ['12', '1st Cousin 1x Removed'],
        ['13', 'Step-parent'],
    ])('person %s is %s', (to, expected) => {
        expect(rel(to)).toBe(expected);
    });

    test("niece or nephew follows the other person's gender", () => {
        // From Aunty (4): Me (6) is her nephew, Sis (7) her niece.
        expect(calculateRelationship('4', '6', tree)).toBe('Nephew');
        expect(calculateRelationship('4', '7', tree)).toBe('Niece');
        expect(calculateRelationship('4', '11', tree)).toBe('Great-nephew');
    });

    test('in-laws', () => {
        expect(calculateRelationship('10', '3', tree)).toBe('Parent-in-law');
        expect(calculateRelationship('3', '10', tree)).toBe('Child-in-law');
    });

    test('missing people give null', () => {
        expect(calculateRelationship('6', '99', tree)).toBeNull();
    });
});

test('a single-parent family still counts as a family', () => {
    const families = listFamilies(tree.mariages);
    const single = families.find(f => f.id === 'marriage-9-null');
    expect(single.parents).toEqual(['9']);
    expect(single.children).toEqual(['12']);
    expect(marriageNodeId(['9', null, '12'])).toBe('marriage-9-null');
});

test('relationshipsToHome skips the home person', () => {
    const map = relationshipsToHome({ ...tree, homePerson: '6' });
    expect(map.has('6')).toBe(false);
    expect(map.get('1')).toBe('Grandparent');
    expect(relationshipsToHome({ ...tree, homePerson: null }).size).toBe(0);
});
