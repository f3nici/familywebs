// Dates in a tree are calendar dates written as text ("1984-03-07"), not
// moments in time. `new Date("1984-03-07")` reads that as midnight UTC, which
// is the evening of the 6th anywhere west of Greenwich, so every date here is
// split into its parts instead and never goes through a time zone.
//
// FamilyBushes writes a date where only the year is known as YYYY-01-01 and
// shows it as just the year; Familywebs does the same. Older trees may also
// hold "YYYY" or "YYYY-MM" on their own, which read as partial dates too.

// "Today" (for ages) is the date in the app's time zone, set at build time
// with VITE_TZ, Australia/Perth by default. Never the browser's own zone by
// accident (STANDARDS.md section 10).
export const DEFAULT_TIME_ZONE = 'Australia/Perth';

function validZone(zone) {
    try {
        new Intl.DateTimeFormat('en-AU', { timeZone: zone });
        return true;
    } catch {
        return false;
    }
}

const configuredZone = import.meta.env?.VITE_TZ;
export const APP_TIME_ZONE = configuredZone && validZone(configuredZone) ? configuredZone : DEFAULT_TIME_ZONE;

/** The calendar date of an instant in a time zone, as { year, month, day }. */
export function dateInZone(instant = new Date(), zone = APP_TIME_ZONE) {
    const parts = new Intl.DateTimeFormat('en-AU', {
        timeZone: zone,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
    }).formatToParts(instant);
    const part = type => Number(parts.find(p => p.type === type)?.value);
    return { year: part('year'), month: part('month'), day: part('day') };
}

const DATE_RE = /^(\d{1,4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/;

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Splits a stored date into { year, month, day, precision }, where precision
 * is 'year', 'month' or 'day'. Returns null for anything that isn't a date.
 */
export function parseDate(value) {
    if (typeof value !== 'string') return null;
    const text = value.trim();
    // A full ISO timestamp: keep only its calendar date.
    const match = DATE_RE.exec(text.length > 10 && /^\d{4}-\d{2}-\d{2}T/.test(text) ? text.slice(0, 10) : text);
    if (!match) return null;
    const year = Number(match[1]);
    const month = match[2] ? Number(match[2]) : null;
    const day = match[3] ? Number(match[3]) : null;
    if (month !== null && (month < 1 || month > 12)) return null;
    if (day !== null && (day < 1 || day > 31)) return null;

    if (month === null) return { year, month: 1, day: 1, precision: 'year' };
    if (day === null) return { year, month, day: 1, precision: 'month' };
    if (month === 1 && day === 1) return { year, month, day, precision: 'year' };
    return { year, month, day, precision: 'day' };
}

/**
 * Formats a stored date for display, e.g. "7 Mar 1984". `style` 'month'
 * leaves the day out ("Mar 1984"). A year-only date is always just "1984".
 * Text that isn't a date is shown as it is.
 */
export function formatDate(value, style = 'day') {
    if (!value) return '';
    const date = parseDate(value);
    if (!date) return String(value);
    if (date.precision === 'year') return String(date.year);
    const month = MONTHS_SHORT[date.month - 1];
    if (date.precision === 'month' || style === 'month') return `${month} ${date.year}`;
    return `${date.day} ${month} ${date.year}`;
}

/**
 * Age in whole years between a birth date and a death date (or today, in the
 * app's time zone). Returns null when the birth date is unknown or the result
 * makes no sense.
 */
export function getAge(birthValue, deathValue = null, today = new Date(), zone = APP_TIME_ZONE) {
    const birth = parseDate(birthValue);
    if (!birth) return null;
    const end = deathValue ? parseDate(deathValue) : { ...dateInZone(today, zone), precision: 'day' };
    if (!end) return null;

    let age = end.year - birth.year;
    // Only count the months and days when both dates actually have them.
    if (birth.precision === 'day' && end.precision === 'day') {
        if (end.month < birth.month || (end.month === birth.month && end.day < birth.day)) age -= 1;
    } else if (birth.precision !== 'year' && end.precision !== 'year') {
        if (end.month < birth.month) age -= 1;
    }
    return age >= 0 && age < 200 ? age : null;
}

/** The year of a stored date, or null. */
export function getYear(value) {
    return parseDate(value)?.year ?? null;
}
