// Small helpers for showing a person.

// One user-perceived character, so an emoji with a skin tone, a flag or an
// accented letter typed as two code points stays whole.
const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined) : null;

function firstCharacter(text) {
    if (segmenter) {
        for (const { segment } of segmenter.segment(text)) return segment;
    }
    return Array.from(text)[0] || '';
}

export function getInitials(name) {
    const parts = String(name || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return '?';
    return parts
        .slice(0, 2)
        .map(part => firstCharacter(part).toLocaleUpperCase())
        .join('');
}

/** "First Last", leaving out whatever is missing. */
export function fullName(person) {
    return [person?.name, person?.surname].filter(Boolean).join(' ') || 'Unnamed';
}

/**
 * The name the person was born with, if it differs: Familywebs' own
 * maidenName, or FamilyBushes' surnameAssumed.
 */
export function birthSurname(person) {
    const value = person?.maidenName || person?.surnameAssumed || '';
    return value && value !== person?.surname ? value : '';
}

/** Lower-case text to match a search against. */
export function searchText(person) {
    return [person?.name, person?.surname, person?.maidenName, person?.surnameAssumed]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
}

export function avatarClass(person) {
    if (person?.gender === 'MALE') return 'avatar-male';
    if (person?.gender === 'FEMALE') return 'avatar-female';
    return 'avatar-other';
}

export function findEvent(person, type) {
    return Array.isArray(person?.events) ? person.events.find(event => event?.type === type) : undefined;
}

/**
 * Calls `handler` for Enter and Space, so a clickable element works from the
 * keyboard. Keys pressed on a button inside the element are left to that button.
 */
export function onActivateKey(handler) {
    return event => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            handler(event);
        }
    };
}
