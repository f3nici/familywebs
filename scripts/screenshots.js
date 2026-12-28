// Screenshots of a made-up family for review: the welcome screen and the tree,
// light and dark, desktop and phone. Run by .github/workflows/screenshots.yml
// against a built copy served by `vite preview`:
//
//     node scripts/screenshots.js http://127.0.0.1:4173/ screenshots
//
// Needs the playwright package and Chromium, which the workflow installs. Fails
// if the page logs an error.
//
// Then checks the layout with awkward names (Arabic, emoji, one very long
// word) at 320px wide, a phone on its side and 200% zoom (STANDARDS.md
// section 10), and fails if anything scrolls sideways or is cut off.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const BASE = process.argv[2] || 'http://127.0.0.1:4173/';
const OUT = process.argv[3] || 'screenshots';

const VIEWPORTS = {
    desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
    phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

const born = date => [{ type: '$_BIRTH', dateStart: date }];

// Nobody real: three generations with a remarriage and a single parent.
const DEMO_TREE = {
    id: 'demo-hale',
    name: 'Hale Family',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    credits: '',
    events: [],
    attributes: [],
    homePerson: '5',
    people: {
        1: { name: 'Arthur', surname: 'Hale', gender: 'MALE', events: born('1931-04-02') },
        2: { name: 'Mary', surname: 'Hale', surnameAssumed: 'Brook', gender: 'FEMALE', events: born('1934-09-17') },
        3: { name: 'Peter', surname: 'Hale', gender: 'MALE', events: born('1958-06-11') },
        4: { name: 'Clara', surname: 'Hale', surnameAssumed: 'West', gender: 'FEMALE', events: born('1960-02-28') },
        5: { name: 'Rose', surname: 'Hale', gender: 'FEMALE', events: born('1986-12-05') },
        6: { name: 'James', surname: 'Hale', gender: 'MALE', events: born('1989-03-21') },
        7: { name: 'Helen', surname: 'Marsh', gender: 'FEMALE', events: born('1963-08-30') },
        8: { name: 'Nina', surname: 'Hale', gender: 'FEMALE', events: born('1997-10-14') },
        9: { name: 'Tom', surname: 'Hale', gender: 'MALE', events: born('1962-01-09') },
        10: { name: 'Lucy', surname: 'Hale', gender: 'FEMALE', events: born('1994-05-03') },
    },
    mariages: [
        ['1', '2', '3', '9'],
        ['3', '4', '5', '6'],
        ['3', '7', '8'],
        ['9', null, '10'],
    ],
};

async function shoot(browser, { theme, device, screen, tree }) {
    const context = await browser.newContext({ ...VIEWPORTS[device], colorScheme: theme });
    await context.addInitScript(
        ([choice, data]) => {
            localStorage.setItem('familyTreeTheme', choice);
            if (data) localStorage.setItem('familyTreeData', data);
        },
        [theme, tree ? JSON.stringify(tree) : null],
    );
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
        if (message.type() === 'error') errors.push(message.text());
    });

    await page.goto(BASE);
    if (tree) {
        await page.locator('.react-flow__node').first().waitFor();
    } else {
        await page.getByText('Create New Tree').waitFor();
    }
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);

    const file = join(OUT, `${screen}-${theme}-${device}.png`);
    await page.screenshot({ path: file });
    await context.close();
    if (errors.length) throw new Error(`${file}: the page logged errors:\n${errors.join('\n')}`);
    console.log(`saved ${file}`);
}

// Made up too: names that tend to break layouts.
const LONG_WORD = 'Wolfeschlegelsteinhausenbergerdorffwelchevoralternwarengewissenhaft';
const EDGE_TREE = {
    ...DEMO_TREE,
    id: 'demo-edge',
    name: 'عائلة Hale 🌳 with a very long tree name that keeps going and going',
    homePerson: '1',
    people: {
        ...DEMO_TREE.people,
        1: { name: 'محمد', surname: 'الهاشمي', gender: 'MALE', events: born('1931-04-02') },
        2: { name: '🌸 Rosé', surname: 'Hale', surnameAssumed: 'Brook', gender: 'FEMALE', events: born('1934-09-17') },
        3: {
            name: LONG_WORD,
            surname: LONG_WORD,
            gender: 'MALE',
            events: [{ type: '$_BIRTH', dateStart: '1958-06-11', comment: LONG_WORD.repeat(3) }],
            information: `${LONG_WORD.repeat(4)}\n\n${'A long note about the family. '.repeat(400)}`,
        },
    },
};

const LAYOUTS = {
    narrow: { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    landscape: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    // A 1280x800 window at 200% zoom lays out like 640x400 CSS pixels.
    zoom200: { viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 },
};

/** Things wider than the window, or sticking out of it, as readable lines. */
function findOverflow(page, scope) {
    return page.evaluate(selector => {
        const problems = [];
        const width = window.innerWidth;
        const root = document.documentElement;
        if (root.scrollWidth > width + 1) problems.push(`the page scrolls sideways (${root.scrollWidth}px)`);
        document.querySelectorAll(selector).forEach(area => {
            if (area.scrollWidth > area.clientWidth + 1) {
                problems.push(`${area.className} is wider than its box (${area.scrollWidth} > ${area.clientWidth})`);
            }
            area.querySelectorAll('*').forEach(element => {
                const box = element.getBoundingClientRect();
                if (box.width === 0 || box.height === 0) return;
                if (box.left < -1 || box.right > width + 1) {
                    problems.push(`${element.tagName.toLowerCase()}.${element.className} sticks out of the window`);
                }
            });
        });
        return problems;
    }, scope);
}

async function checkLayout(browser, name) {
    const context = await browser.newContext({ ...LAYOUTS[name], colorScheme: 'light' });
    await context.addInitScript(data => localStorage.setItem('familyTreeData', data), JSON.stringify(EDGE_TREE));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));

    await page.goto(BASE);
    await page.locator('.react-flow__node').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    const problems = (await findOverflow(page, '.header')).map(line => `header: ${line}`);
    await page.screenshot({ path: join(OUT, `edge-${name}-tree.png`) });

    // View only, so the details show every name, note and event as text.
    await page.getByRole('switch').click();

    await page.getByRole('button', { name: 'People', exact: true }).click();
    await page.locator('.sidebar.mobile-open').waitFor();
    await page.waitForTimeout(400);
    problems.push(...(await findOverflow(page, '.sidebar')).map(line => `people list: ${line}`));
    await page.screenshot({ path: join(OUT, `edge-${name}-people.png`) });

    await page.locator('.person-item', { hasText: LONG_WORD }).click();
    await page.locator('.detail-panel.mobile-open').waitFor();
    await page.waitForTimeout(400);
    problems.push(...(await findOverflow(page, '.detail-panel')).map(line => `details: ${line}`));
    await page.screenshot({ path: join(OUT, `edge-${name}-details.png`) });

    await context.close();
    if (errors.length) problems.push(`the page logged errors: ${errors.join('; ')}`);
    if (problems.length) throw new Error(`Layout at ${name}:\n${problems.join('\n')}`);
    console.log(`layout ok at ${name}`);
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
    for (const theme of ['light', 'dark']) {
        for (const device of Object.keys(VIEWPORTS)) {
            await shoot(browser, { theme, device, screen: 'welcome' });
            await shoot(browser, { theme, device, screen: 'tree', tree: DEMO_TREE });
        }
    }
    const failures = [];
    for (const name of Object.keys(LAYOUTS)) {
        await checkLayout(browser, name).catch(error => failures.push(error.message));
    }
    if (failures.length) throw new Error(failures.join('\n\n'));
} finally {
    await browser.close();
}
