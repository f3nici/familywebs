// Checks on what people type, applied where the tree is changed. There is no
// server, so this is the one place a limit is enforced.

/** Longest text each field takes, in characters. */
export const LIMITS = {
    name: 200,
    surname: 200,
    maidenName: 200,
    information: 50000,
    treeName: 100,
};

const TOO_LONG = {
    name: 'First name is too long.',
    surname: 'Surname is too long.',
    maidenName: 'Maiden name is too long.',
    information: 'Notes are too long.',
};

const NAME_FIELDS = ['name', 'surname', 'maidenName'];

/**
 * Trims the name fields of a person and checks every text field against its
 * limit. Notes keep their spacing; only notes of nothing but spaces are
 * cleared. Returns { person } or { error } with a plain message.
 */
export function cleanPerson(person, { requireSurname = false } = {}) {
    const cleaned = { ...person };
    NAME_FIELDS.forEach(field => {
        if (typeof cleaned[field] === 'string') cleaned[field] = cleaned[field].trim();
    });
    if (typeof cleaned.surnameAssumed === 'string') cleaned.surnameAssumed = cleaned.surnameAssumed.trim();
    if (typeof cleaned.information === 'string' && cleaned.information.trim() === '') cleaned.information = '';

    if (!cleaned.name) return { error: 'Enter a first name.' };
    if (requireSurname && !cleaned.surname) return { error: 'Enter a surname.' };

    for (const field of [...NAME_FIELDS, 'information']) {
        const value = cleaned[field];
        if (typeof value === 'string' && value.length > LIMITS[field]) {
            return {
                error: `${TOO_LONG[field]} Use at most ${LIMITS[field].toLocaleString('en-AU')} characters.`,
            };
        }
    }
    return { person: cleaned };
}

/** Trims a tree name and checks it. Returns { name } or { error }. */
export function cleanTreeName(value) {
    const name = String(value ?? '').trim();
    if (!name) return { error: 'Enter a name for the tree.' };
    if (name.length > LIMITS.treeName) {
        return { error: `Tree name is too long. Use at most ${LIMITS.treeName} characters.` };
    }
    return { name };
}

const foldName = value =>
    String(value || '')
        .normalize('NFC')
        .trim()
        .replace(/\s+/g, ' ')
        .toLocaleLowerCase();

/**
 * The id of someone already in the tree with the same first name and
 * surname (ignoring case and spacing) and the same birth date, or null.
 * Families often reuse names, so this is a warning, not a refusal.
 */
export function findSamePerson(people, person) {
    const birth = p => (Array.isArray(p?.events) ? p.events : []).find(e => e?.type === '$_BIRTH');
    const key = p => `${foldName(p?.name)}|${foldName(p?.surname)}|${birth(p)?.dateStart || ''}`;
    const wanted = key(person);
    const match = Object.entries(people || {}).find(([, other]) => key(other) === wanted);
    return match ? match[0] : null;
}

/**
 * The index of a family with the same partners as the one given (in either
 * order), or -1. `exceptIndex` leaves out the family being edited. Two
 * families with the same partners would share one joining point on screen.
 */
export function findSameFamily(mariages, partnerA, partnerB, exceptIndex = -1) {
    const pair = [partnerA ?? null, partnerB ?? null].map(id => (id === '' ? null : id));
    const same = (a, b) => (a ?? null) === (b ?? null);
    return (mariages || []).findIndex((marriage, index) => {
        if (index === exceptIndex || !Array.isArray(marriage)) return false;
        const [first, second] = marriage;
        return (same(first, pair[0]) && same(second, pair[1])) || (same(first, pair[1]) && same(second, pair[0]));
    });
}
