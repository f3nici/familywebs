// @vitest-environment jsdom
// Checks the Web view's lines for the family shapes that broke in the past:
// two parents, a single parent, and one person with two partners.
import { describe, expect, test } from 'vitest';
import { calculateFluidLayout } from '../../src/components/FluidTree.jsx';

const person = (name) => ({ name, surname: 'Hale' });

const tree = () => ({
    people: {
        1: person('Arthur'), 2: person('Mary'), 3: person('Peter'), 4: person('Clara'),
        5: person('Helen'), 6: person('Rose'), 7: person('June'), 8: person('Nina'), 9: person('Tom'),
    },
    mariages: [
        ['1', '2', '3'],            // two parents, one child
        ['3', '4', '6', '7'],       // Peter's first partner, two children
        ['3', '5', '8'],            // Peter's second partner, one child
        ['2', null, '9'],           // Mary as a single parent
    ],
});

const edgeSet = (edges) => new Set(edges.map(edge => `${edge.source}>${edge.target}:${edge.data.type}`));

describe('web view lines', () => {
    const { nodes, edges } = calculateFluidLayout(tree());
    const lines = edgeSet(edges);

    test('every family gets one joining point', () => {
        const joins = nodes.filter(node => node.type === 'marriageNode').map(node => node.id).sort();
        expect(joins).toEqual(['marriage-1-2', 'marriage-2-null', 'marriage-3-4', 'marriage-3-5']);
    });

    test('both parents connect to their joining point and it connects to each child', () => {
        expect(lines).toContain('1>marriage-1-2:marriage');
        expect(lines).toContain('2>marriage-1-2:marriage');
        expect(lines).toContain('marriage-1-2>3:child');
    });

    test('a person with two partners has a separate line to each family', () => {
        expect(lines).toContain('3>marriage-3-4:marriage');
        expect(lines).toContain('4>marriage-3-4:marriage');
        expect(lines).toContain('3>marriage-3-5:marriage');
        expect(lines).toContain('5>marriage-3-5:marriage');
        expect(lines).toContain('marriage-3-4>6:child');
        expect(lines).toContain('marriage-3-4>7:child');
        expect(lines).toContain('marriage-3-5>8:child');
        expect(lines).not.toContain('marriage-3-4>8:child');
    });

    test('a single parent gets one partner line and the child line', () => {
        expect(lines).toContain('2>marriage-2-null:marriage');
        expect(lines).toContain('marriage-2-null>9:child');
        expect([...lines].some(line => line.startsWith('null>'))).toBe(false);
    });

    test('no extra or doubled lines', () => {
        // 7 partner lines + 5 child lines
        expect(edges).toHaveLength(12);
        expect(lines.size).toBe(12);
    });

    test('joining points sit centred below their parents', () => {
        const byId = new Map(nodes.map(node => [node.id, node]));
        const join = byId.get('marriage-1-2');
        const parents = [byId.get('1'), byId.get('2')];
        const centre = (parents[0].position.x + parents[1].position.x) / 2 + 180 / 2;
        expect(join.position.x + 15).toBeCloseTo(centre);
        expect(join.position.y).toBe(Math.max(...parents.map(p => p.position.y)) + 140 + 40);
    });
});
