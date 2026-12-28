// @vitest-environment jsdom
// The edge cases in STANDARDS.md section 10 that apply to an app with no
// server: odd names, duplicates, two tabs on one saved tree, and storage that
// refuses to save.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../src/App.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const KEY = 'familyTreeData';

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

const saved = () => JSON.parse(localStorage.getItem(KEY));

beforeEach(() => {
    localStorage.clear();
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
    globalThis.fetch = vi.fn(async () => ({
        ok: false,
        status: 404,
        headers: new Headers({ 'content-type': 'text/html' }),
        text: async () => '',
    }));
    window.confirm = vi.fn(() => true);
    window.alert = vi.fn();
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

async function openApp(tree = sampleTree()) {
    if (tree) localStorage.setItem(KEY, JSON.stringify(tree));
    await act(async () => {
        render(<App />);
    });
}

async function click(element) {
    await act(async () => {
        fireEvent.click(element);
    });
}

async function type(element, value) {
    await act(async () => {
        fireEvent.change(element, { target: { value } });
    });
}

/** What another tab does: saves its copy and tells this one. */
async function saveFromOtherTab(tree) {
    const json = JSON.stringify(tree);
    localStorage.setItem(KEY, json);
    await act(async () => {
        window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: json }));
    });
}

const peopleList = () => document.querySelector('.people-list');
const modal = () => document.querySelector('.modal');

async function openAddPerson() {
    await click(screen.getAllByRole('button', { name: /Add person/i })[0]);
    const [name, surname] = modal().querySelectorAll('input.form-input');
    return { name, surname, add: within(modal()).getByRole('button', { name: 'Add Person' }) };
}

async function openDetails(name) {
    await click(within(peopleList()).getByText(name));
    const panel = document.querySelector('.detail-panel');
    const [first] = panel.querySelectorAll('input.form-input');
    return { panel, first, save: within(panel).getByRole('button', { name: 'Save Changes' }) };
}

describe('names', () => {
    test('names are trimmed, and all-space names cannot be added', async () => {
        await openApp();
        const { name, surname, add } = await openAddPerson();
        await type(name, '   ');
        await type(surname, 'Hale');
        expect(add.disabled).toBe(true);
        await type(name, '  Rose  ');
        await type(surname, '  Hale ');
        await click(add);
        const added = Object.values(saved().people).find(p => p.surname === 'Hale');
        expect(added.name).toBe('Rose');
    });

    test('emoji, Arabic and very long names save and show, marked dir="auto"', async () => {
        const long = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(5);
        await openApp();
        for (const [first, last] of [
            ['🌸 Rosé', 'Hale'],
            ['محمد', 'علي'],
            [long, 'Hale'],
        ]) {
            const { name, surname, add } = await openAddPerson();
            await type(name, first);
            await type(surname, last);
            await click(add);
        }
        const list = peopleList();
        expect(within(list).getByText('🌸 Rosé Hale')).toBeTruthy();
        const arabic = within(list).getByText('محمد علي');
        expect(arabic.getAttribute('dir')).toBe('auto');
        expect(within(list).getByText(`${long} Hale`)).toBeTruthy();
        expect(Object.values(saved().people).map(p => p.name)).toEqual(expect.arrayContaining(['محمد', long]));
    });

    test('names and notes cannot go past their length limit', async () => {
        await openApp();
        const { name } = await openAddPerson();
        expect(name.getAttribute('maxLength')).toBe('200');
        await click(within(modal()).getByRole('button', { name: 'Cancel' }));
        const { panel } = await openDetails('Bob Smith');
        expect(panel.querySelector('textarea').getAttribute('maxLength')).toBe('50000');
    });

    test('clearing a first name in the details is refused with a plain message', async () => {
        await openApp();
        const { panel, first, save } = await openDetails('Bob Smith');
        await type(first, '   ');
        await click(save);
        expect(within(panel).getByRole('alert').textContent).toBe('Enter a first name.');
        expect(saved().people[2].name).toBe('Bob');
    });

    test('a new tree needs a name', async () => {
        await openApp(null);
        window.prompt = vi.fn(() => '   ');
        await click(screen.getByRole('button', { name: /Create New Tree/ }));
        expect(window.alert).toHaveBeenCalledWith('Enter a name for the tree.');
        expect(localStorage.getItem(KEY)).toBeNull();
    });
});

describe('adding the same thing twice', () => {
    test('a double click adds one person', async () => {
        await openApp();
        const { name, surname, add } = await openAddPerson();
        await type(name, 'Rose');
        await type(surname, 'Hale');
        await click(add);
        await click(add);
        expect(Object.keys(saved().people)).toHaveLength(5);
    });

    test('the same name and birth date asks first, and adds nothing on no', async () => {
        await openApp();
        window.confirm = vi.fn(() => false);
        const { name, surname, add } = await openAddPerson();
        await type(name, 'bob');
        await type(surname, ' SMITH');
        await click(add);
        expect(window.confirm).toHaveBeenCalledWith(expect.stringMatching(/^bob SMITH is already in the tree/));
        expect(Object.keys(saved().people)).toHaveLength(4);
    });

    test('the same partners cannot be added as a second relationship', async () => {
        await openApp();
        await click(screen.getAllByRole('button', { name: /Add relationship/i })[0]);
        const [first, second] = within(modal()).getAllByRole('listbox');
        await type(first, '2');
        await type(second, '1');
        await click(within(modal()).getByRole('button', { name: 'Add Relationship' }));
        expect(within(modal()).getByRole('alert').textContent).toMatch(/already have a relationship/);
        expect(saved().mariages).toHaveLength(2);
    });
});

describe('two tabs on the same saved tree', () => {
    test('a change saved in another tab shows here and is not undone by the next change here', async () => {
        await openApp();
        const other = sampleTree();
        other.people[5] = { name: 'Eve', surname: 'Jones', events: [] };
        await saveFromOtherTab(other);
        expect(within(peopleList()).getByText('Eve Jones')).toBeTruthy();

        const { name, surname, add } = await openAddPerson();
        await type(name, 'Rose');
        await type(surname, 'Hale');
        await click(add);
        const names = Object.values(saved().people).map(p => p.name);
        expect(names).toEqual(expect.arrayContaining(['Eve', 'Rose']));
    });

    test('an edit open on a person changed elsewhere is not saved over the change', async () => {
        await openApp();
        const { panel, first } = await openDetails('Bob Smith');
        await type(first, 'Robert');

        const other = sampleTree();
        other.people[2] = { ...other.people[2], name: 'Bobby', updatedAt: '2026-12-28T01:00:00.000Z' };
        await saveFromOtherTab(other);

        expect(within(panel).getByRole('alert').textContent).toMatch(/changed in another tab or window/);
        expect(within(panel).getByRole('button', { name: 'Save Changes' }).disabled).toBe(true);
        expect(saved().people[2].name).toBe('Bobby');

        await click(within(panel).getByRole('button', { name: 'Reload' }));
        expect(document.querySelector('.detail-panel input.form-input').value).toBe('Bobby');
    });

    test('with no edits typed, the details take up the other tab’s change', async () => {
        await openApp();
        const { panel } = await openDetails('Bob Smith');
        const other = sampleTree();
        other.people[2] = { ...other.people[2], name: 'Bobby' };
        await saveFromOtherTab(other);
        expect(within(panel).queryByRole('alert')).toBeNull();
        expect(panel.querySelector('input.form-input').value).toBe('Bobby');
    });

    test('a save missed by this tab is never written over; a banner offers the latest', async () => {
        await openApp();
        const other = sampleTree();
        other.name = 'Saved elsewhere';
        // Another tab saved, but this tab heard nothing (it was asleep).
        localStorage.setItem(KEY, JSON.stringify(other));

        const { name, surname, add } = await openAddPerson();
        await type(name, 'Rose');
        await type(surname, 'Hale');
        await click(add);
        expect(saved().name).toBe('Saved elsewhere');
        const banner = document.querySelector('.storage-banner');
        expect(banner.textContent).toMatch(/changed in another tab or window/);

        await click(within(banner).getByRole('button', { name: 'Load the latest version' }));
        expect(document.querySelector('.storage-banner')).toBeNull();
        expect(screen.getByText('Saved elsewhere')).toBeTruthy();
    });

    test('a relationship changed elsewhere is not saved over', async () => {
        await openApp();
        await click(screen.getAllByRole('button', { name: /Edit relationship/i })[0]);
        await type(within(modal()).getAllByRole('listbox')[0], '1');

        const other = sampleTree();
        other.mariages[1] = ['4', '3'];
        await saveFromOtherTab(other);

        await click(within(modal()).getByRole('button', { name: /Delete/ }));
        expect(within(modal()).getByRole('alert').textContent).toMatch(/changed in another tab or window/);
        expect(saved().mariages[1]).toEqual(['4', '3']);
    });
});

test('storage that refuses to save shows a plain message and a retry', async () => {
    await openApp();
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    const { name, surname, add } = await openAddPerson();
    await type(name, 'Rose');
    await type(surname, 'Hale');
    await click(add);
    const banner = document.querySelector('.storage-banner');
    expect(banner.textContent).toMatch(/could not save your latest change/);

    setItem.mockRestore();
    await click(within(banner).getByRole('button', { name: 'Try again' }));
    expect(document.querySelector('.storage-banner')).toBeNull();
    expect(Object.keys(saved().people)).toHaveLength(5);
});
