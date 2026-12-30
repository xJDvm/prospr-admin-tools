import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { budgetRows } from './fixtures.mjs';
import { loadScripts, plain } from './load-script.mjs';

const urlOf = (letter) => `https://docs.google.com/spreadsheets/d/${letter.repeat(30)}/edit`;
const LIBRARY = ['Config', 'BudgetParser', 'ReportModel', 'ReportSheet', 'EmailDraft', 'Main'].map((name) => `library/${name}.js`);

let month;
let rows;
let drafts;
let library;

const client = {
  getSheetByName: (name) => (name === 'Monthly Budget' ? {
    getRange: (cell) => ({
      getValue: () => month,
      setValue: (value) => { month = value; },
      getDisplayValue: () => (cell === 'F3' ? month : '2025'),
    }),
    getDataRange: () => ({ getValues: () => rows }),
  } : null),
};

beforeEach(() => {
  month = 'Mar';
  rows = budgetRows();
  drafts = [];
  library = loadScripts(LIBRARY, {
    SpreadsheetApp: { flush: () => {} },
    GmailApp: { createDraft: (recipient, subject) => drafts.push([recipient, subject]) },
  });
  library.writeReportSheet_ = () => {};
});

test('reports the requested month and restores the one the client had chosen', () => {
  library.createReportForPeriod(client, { month: 'Jan', year: '2025' }, 'client@example.com');
  assert.deepEqual(drafts, [['client@example.com', 'Your monthly budget report - Jan 2025']]);
  assert.equal(month, 'Mar');
});

test('creates no draft for a year outside the plan, and still restores the month', () => {
  assert.throws(() => library.createReportForPeriod(client, { month: 'Dec', year: '2026' }, ''), /covers Dec 2025, not Dec 2026/);
  assert.deepEqual(drafts, []);
  assert.equal(month, 'Mar');
});

test('creates no draft for a month without transactions or with a wrong email', () => {
  assert.throws(() => library.createReportForPeriod(client, { month: 'Jan', year: '2025' }, 'not an email'), /not valid/);
  rows = budgetRows().map((row) => row.map((value, column) => (column === 5 && typeof value === 'number' ? 0 : value)));
  assert.throws(() => library.createReportForPeriod(client, { month: 'Jan', year: '2025' }, ''), /no transactions/);
  assert.deepEqual(drafts, []);
});

function loadRegistry({ values, today, createReport = () => {}, done = {} }) {
  const writes = {};
  const properties = new Map(Object.entries(done).map(([letter, key]) => [`lastReport:${letter.repeat(30)}`, key]));
  const range = (rowNumber, column) => ({
    getValues: () => values,
    setNumberFormat() { return this; },
    clearContent() { return this.setValues([['', '']]); },
    setValues([[period, result]]) { writes[`${rowNumber}:${column}`] = period; writes[`${rowNumber}:${column + 1}`] = result; return this; },
  });
  const RealDate = Date;
  class FixedDate extends RealDate {
    constructor(...parts) { super(...(parts.length ? parts : [today])); }
  }
  const reported = [];
  const registry = loadScripts(['Config', 'Registry', 'ProjectFiles', 'MonthlyReports'].map((name) => `deployer/${name}.js`), {
    console: { error: () => {} },
    Date: FixedDate,
    LockService: { getDocumentLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    SpreadsheetApp: {
      flush: () => {},
      openById: (id) => id,
      getActive: () => ({ getSheetByName: () => ({ getLastRow: () => values.length + 1, getRange: range }) }),
    },
    PropertiesService: { getDocumentProperties: () => ({
      getProperty: (key) => properties.get(key) ?? null, setProperty: (key, value) => properties.set(key, value),
    }) },
    ProsprAdmin: { createReportForPeriod: (id, period, email) => { reported.push([id[0], period, email]); createReport(id); } },
  });
  return { registry, reported, writes };
}

const row = (letter, wantsReport) => [letter, urlOf(letter), '', '', '', '', wantsReport, `${letter}@example.com`, '', ''];

test('the schedule covers only checked clients that lack last month', () => {
  const { registry, reported, writes } = loadRegistry({
    values: [row('a', true), row('b', false), row('c', true), row('d', '')], today: new Date(2025, 1, 3, 6), done: { c: '2025-01' },
  });
  registry.runScheduledReports();
  assert.deepEqual(plain(reported), [['a', { month: 'Jan', year: '2025' }, 'a@example.com']]);
  assert.equal(writes['2:9'], '2025-01');
});

test('the schedule waits for the first days of the month', () => {
  const { registry, reported } = loadRegistry({ values: [row('a', true)], today: new Date(2025, 1, 2, 6) });
  registry.runScheduledReports();
  assert.deepEqual(reported, []);
});

test('a failing client does not stop the others and is retried the next day', () => {
  const { registry, reported, writes } = loadRegistry({
    values: [row('a', true), row('b', true)], today: new Date(2025, 1, 3, 6),
    createReport: (id) => { if (id[0] === 'a') throw new Error('No access'); },
  });
  registry.runScheduledReports();
  assert.equal(reported.length, 2);
  assert.equal(writes['2:9'], '');
  assert.match(writes['2:10'], /Error: No access/);
  assert.equal(writes['3:9'], '2025-01');
});

test('repeating an old month does not create last month again', () => {
  const { registry, reported } = loadRegistry({ values: [row('a', true)], today: new Date(2025, 5, 3, 6) });
  registry.runScheduledReports();
  registry.runReports_(registry.parsePeriod_('2025-01'), () => true);
  registry.runScheduledReports();
  assert.deepEqual(reported.map(([, period]) => period.month), ['May', 'Jan']);
});

test('clears the previous results of every selected client before starting', () => {
  let writesAtStart;
  const loaded = loadRegistry({
    values: [row('a', true), row('b', true)], today: new Date(2025, 1, 3, 6),
    createReport: () => { writesAtStart ??= { ...loaded.writes }; },
  });
  loaded.registry.runScheduledReports();
  assert.deepEqual(writesAtStart, { '2:9': '', '2:10': '', '3:9': '', '3:10': '' });
});

test('January reports December of the previous year', () => {
  const { registry } = loadRegistry({ values: [], today: new Date(2027, 0, 3) });
  assert.deepEqual(plain(registry.previousPeriod_(new Date(2027, 0, 3))), { key: '2026-12', month: 'Dec', year: '2026' });
  assert.throws(() => registry.parsePeriod_('2025-13'), /YYYY-MM/);
});

test('the daily check is created only once', () => {
  const { registry } = loadRegistry({ values: [], today: new Date() });
  const triggers = [];
  const builder = { timeBased: () => builder, everyDays: () => builder, atHour: () => builder,
    create: () => triggers.push({ getHandlerFunction: () => 'runScheduledReports' }) };
  registry.ScriptApp = { getProjectTriggers: () => triggers, newTrigger: () => builder };
  registry.scheduleReports_();
  registry.scheduleReports_();
  assert.equal(triggers.length, 1);
});

test('the schedule does nothing with an empty registry', () => {
  const { registry, reported } = loadRegistry({ values: [], today: new Date(2025, 1, 3, 6) });
  registry.runScheduledReports();
  assert.deepEqual(reported, []);
});

test('every menu item of the registry points to a function that exists', () => {
  const read = (name) => readFileSync(new URL(`../deployer/${name}.js`, import.meta.url), 'utf8');
  const code = ['Registry', 'Deployer', 'MonthlyReports'].map(read).join('\n');
  const names = [...code.matchAll(/addItem\('[^']+', '(\w+)'\)/g)].map((match) => match[1]);
  assert.equal(names.length, 4);
  names.forEach((name) => assert.match(code, new RegExp(`function ${name}\\(`)));
});

test('checkboxes appear only next to a client and keep their value', () => {
  const { registry } = loadRegistry({ values: [], today: new Date() });
  registry.SpreadsheetApp.newDataValidation = () => ({ requireCheckbox: () => ({ build: () => 'checkbox' }) });
  const result = {};
  const columns = { 1: [['Ana'], [''], ['Luis']], 7: [[true], [false], ['']] };
  registry.refreshCheckboxes_({
    getMaxRows: () => 4,
    getRange: (row, column) => ({
      getValues: () => columns[column],
      setDataValidations: (rules) => { result.rules = plain(rules); },
      setValues: (values) => { result.values = plain(values); },
    }),
  });
  assert.deepEqual(result, { rules: [['checkbox'], [null], ['checkbox']], values: [[true], [''], [false]] });
});
