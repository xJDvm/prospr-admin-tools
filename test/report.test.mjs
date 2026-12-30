import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgetRows } from './fixtures.mjs';
import { loadScripts, plain } from './load-script.mjs';

const library = loadScripts(['Config', 'BudgetParser', 'ReportModel', 'ReportSheet', 'EmailDraft'].map((name) => `library/${name}.js`));
const report = () => library.buildReport_(library.parseBudget_(budgetRows()), { month: 'Jan', year: '2025' });
const category = (name) => report().categories.find((candidate) => candidate.name === name);

test('reads every category with its totals and items', () => {
  const { categories, totals } = library.parseBudget_(budgetRows());
  assert.deepEqual(plain(categories.map(({ name, kind }) => [name, kind])), [
    ['Person 1', 'income'], ['Shelter', 'expense'], ['Food & Supplies', 'expense'],
    ['Holiday', 'expense'], ['Other Expenses', 'expense'], ['Savings', 'savings'],
  ]);
  assert.equal(categories[1].items.length, 3);
  assert.deepEqual(plain(totals['Total Expenses']), { planned: 3800, actual: 4510 });
});

test('explains a deviation like the example in the assignment', () => {
  const shelter = category('Shelter');
  assert.equal(shelter.explanation, 'Shelter is over budget by 20%.');
  assert.deepEqual(plain(shelter.drivers.map(library.describeDriver_)), ['Landscaping: $2,000 (Actual) vs $1,000 (Planned)']);
});

test('leaves out empty categories and does not flag small deviations', () => {
  assert.equal(category('Holiday'), undefined);
  assert.equal(category('Food & Supplies').flagged, false);
});

test('needs both the percentage and the minimum amount', () => {
  const significant = (planned, actual) => library.isSignificant_(library.compare_({ planned, actual }));
  assert.equal(significant(1000, 1150), true);
  assert.equal(significant(1000, 1149), false);
  assert.equal(significant(10, 40), false);
  assert.equal(significant(0, 50), true);
});

test('does not invent a percentage when nothing was planned', () => {
  const other = category('Other Expenses');
  assert.equal(other.ratio, null);
  assert.equal(other.explanation, 'Other Expenses was not planned: $90.');
});

test('knows which deviations are good news', () => {
  assert.equal(category('Shelter').favorable, false);
  assert.equal(category('Person 1').favorable, false);
  assert.equal(category('Savings').favorable, false);
  assert.equal(library.isFavorable_('expense', -100), true);
});

test('reports the exact cell when an amount is not a number', () => {
  const rows = budgetRows();
  rows[10][5] = '#REF!';
  assert.throws(() => library.parseBudget_(rows), /Cell F11 .*#REF!/);
});

test('fails when a total row is missing instead of mixing categories', () => {
  const rows = budgetRows().filter((row) => row[1] !== 'Total Shelter');
  assert.throws(() => library.parseBudget_(rows), /expected "Total Shelter"/);
});

test('sheet rows are rectangular and labels cannot become formulas', () => {
  const rows = library.buildReportRows_(report());
  assert.ok(rows.every((row) => row.values.length === 5));
  assert.equal(library.asPlainText_('=IMPORTXML("x")'), '\'=IMPORTXML("x")');
});

test('email escapes client labels', () => {
  const rows = budgetRows();
  rows[10][2] = '<img src=x>';
  const html = library.buildEmailHtml_(library.buildReport_(library.parseBudget_(rows), { month: 'Jan', year: '2025' }));
  assert.ok(html.includes('&lt;img src=x&gt;'));
  assert.ok(!html.includes('<img'));
});
