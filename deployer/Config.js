const DEPLOY_CONFIG = Object.freeze({
  library: Object.freeze({
    symbol: 'ProsprAdmin',
    id: '11e1pTuYighRGiXEVIF2gGulfGyHP8gagYEYd1xpTe9YHQ5kxEorzc75W',
    version: '2',
  }),
  projectTitle: 'Prospr Admin Tools',
  registrySheet: 'Clients',
  // Apps Script stops at 6 minutes. Stopping earlier leaves every row in a known state.
  maxRunMs: 5 * 60 * 1000,
});

const REGISTRY_HEADERS = Object.freeze(['Client', 'Spreadsheet URL', 'Script ID', 'Status', 'Last run', 'Details']);
const REGISTRY_COLUMNS = Object.freeze({ client: 1, url: 2, scriptId: 3, status: 4, lastRun: 5 });
const REGISTRY_WIDTHS = Object.freeze([180, 320, 200, 110, 110, 420]);
const SPREADSHEET_URL = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]{20,})(?:[/?#]|$)/;
