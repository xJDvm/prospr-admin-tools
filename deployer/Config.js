const DEPLOY_CONFIG = Object.freeze({
  library: Object.freeze({
    symbol: 'ProsprAdmin',
    id: '11e1pTuYighRGiXEVIF2gGulfGyHP8gagYEYd1xpTe9YHQ5kxEorzc75W',
    version: '5',
  }),
  projectTitle: 'Prospr Admin Tools',
  metadataKey: 'prosprAdminScriptId',
  registrySheet: 'Clients',
  // Apps Script corta a los 6 minutos. Parar antes deja cada fila con un estado claro.
  maxRunMs: 5 * 60 * 1000,
});

const REPORT_CONFIG = Object.freeze({
  // Se espera al día 3 para que entren los últimos movimientos del banco.
  firstDayOfMonth: 3,
  hour: 6,
});

const REGISTRY_HEADERS = Object.freeze([
  'Client', 'Spreadsheet URL', 'Script ID', 'Status', 'Last run', 'Details',
  'Monthly report', 'Client email', 'Last report', 'Report result',
]);
const REGISTRY_COLUMNS = Object.freeze({
  client: 1, url: 2, scriptId: 3, status: 4, lastRun: 5, monthlyReport: 7, email: 8, lastReport: 9, reportResult: 10,
});
const REGISTRY_WIDTHS = Object.freeze([180, 320, 200, 110, 110, 260, 120, 220, 100, 420]);
const SPREADSHEET_URL = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]{20,})(?:[/?#]|$)/;
