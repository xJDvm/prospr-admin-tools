import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { buildBudgetRows, createClients } from '../demo/public/sample-data.js';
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
