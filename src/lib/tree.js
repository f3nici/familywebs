// Reading, checking, repairing and writing family tree files.
//
// The format is FamilyBushes' family_tree.json (the file inside a .fbft
// archive): https://familybushes.com/format/explain/fbft?version=1.0.0
// Familywebs adds three things of its own, which FamilyBushes ignores:
// `homePerson`, `viewState` (saved layouts) and a person's `maidenName`.

import { isPersonId, marriageNodeId } from './family.js';

export const FBFT_SCHEMA = 'https://familybushes.com/format/explain/fbft?version=1.0.0';

export const BUILT_IN_EVENTS = [
    '$_BIRTH', '$_DEATH', '$_MARRIED', '$_DIVORCED', '$_LIVED_AT', '$_MOVED',
    '$_KINDERGARTEN', '$_SCHOOL_1', '$_SCHOOL_2', '$_SCHOOL_3', '$_SCHOOL_4',
    '$_MILITARY_SERVICE',
];

export const EVENT_LABELS = {
    $_BIRTH: 'Born',
    $_DEATH: 'Died',
    $_MARRIED: 'Married',
    $_DIVORCED: 'Divorced',
    $_LIVED_AT: 'Lived at',
    $_MOVED: 'Moved to',
    $_KINDERGARTEN: 'Kindergarten',
    $_SCHOOL_1: 'Elementary school',
    $_SCHOOL_2: 'Middle school',
    $_SCHOOL_3: 'High school',
    $_SCHOOL_4: 'College / University',
    $_MILITARY_SERVICE: 'Military service',
};

/** The label for an event type; a custom type is shown as it is written. */
export function eventLabel(type) {
    return EVENT_LABELS[type] || String(type || 'Event');
}

export class TreeFormatError extends Error {
    constructor(message) {
        super(message);
        this.name = 'TreeFormatError';
    }
}

/** A random UUID, also on plain-http pages where crypto.randomUUID is missing. */
export function uuid() {
    const c = globalThis.crypto;
    if (c?.randomUUID) {
        try { return c.randomUUID(); } catch { /* not a secure context */ }
    }
    const bytes = new Uint8Array(16);
    if (c?.getRandomValues) c.getRandomValues(bytes);
    else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * The id for a new person: one more than the highest numeric id, as
 * FamilyBushes does. Ids that aren't numbers are ignored, and an id that is
 * somehow already taken is skipped.
 */
export function nextPersonId(people) {
    const ids = Object.keys(people || {});
    let next = ids.reduce((max, id) => (/^\d+$/.test(id) ? Math.max(max, Number(id)) : max), 0) + 1;
    while (Object.prototype.hasOwnProperty.call(people || {}, String(next))) next += 1;
    return String(next);
}

export function createEmptyTree(name = 'New Family Tree') {
    const now = new Date().toISOString();
    return {
        id: uuid(),
        createdAt: now,
        updatedAt: now,
        name,
        credits: '',
        events: ['$_BIRTH', '$_MARRIED', '$_LIVED_AT', '$_DEATH'],
        attributes: [],
        people: {},
        mariages: [],
        homePerson: null,
    };
}

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Checks a parsed file and returns a tree the app can safely show. Throws a
 * TreeFormatError with a readable message for anything that isn't a family
 * tree. Fields the app doesn't use are kept as they are, so nothing is lost
 * on the way back out.
 *
 * Repairs, the same way FamilyBushes repairs them on import:
 *  - family entries that aren't lists, or have no partner left, are dropped
 *  - ids that point at nobody are dropped (a missing partner becomes null)
 *  - a child listed twice in the same family is listed once
 *  - a home person who isn't in the tree is cleared
 * Older Familywebs layouts that named family nodes by list position
 * ("marriage-3") are renamed to the partner-based ids used now.
 */
export function normalizeTree(data) {
    if (!isPlainObject(data)) {
        throw new TreeFormatError('This file is not a family tree: it does not contain a JSON object.');
    }
    if (Array.isArray(data.people)) {
        throw new TreeFormatError('This file lists people as an array. Familywebs reads the FamilyBushes layout, where "people" maps each id to a person.');
    }
    if (!isPlainObject(data.people)) {
        throw new TreeFormatError('This file is not a family tree: it has no "people".');
    }
    if (data.mariages !== undefined && !Array.isArray(data.mariages)) {
        throw new TreeFormatError('This file is not a family tree: "mariages" is not a list.');
    }

    const people = {};
    Object.entries(data.people).forEach(([id, person]) => {
        if (isPlainObject(person)) people[id] = person;
    });

    const originalMarriages = Array.isArray(data.mariages) ? data.mariages : [];
    const indexMap = new Map(); // old list position -> new list position
    const mariages = [];
    originalMarriages.forEach((entry, index) => {
        if (!Array.isArray(entry) || entry.length < 2) return;
        const known = (id) => isPersonId(id) && Object.prototype.hasOwnProperty.call(people, String(id));
        const parentA = known(entry[0]) ? String(entry[0]) : null;
        const parentB = known(entry[1]) ? String(entry[1]) : null;
        if (parentA === null && parentB === null) return;
        const children = entry.slice(2)
            .filter(known)
            .map(String)
            .filter((id, position, list) => id !== parentA && id !== parentB && list.indexOf(id) === position);
        indexMap.set(index, mariages.length);
        mariages.push([parentA, parentB, ...children]);
    });

    const tree = {
        ...data,
        id: typeof data.id === 'string' && data.id ? data.id : uuid(),
        name: typeof data.name === 'string' ? data.name : '',
        events: Array.isArray(data.events) ? data.events : [],
        attributes: Array.isArray(data.attributes) ? data.attributes : [],
        people,
        mariages,
        homePerson: isPersonId(data.homePerson) && people[data.homePerson] ? String(data.homePerson) : null,
    };
    if (!tree.createdAt) tree.createdAt = new Date().toISOString();
    if (!tree.updatedAt) tree.updatedAt = tree.createdAt;

    if (isPlainObject(data.viewState)) {
        tree.viewState = migrateViewState(data.viewState, originalMarriages, indexMap, mariages);
    } else {
        delete tree.viewState;
    }
    return tree;
}

/** Renames "marriage-<index>" layout ids to "marriage-<partner>-<partner>". */
function migrateViewState(viewState, originalMarriages, indexMap, mariages) {
    const rename = (id) => {
        const match = /^marriage-(\d+)$/.exec(String(id));
        if (!match) return id;
        const newIndex = indexMap.get(Number(match[1]));
        if (newIndex === undefined || !originalMarriages[Number(match[1])]) return id;
        return marriageNodeId(mariages[newIndex]);
    };
    const renameList = (list) => Array.isArray(list)
        ? list.filter(isPlainObject).map(entry => ({ ...entry, id: rename(entry.id) }))
        : list;

    const result = { ...viewState };
    if (Array.isArray(viewState.nodes)) result.nodes = renameList(viewState.nodes);
    if (isPlainObject(viewState.generationalView)) {
        result.generationalView = {
            ...viewState.generationalView,
            marriageNodePositions: renameList(viewState.generationalView.marriageNodePositions),
        };
    }
    return result;
}

/** Parses the text of a .json file into a checked tree. */
export function parseTreeJson(text) {
    let data;
    try {
        data = JSON.parse(text);
    } catch {
        throw new TreeFormatError('This file is not valid JSON.');
    }
    return normalizeTree(data);
}

/**
 * The tree as Familywebs saves it: everything it was given, nothing dropped,
 * plus the fields FamilyBushes requires. A maiden name is also written as
 * FamilyBushes' `surnameAssumed` when that is empty, so FamilyBushes shows it.
 */
export function serializeTree(tree, viewState = tree.viewState) {
    const copy = structuredClone(tree);
    const output = {
        schema: FBFT_SCHEMA,
        ...copy,
        credits: typeof copy.credits === 'string' ? copy.credits : '',
        events: Array.isArray(copy.events) ? copy.events : [],
        attributes: Array.isArray(copy.attributes) ? copy.attributes : [],
        mariages: Array.isArray(copy.mariages) ? copy.mariages : [],
    };
    Object.values(output.people || {}).forEach(person => {
        if (person.maidenName && !person.surnameAssumed) person.surnameAssumed = person.maidenName;
    });
    if (viewState && Object.keys(viewState).length > 0) output.viewState = structuredClone(viewState);
    else delete output.viewState;
    return output;
}

/** A safe file name for a download, from the tree's name. */
export function fileNameFor(tree, extension) {
    const base = String(tree?.name || 'family_tree')
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .replace(/\p{Cc}+/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 100) || 'family_tree';
    return `${base}.${extension}`;
}
