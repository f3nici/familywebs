// The Auto / Light / Dark setting (STANDARDS.md section 3). Light and dark set
// data-theme on <html>; Auto removes it and the CSS follows the device.
// public/theme.js applies the saved choice before the first paint.

export const THEME_KEY = 'familyTreeTheme';
export const THEME_CHOICES = ['auto', 'light', 'dark'];

/** The saved choice, or 'auto' when there is none or it can't be read. */
export function readThemeChoice() {
    try {
        const value = localStorage.getItem(THEME_KEY);
        return THEME_CHOICES.includes(value) ? value : 'auto';
    } catch {
        return 'auto';
    }
}

export function saveThemeChoice(choice) {
    try {
        localStorage.setItem(THEME_KEY, choice);
    } catch {
        // Storage blocked: the choice lasts until the page is closed.
    }
}

export function applyThemeChoice(choice, root = document.documentElement) {
    if (choice === 'light' || choice === 'dark') root.setAttribute('data-theme', choice);
    else root.removeAttribute('data-theme');
}
