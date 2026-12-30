import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { loadScripts } from './load-script.mjs';

const SPREADSHEET_ID = 'a'.repeat(30);
let calls;
let remoteFiles;
let failUpload;
let deployer;

beforeEach(() => {
  calls = [];
  remoteFiles = [];
  failUpload = false;
  const respond = (code, body) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body) });
  deployer = loadScripts(['Config', 'Registry', 'ScriptApi', 'ProjectFiles', 'Deployer'].map((name) => `deployer/${name}.js`), {
    SpreadsheetApp: { openById: () => ({ getName: () => 'Client plan' }) },
    ScriptApp: { getOAuthToken: () => 'token' },
    Utilities: { sleep: () => {} },
    HtmlService: { createTemplateFromFile: (name) => ({
      getRawContent: () => readFileSync(new URL(`../deployer/${name}.html`, import.meta.url), 'utf8'),
    }) },
    UrlFetchApp: { fetch: (url, options) => {
      calls.push(options.method);
      if (options.method === 'post') return respond(200, { scriptId: 'new-script' });
      if (options.method === 'get') return respond(200, { files: remoteFiles });
      if (failUpload) return respond(403, { error: { message: 'denied' } });
      remoteFiles = JSON.parse(options.payload).files;
      return respond(200, { files: remoteFiles });
    } },
  });
});

const deploy = (options) => deployer.deployClient_({
  spreadsheetId: SPREADSHEET_ID, scriptId: '', files: deployer.buildClientFiles_(), isPreview: false, saveScriptId: () => {}, ...options,
});

test('installs once and then reports that the client is up to date', () => {
  let savedId;
  assert.equal(deploy({ saveScriptId: (id) => { savedId = id; } }).status, 'Installed');
  assert.equal(savedId, 'new-script');
  assert.equal(deploy({ scriptId: savedId }).status, 'Up to date');
  assert.equal(calls.filter((method) => method === 'post').length, 1);
});

test('preview never writes', () => {
  assert.equal(deploy({ isPreview: true }).status, 'Will install');
  assert.deepEqual(calls, []);
});

test('saves the new project ID even when the upload fails', () => {
  failUpload = true;
  let savedId;
  assert.throws(() => deploy({ saveScriptId: (id) => { savedId = id; } }), /403: denied/);
  assert.equal(savedId, 'new-script');
});

test('links the shared library at a fixed version', () => {
  const manifest = JSON.parse(deployer.buildClientFiles_()[0].source);
  assert.equal(manifest.dependencies.libraries[0].userSymbol, 'ProsprAdmin');
  assert.equal(manifest.dependencies.libraries[0].developmentMode, false);
  const own = JSON.parse(readFileSync(new URL('../deployer/appsscript.json', import.meta.url), 'utf8')).dependencies.libraries[0];
  assert.equal(own.libraryId, manifest.dependencies.libraries[0].libraryId);
  assert.equal(own.version, manifest.dependencies.libraries[0].version);
});

test('accepts only spreadsheet URLs', () => {
  assert.equal(deployer.parseSpreadsheetId_(`https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit#gid=0`), SPREADSHEET_ID);
  assert.throws(() => deployer.parseSpreadsheetId_('https://example.com/spreadsheets/d/abc'), /not valid/);
});

const urlOf = (letter) => `https://docs.google.com/spreadsheets/d/${letter.repeat(30)}/edit`;

test('starts with the clients that have waited the longest', () => {
  const clients = deployer.readClients_([
    ['A', urlOf('a'), 'x', 'Up to date', new Date(2000), ''],
    ['', '', '', '', '', ''],
    ['B', urlOf('b'), '', 'Pending', '', ''],
    ['C', urlOf('c'), 'z', 'Up to date', new Date(1000), ''],
  ]);
  assert.deepEqual([...clients.map((client) => client.rowNumber)], [4, 5, 2]);
});

test('does not install in a spreadsheet that is repeated in the list', () => {
  const clients = deployer.readClients_([['A', urlOf('a'), '', '', '', ''], ['A again', urlOf('a'), '', '', '', '']]);
  const results = clients.map((client) => deployer.tryDeployClient_({}, client, [], false).status);
  assert.deepEqual([...results], ['Error', 'Error']);
  assert.deepEqual(calls, []);
});
