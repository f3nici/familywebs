// Screenshots of a made-up family for review: the welcome screen and the tree,
// light and dark, desktop and phone. Run by .github/workflows/screenshots.yml
// against a built copy served by `vite preview`:
//
//     node scripts/screenshots.js http://127.0.0.1:4173/ screenshots
//
// Needs the playwright package and Chromium, which the workflow installs. Fails
// if the page logs an error.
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

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
    for (const theme of ['light', 'dark']) {
        for (const device of Object.keys(VIEWPORTS)) {
            await shoot(browser, { theme, device, screen: 'welcome' });
            await shoot(browser, { theme, device, screen: 'tree', tree: DEMO_TREE });
        }
    }
} finally {
    await browser.close();
}
