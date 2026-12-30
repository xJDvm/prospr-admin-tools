import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { readClientList } from '../demo/public/client-list.js';
import { buildBudgetRows, createClients, createImportedClient } from '../demo/public/sample-data.js';
import { nextRunDate } from '../demo/public/schedule.js';
import { TRANSLATIONS } from '../demo/public/translations.js';
import { DEMO_SOURCES } from '../scripts/build-demo.mjs';
import { loadScripts, plain } from './load-script.mjs';

const app = loadScripts(DEMO_SOURCES);
const reportFor = (client, month) => plain(app.buildReport_(app.parseBudget_(buildBudgetRows(client, month)), { month: 'Nov', year: '2026' }));

test('the real report code accepts every sample client except the one with a broken cell', () => {
  const failures = createClients().filter((client) => {
    try {
      return !reportFor(client, 11).categories.length;
    } catch (error) {
      assert.match(error.message, /^Cell F\d+ should contain a number but contains "pending"\.$/);
      return true;
    }
  });
  assert.deepEqual(failures.map((client) => client.name), ['Tanaka and Moore']);
});

test('each month shows at least one explained deviation', () => {
  const [client] = createClients();
  for (const month of [9, 10, 11]) {
    const flagged = reportFor(client, month).categories.filter((category) => category.flagged);
    assert.ok(flagged.length > 0 && flagged.every((category) => category.drivers.length > 0), `month ${month}`);
  }
});

test('the page loads the same source files that the build copies', () => {
  const html = readFileSync(new URL('../demo/public/index.html', import.meta.url), 'utf8');
  const loaded = [...html.matchAll(/src="source\/([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(loaded, DEMO_SOURCES);
  DEMO_SOURCES.forEach((file) => assert.ok(existsSync(new URL(`../demo/public/source/${file}`, import.meta.url)), file));
});

const LINK = 'https://docs.google.com/spreadsheets/d/';
const urlPattern = vm.runInContext('SPREADSHEET_URL', app);
const readList = (text, existingIds) => readClientList(text, { urlPattern, existingIds });

test('the template loads without problems', () => {
  const template = readFileSync(new URL('../demo/public/client-list-template.csv', import.meta.url), 'utf8');
  const { clients, problems } = readList(template);
  assert.deepEqual(problems, []);
  assert.deepEqual(clients.map(({ name, details }) => [name, details]), [
    ['Garcia Family', 'Prefers email in Spanish'], ['Northside Studio', ''], ['Lee, Amara', 'New client, started in December'],
  ]);
});

test('the Spanish template loads without problems', () => {
  const { clients, problems } = readList(readFileSync(new URL('../demo/public/client-list-template-es.csv', import.meta.url), 'utf8'));
  assert.deepEqual(problems, []);
  assert.deepEqual(clients.map((client) => client.details), ['Prefiere el correo en español', '', 'Clienta nueva; empezó en diciembre']);
});

test('both languages have every text that the page and its code use', () => {
  const { en, es } = TRANSLATIONS;
  assert.deepEqual(Object.keys(es), Object.keys(en));
  Object.keys(en).forEach((key) => assert.equal(`${typeof es[key]} ${es[key].length > 0 && typeof es[key] === 'function' ? es[key].length : ''}`, `${typeof en[key]} ${typeof en[key] === 'function' ? en[key].length : ''}`, key));

  const read = (file) => readFileSync(new URL(`../demo/public/${file}`, import.meta.url), 'utf8');
  const inPage = [...read('index.html').matchAll(/data-(?:text|label|tip-text|link)="([^"]+)"/g)];
  const inCode = ['app.js', 'import-dialog.js', 'report-dialog.js', 'i18n.js'].flatMap((file) => [...read(file).matchAll(/\bt\('([^']+)'/g)]);
  [...inPage, ...inCode].forEach(([, key]) => assert.ok(Object.hasOwn(en, key), key));
});

test('a list accepts Spanish Excel files, other column orders and plain links', () => {
  const id = 'a'.repeat(24);
  assert.deepEqual(readList(`\uFEFFenlace;nombre\r\n${LINK}${id}/edit;Ana\r\n`).clients.map(({ name, spreadsheetId }) => [name, spreadsheetId]), [['Ana', id]]);
  assert.equal(readList(`${LINK}${id}/edit\n\n${LINK}${'b'.repeat(24)}/edit?gid=0\n`).clients.length, 2);
  assert.equal(readList(`Ana,${LINK}${id}`).clients[0].name, 'Ana');
});

test('a list explains each row it cannot load and keeps the rest', () => {
  const id = 'c'.repeat(24);
  const text = `name,link\n"Two\nlines",${LINK}${id}\nNo link,\nOther site,https://example.com/a\nRepeated,${LINK}${id}/edit\nKnown,${LINK}${'d'.repeat(24)}`;
  const { clients, problems } = readList(text, ['d'.repeat(24)]);
  assert.deepEqual(clients.map((client) => client.name), ['Two\nlines']);
  assert.deepEqual(problems.map(({ line, problem }) => [line, problem]), [
    [4, 'missingLink'], [5, 'invalidLink'], [6, 'repeatedLink'], [7, 'repeatedLink'],
  ]);
});

test('every imported client gets a report from the real code', () => {
  for (let position = 0; position < 6; position += 1) {
    const client = createImportedClient({ name: '', spreadsheetId: 'x', details: '' }, position);
    assert.ok(reportFor(client, 11).categories.length, `position ${position}`);
  }
});

test('the next automatic run is this month until its day passes', () => {
  const next = (month, date, day) => { const run = nextRunDate(new Date(2026, month, date), day); return [run.getFullYear(), run.getMonth(), run.getDate()]; };
  assert.deepEqual(next(11, 2, 3), [2026, 11, 3]);
  assert.deepEqual(next(11, 3, 3), [2026, 11, 3]);
  assert.deepEqual(next(11, 30, 3), [2027, 0, 3]);
});
