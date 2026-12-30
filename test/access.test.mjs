import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { loadScripts } from './load-script.mjs';

let access;
let properties;
let spreadsheetId;

beforeEach(() => {
  properties = new Map([['ADMIN_CODE', 'correct-code']]);
  const cache = new Map();
  spreadsheetId = 'client-a';
  access = loadScripts(['library/Config.js', 'library/Access.js'], {
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (key) => properties.get(key) ?? null,
      setProperties: (values) => Object.entries(values).forEach(([key, value]) => properties.set(key, value)),
      deleteProperty: (key) => properties.delete(key),
    }) },
    CacheService: { getUserCache: () => ({
      get: (key) => cache.get(key) ?? null, put: (key, value) => cache.set(key, value), remove: (key) => cache.delete(key),
    }) },
    SpreadsheetApp: { getActive: () => ({ getId: () => spreadsheetId }) },
    Utilities: {
      Charset: { UTF_8: 'utf8' },
      getUuid: () => 'salt',
      computeHmacSha256Signature: (value, key) => createHmac('sha256', key).update(value).digest(),
      base64Encode: (bytes) => Buffer.from(bytes).toString('base64'),
    },
  });
  access.saveAdminCode();
});

test('keeps only the hash of the code', () => {
  assert.equal(properties.has('ADMIN_CODE'), false);
  assert.ok(![...properties.values()].includes('correct-code'));
});

test('opens a session only in the current spreadsheet', () => {
  assert.equal(access.tryUnlock_('correct-code').ok, true);
  assert.equal(access.isUnlocked_(), true);
  spreadsheetId = 'client-b';
  assert.equal(access.isUnlocked_(), false);
});

test('locking closes the session', () => {
  access.tryUnlock_('correct-code');
  access.closeSession_();
  assert.equal(access.isUnlocked_(), false);
});

test('blocks even the correct code after repeated failures', () => {
  for (let attempt = 0; attempt < 5; attempt += 1) assert.equal(access.tryUnlock_('wrong').ok, false);
  assert.match(access.tryUnlock_('correct-code').message, /Too many/);
});

test('every menu item and library call points to a function that exists', () => {
  const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const main = read('library/Main.js');
  const client = read('client/AdminMenu.js');
  const menuFunctions = [...main.matchAll(/addItem\('[^']+', '(\w+)'\)/g)].map((match) => match[1]);
  const libraryCalls = [...client.matchAll(/ProsprAdmin\.(\w+)\(/g)].map((match) => match[1]);
  assert.equal(menuFunctions.length, 4);
  menuFunctions.forEach((name) => assert.match(client, new RegExp(`function ${name}\\(`)));
  libraryCalls.forEach((name) => assert.match(main, new RegExp(`function ${name}\\(`)));
});
