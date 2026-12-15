// @vitest-environment jsdom
// The Auto / Light / Dark setting: saved in the browser, applied as data-theme
// on <html> (none for Auto), and applied before the first paint by theme.js.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import App from '../../src/App.jsx';
import { applyThemeChoice, readThemeChoice, THEME_KEY } from '../../src/lib/theme.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const root = document.documentElement;
// Vitest runs from the repository root. jsdom's URL is not the one node:fs
// expects, so the path is built from the working directory instead.
const read = path => readFileSync(resolve(process.cwd(), path), 'utf8');

const tree = {
    id: 'tree-1',
    name: 'Test Family',
    people: { 1: { name: 'Ann', surname: 'Smith', gender: 'FEMALE', events: [] } },
    mariages: [],
};

beforeEach(() => {
    localStorage.clear();
    root.removeAttribute('data-theme');
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 404, headers: new Headers(), text: async () => '' }));
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

async function renderApp() {
    await act(async () => {
        render(<App />);
    });
}

const themeButton = name => within(screen.getAllByRole('group', { name: 'Theme' })[0]).getByRole('button', { name });

describe('theme choice', () => {
    test('defaults to Auto, and ignores a value it does not know', () => {
        expect(readThemeChoice()).toBe('auto');
        localStorage.setItem(THEME_KEY, 'purple');
        expect(readThemeChoice()).toBe('auto');
    });

    test('keeps a light or dark choice saved before the setting had Auto', () => {
        localStorage.setItem(THEME_KEY, 'dark');
        expect(readThemeChoice()).toBe('dark');
    });

    test('light and dark set data-theme, Auto removes it', () => {
        applyThemeChoice('dark');
        expect(root.getAttribute('data-theme')).toBe('dark');
        applyThemeChoice('light');
        expect(root.getAttribute('data-theme')).toBe('light');
        applyThemeChoice('auto');
        expect(root.hasAttribute('data-theme')).toBe(false);
    });
});

describe('before the first paint', () => {
    const runScript = () => new Function(read('public/theme.js'))();

    test('applies a saved dark choice', () => {
        localStorage.setItem(THEME_KEY, 'dark');
        runScript();
        expect(root.getAttribute('data-theme')).toBe('dark');
    });

    test('leaves Auto to the device', () => {
        localStorage.setItem(THEME_KEY, 'auto');
        runScript();
        expect(root.hasAttribute('data-theme')).toBe(false);
    });

    test('is loaded in the head as a file, before the app', () => {
        const html = read('index.html');
        const head = html.slice(0, html.indexOf('</head>'));
        expect(head).toContain('<script src="theme.js"></script>');
        expect(html.indexOf('theme.js')).toBeLessThan(html.indexOf('/src/main.jsx'));
    });
});

describe('the setting in the app', () => {
    test('starts on Auto with no data-theme', async () => {
        localStorage.setItem('familyTreeData', JSON.stringify(tree));
        await renderApp();
        expect(themeButton('Auto').getAttribute('aria-pressed')).toBe('true');
        expect(root.hasAttribute('data-theme')).toBe(false);
    });

    test('choosing Dark, then Light, then Auto applies and saves each', async () => {
        localStorage.setItem('familyTreeData', JSON.stringify(tree));
        await renderApp();
        await act(async () => themeButton('Dark').click());
        expect(root.getAttribute('data-theme')).toBe('dark');
        expect(localStorage.getItem(THEME_KEY)).toBe('dark');
        expect(themeButton('Dark').getAttribute('aria-pressed')).toBe('true');

        await act(async () => themeButton('Light').click());
        expect(root.getAttribute('data-theme')).toBe('light');
        expect(localStorage.getItem(THEME_KEY)).toBe('light');

        await act(async () => themeButton('Auto').click());
        expect(root.hasAttribute('data-theme')).toBe(false);
        expect(localStorage.getItem(THEME_KEY)).toBe('auto');
    });

    test('the welcome screen offers it too', async () => {
        localStorage.setItem(THEME_KEY, 'light');
        await renderApp();
        expect(screen.getByText(/Create New Tree/)).toBeTruthy();
        expect(themeButton('Light').getAttribute('aria-pressed')).toBe('true');
        expect(root.getAttribute('data-theme')).toBe('light');
    });
});

describe('styles', () => {
    const css = read('src/styles.css');

    test('dark chosen and dark from the device use the same colours', () => {
        const chosen = css.match(/\n\[data-theme='dark'\] \{\n([\s\S]*?)\n\}/)[1];
        const device = css.match(/:root:not\(\[data-theme='light'\]\) \{\n([\s\S]*?)\n {4}\}/)[1];
        const tokens = block =>
            block
                .split('\n')
                .map(line => line.trim())
                .filter(Boolean);
        expect(tokens(device)).toEqual(tokens(chosen));
        expect(tokens(chosen).some(line => line.startsWith('--primary:'))).toBe(true);
    });

    test('Geist is bundled, not fetched from another site', () => {
        expect(css).toContain("font-family: 'Geist'");
        expect(css).toContain('geist-1.8.1-variable.woff2');
        expect(css).not.toMatch(/url\(['"]?https?:|@import/);
    });
});
