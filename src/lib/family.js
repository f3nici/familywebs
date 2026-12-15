// Helpers for the `mariages` list (FamilyBushes keeps that spelling).
//
// Each entry is [partnerA, partnerB, child1, child2, ...]. Either partner may
// be null for a single-parent family, but not both. Everything that walks the
// list goes through these helpers so a missing partner is handled the same way
// everywhere.

/** The id of the node that joins a family on screen. Saved layouts use it. */
export function marriageNodeId(marriage) {
    return `marriage-${marriage[0]}-${marriage[1]}`;
}

/** True when an id points at someone (not null, undefined or ""). */
export function isPersonId(id) {
    return id !== null && id !== undefined && id !== '';
}

/** The partners of a family who are actually there (zero, one or two ids). */
export function familyParents(marriage) {
    return [marriage[0], marriage[1]].filter(isPersonId);
}

/** The children of a family. */
export function familyChildren(marriage) {
    return marriage.slice(2).filter(isPersonId);
}

/** Families with at least one partner, each with its index in the list. */
export function listFamilies(mariages) {
    const families = [];
    (mariages || []).forEach((marriage, index) => {
        if (!Array.isArray(marriage) || marriage.length < 2) return;
        const parents = familyParents(marriage);
        if (parents.length === 0) return;
        families.push({
            index,
            marriage,
            id: marriageNodeId(marriage),
            parents,
            children: familyChildren(marriage),
        });
    });
    return families;
}

/**
 * Lookup maps for a tree: each person's parents, children and partners.
 * A child appearing in more than one family keeps the first, as FamilyBushes
 * does.
 */
export function buildFamilyMaps(tree) {
    const parentsOf = new Map();
    const childrenOf = new Map();
    const partnersOf = new Map();

    const addTo = (map, key, value) => {
        if (!map.has(key)) map.set(key, []);
        const list = map.get(key);
        if (!list.includes(value)) list.push(value);
    };

    listFamilies(tree.mariages).forEach(({ parents, children }) => {
        if (parents.length === 2) {
            addTo(partnersOf, parents[0], parents[1]);
            addTo(partnersOf, parents[1], parents[0]);
        }
        children.forEach(childId => {
            if (!parentsOf.has(childId)) parentsOf.set(childId, [...parents]);
            parents.forEach(parentId => addTo(childrenOf, parentId, childId));
        });
    });

    return { parentsOf, childrenOf, partnersOf };
}

const ordinal = n => {
    const tens = n % 100;
    if (tens >= 11 && tens <= 13) return `${n}th`;
    switch (n % 10) {
        case 1:
            return `${n}st`;
        case 2:
            return `${n}nd`;
        case 3:
            return `${n}rd`;
        default:
            return `${n}th`;
    }
};

const gendered = (gender, male, female, either) => (gender === 'MALE' ? male : gender === 'FEMALE' ? female : either);

/**
 * What `toPersonId` is to `fromPersonId`, in words ("Parent", "Aunt",
 * "2nd Cousin 1x Removed"). Returns null when either person is missing.
 * Pass `maps` from buildFamilyMaps when calling this for many people.
 */
export function calculateRelationship(fromPersonId, toPersonId, tree, maps = buildFamilyMaps(tree)) {
    if (fromPersonId === toPersonId) return 'Self';
    if (!tree?.people?.[fromPersonId] || !tree.people[toPersonId]) return null;

    const { parentsOf, childrenOf, partnersOf } = maps;
    const toGender = tree.people[toPersonId]?.gender;

    if (partnersOf.get(fromPersonId)?.includes(toPersonId)) return 'Spouse';
    if (parentsOf.get(fromPersonId)?.includes(toPersonId)) return 'Parent';
    if (childrenOf.get(fromPersonId)?.includes(toPersonId)) return 'Child';

    const fromParents = parentsOf.get(fromPersonId);
    const toParents = parentsOf.get(toPersonId);
    if (fromParents && toParents) {
        if (fromParents.some(p => toParents.includes(p))) return 'Sibling';
        for (const fromParent of fromParents) {
            const partners = partnersOf.get(fromParent) || [];
            if (toParents.some(p => partners.includes(p))) return 'Step-sibling';
        }
    }

    // Every ancestor with how many generations up it is. Breadth-first, so the
    // nearest common ancestor is found first even when a family line loops.
    const ancestors = (personId, maxGen = 12) => {
        const found = new Map([[personId, 0]]);
        let frontier = [personId];
        for (let gen = 1; gen <= maxGen && frontier.length; gen++) {
            const next = [];
            frontier.forEach(id => {
                (parentsOf.get(id) || []).forEach(parentId => {
                    if (!found.has(parentId)) {
                        found.set(parentId, gen);
                        next.push(parentId);
                    }
                });
            });
            frontier = next;
        }
        return found;
    };

    const fromAncestors = ancestors(fromPersonId);
    const toAncestors = ancestors(toPersonId);

    let best = null;
    fromAncestors.forEach((fromGen, id) => {
        const toGen = toAncestors.get(id);
        if (toGen === undefined || (fromGen === 0 && toGen === 0)) return;
        if (!best || fromGen + toGen < best.fromGen + best.toGen) best = { fromGen, toGen };
    });

    if (best) {
        const { fromGen, toGen } = best;
        // One is a direct ancestor of the other.
        if (fromGen === 0) {
            if (toGen === 1) return 'Child';
            if (toGen === 2) return 'Grandchild';
            if (toGen === 3) return 'Great-grandchild';
            return `${toGen - 2}x Great-grandchild`;
        }
        if (toGen === 0) {
            if (fromGen === 1) return 'Parent';
            if (fromGen === 2) return 'Grandparent';
            if (fromGen === 3) return 'Great-grandparent';
            return `${fromGen - 2}x Great-grandparent`;
        }
        if (fromGen === 1 && toGen === 1) return 'Sibling';
        if (toGen === 1) {
            // The other person is a sibling of one of my ancestors.
            const greats = fromGen - 2;
            const base = gendered(toGender, 'Uncle', 'Aunt', 'Aunt/Uncle');
            if (greats === 0) return base;
            const word = gendered(toGender, 'uncle', 'aunt', 'aunt/uncle');
            return greats === 1 ? `Great-${word}` : `${greats}x Great-${word}`;
        }
        if (fromGen === 1) {
            // I am a sibling of one of their ancestors.
            const greats = toGen - 2;
            const base = gendered(toGender, 'Nephew', 'Niece', 'Niece/Nephew');
            if (greats === 0) return base;
            const word = gendered(toGender, 'nephew', 'niece', 'niece/nephew');
            return greats === 1 ? `Great-${word}` : `${greats}x Great-${word}`;
        }
        const degree = Math.min(fromGen, toGen) - 1;
        const removed = Math.abs(fromGen - toGen);
        return removed === 0 ? `${ordinal(degree)} Cousin` : `${ordinal(degree)} Cousin ${removed}x Removed`;
    }

    for (const partnerId of partnersOf.get(fromPersonId) || []) {
        if (parentsOf.get(partnerId)?.includes(toPersonId)) return 'Parent-in-law';
        if (childrenOf.get(partnerId)?.includes(toPersonId)) return 'Step-child';
        const partnerParents = parentsOf.get(partnerId);
        if (partnerParents && toParents && partnerParents.some(p => toParents.includes(p))) return 'Sibling-in-law';
    }
    for (const partnerId of partnersOf.get(toPersonId) || []) {
        if (parentsOf.get(partnerId)?.includes(fromPersonId)) return 'Child-in-law';
        if (childrenOf.get(partnerId)?.includes(fromPersonId)) return 'Step-parent';
    }

    return 'Distant Relative';
}

/** Relationship of every person to the home person, as a Map. */
export function relationshipsToHome(tree) {
    const result = new Map();
    const home = tree?.homePerson;
    if (!home || !tree.people?.[home]) return result;
    const maps = buildFamilyMaps(tree);
    Object.keys(tree.people).forEach(personId => {
        if (personId === home) return;
        const relationship = calculateRelationship(home, personId, tree, maps);
        if (relationship) result.set(personId, relationship);
    });
    return result;
}
