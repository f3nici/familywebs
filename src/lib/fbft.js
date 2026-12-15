// Reading and writing FamilyBushes .fbft archives: a ZIP holding
// family_tree.json, plus images/ and attachments/ folders.
//
// Familywebs reads the family tree and leaves the pictures and attachments
// out (it has nowhere to keep them). Photo and attachment references stay in
// the data, so nothing about the tree itself is lost.

import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';
import { normalizeTree, serializeTree, TreeFormatError } from './tree.js';
import { parseDate } from './dates.js';

// A family_tree.json bigger than this is not a family tree. The limit stops a
// small archive that unpacks to gigabytes from freezing the page.
const MAX_TREE_BYTES = 50 * 1024 * 1024;

const isTreeFile = (name) => name === 'family_tree.json' || name.endsWith('/family_tree.json');

/** True when the bytes start like a ZIP archive. */
export function looksLikeZip(bytes) {
    return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/** Reads the tree out of a .fbft archive. */
export function readFbft(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (!looksLikeZip(bytes)) {
        throw new TreeFormatError('This file is not a FamilyBushes .fbft archive.');
    }
    let files;
    try {
        files = unzipSync(bytes, {
            filter: (file) => isTreeFile(file.name) && file.originalSize <= MAX_TREE_BYTES,
        });
    } catch {
        throw new TreeFormatError('This .fbft archive could not be opened. It may be damaged.');
    }
    const name = Object.keys(files).sort((a, b) => a.length - b.length)[0];
    if (!name) {
        throw new TreeFormatError('This .fbft archive has no family_tree.json inside it.');
    }
    let data;
    try {
        data = JSON.parse(strFromU8(files[name]));
    } catch {
        throw new TreeFormatError('The family_tree.json inside this archive is not valid JSON.');
    }
    return normalizeTree(data);
}

const FBFT_GENDERS = new Set(['MALE', 'FEMALE', 'UNKNOWN']);

/** A stored date as FamilyBushes writes it: YYYY-MM-DD, year-only as YYYY-01-01. */
function fbftDate(value) {
    const date = parseDate(value);
    if (!date) return null;
    const pad = (n, width = 2) => String(n).padStart(width, '0');
    return `${pad(date.year, 4)}-${pad(date.month)}-${pad(date.day)}`;
}

/**
 * The tree as FamilyBushes expects it inside a .fbft archive. Differences
 * from the plain JSON export, all because FamilyBushes requires them:
 *  - a gender other than MALE, FEMALE or UNKNOWN is written as UNKNOWN
 *  - dates are written in full (YYYY-MM-DD); an event with no date is left out
 *  - events are sorted by date
 *  - numbered photos and attachments are left out, because their files are
 *    not in the archive (web links are kept)
 *  - a child listed in more than one family stays only in the first
 */
export function toFbftTree(tree, viewState) {
    const output = serializeTree(tree, viewState);
    Object.values(output.people).forEach(person => {
        if (person.gender !== undefined && !FBFT_GENDERS.has(person.gender)) person.gender = 'UNKNOWN';
        if (Array.isArray(person.events)) {
            person.events = person.events
                .map(event => {
                    const dateStart = fbftDate(event?.dateStart);
                    if (!dateStart) return null;
                    const copy = { ...event, dateStart };
                    if (copy.dateEnd !== undefined) {
                        const dateEnd = fbftDate(copy.dateEnd);
                        if (dateEnd) copy.dateEnd = dateEnd;
                        else delete copy.dateEnd;
                    }
                    return copy;
                })
                .filter(Boolean)
                .sort((a, b) => a.dateStart.localeCompare(b.dateStart));
        }
        for (const field of ['photos', 'attachments']) {
            if (Array.isArray(person[field])) person[field] = person[field].filter(item => typeof item === 'string');
        }
    });
    const seenChildren = new Set();
    output.mariages = output.mariages.map(entry => {
        const children = entry.slice(2).filter(id => !seenChildren.has(id));
        children.forEach(id => seenChildren.add(id));
        return [entry[0], entry[1], ...children];
    });
    return output;
}

/** A .fbft archive (as bytes) holding the tree. */
export function writeFbft(tree, viewState) {
    const json = JSON.stringify(toFbftTree(tree, viewState), null, 2);
    return zipSync({ 'family_tree.json': [strToU8(json), { level: 6 }] });
}
