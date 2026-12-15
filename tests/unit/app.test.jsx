// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../src/App.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const sampleTree = () => ({
    id: 'tree-1',
    name: 'Test Family',
    createdAt: '2020-01-01T00:00:00.000Z',
    updatedAt: '2020-01-01T00:00:00.000Z',
    credits: '',
    events: [],
    attributes: [],
    homePerson: '1',
    people: {
        1: { name: 'Ann', surname: 'Smith', gender: 'FEMALE', events: [{ type: '$_BIRTH', dateStart: '1950-03-07' }] },
        2: { name: 'Bob', surname: 'Smith', gender: 'MALE', events: [] },
        3: { name: 'Cal', surname: 'Smith', gender: 'MALE', events: [] },
        4: { name: 'Dee', surname: 'Jones', gender: 'FEMALE', events: [] },
    },
    mariages: [
        ['1', '2', '3'],
        ['4', null],
    ],
});

function mockFetch(response) {
    globalThis.fetch = vi.fn(async () => response);
}

const notFound = {
    ok: false,
    status: 404,
    headers: new Headers({ 'content-type': 'text/html' }),
    text: async () => '',
};

beforeEach(() => {
    localStorage.clear();
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
    window.confirm = vi.fn(() => true);
    window.alert = vi.fn();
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

describe('editor', () => {
    test('shows the welcome screen when nothing is saved', async () => {
        mockFetch(notFound);
        await renderApp();
        expect(screen.getByText(/Create New Tree/)).toBeTruthy();
        expect(screen.getByText(/\.fbft files/)).toBeTruthy();
    });

    test('opens the saved tree and shows relationships to the home person', async () => {
        mockFetch(notFound);
        localStorage.setItem('familyTreeData', JSON.stringify(sampleTree()));
        await renderApp();
        const list = document.querySelector('.people-list');
        expect(within(list).getByText('Ann Smith')).toBeTruthy();
        expect(within(list).getByText(/Child/)).toBeTruthy();
        expect(screen.getByRole('switch')).toBeTruthy();
        expect(screen.getByRole('button', { name: /^.*Import$/ })).toBeTruthy();
    });

    test('switching views keeps the tree and saves to the browser', async () => {
        mockFetch(notFound);
        localStorage.setItem('familyTreeData', JSON.stringify(sampleTree()));
        await renderApp();
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: /Generations/ }));
        });
        expect(document.querySelector('.gen-view-controls')).toBeTruthy();
        const saved = JSON.parse(localStorage.getItem('familyTreeData'));
        expect(Object.keys(saved.people)).toHaveLength(4);
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: /Web view/ }));
        });
    });

    test('deleting a parent keeps the other parent and children together', async () => {
        mockFetch(notFound);
        localStorage.setItem('familyTreeData', JSON.stringify(sampleTree()));
        await renderApp();
        await act(async () => {
            fireEvent.click(screen.getAllByText(/Delete person/i)[0]);
        });
        const modal = document.querySelector('.modal');
        fireEvent.change(within(modal).getByRole('listbox'), { target: { value: '2' } });
        await act(async () => {
            fireEvent.click(within(modal).getByRole('button', { name: /Delete person/i }));
        });
        const saved = JSON.parse(localStorage.getItem('familyTreeData'));
        expect(saved.people[2]).toBeUndefined();
        expect(saved.mariages[0]).toEqual(['1', null, '3']);
    });

    test('opens help and the add relationship form', async () => {
        mockFetch(notFound);
        localStorage.setItem('familyTreeData', JSON.stringify(sampleTree()));
        await renderApp();
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Help' }));
        });
        expect(screen.getByText('Saving Your Work')).toBeTruthy();
        await act(async () => {
            fireEvent.click(screen.getByText('Got it!'));
        });
        await act(async () => {
            fireEvent.click(screen.getAllByText(/Add relationship/i)[0]);
        });
        expect(screen.getByText('Second Partner (optional)')).toBeTruthy();
    });

    test('saved data that cannot be read is left alone', async () => {
        mockFetch(notFound);
        localStorage.setItem('familyTreeData', '{"people": [');
        await renderApp();
        expect(screen.getByText(/Create New Tree/)).toBeTruthy();
        expect(localStorage.getItem('familyTreeData')).toBe('{"people": [');
    });
});

describe('shared family.json', () => {
    test('opens read-only with no editing, import or export', async () => {
        const json = JSON.stringify(sampleTree());
        mockFetch({
            ok: true,
            status: 200,
            headers: new Headers({ 'content-type': 'application/json' }),
            text: async () => json,
        });
        localStorage.setItem('familyTreeData', JSON.stringify({ ...sampleTree(), name: 'Browser Tree' }));
        await renderApp();
        expect(screen.getByText('Test Family')).toBeTruthy();
        expect(screen.queryByRole('switch')).toBeNull();
        expect(screen.queryByRole('button', { name: /Import/ })).toBeNull();
        expect(screen.queryByText(/Export/)).toBeNull();
        expect(screen.queryByText(/Add person/i)).toBeNull();
        expect(JSON.parse(localStorage.getItem('familyTreeData')).name).toBe('Browser Tree');
    });

    test('a broken family.json shows a message', async () => {
        mockFetch({
            ok: true,
            status: 200,
            headers: new Headers({ 'content-type': 'application/json' }),
            text: async () => '{oops',
        });
        await renderApp();
        expect(screen.getByRole('alert').textContent).toMatch(/could not be opened/);
    });
});
