/** Clientes y cifras inventados. Cada concepto trae el gasto real de tres meses, que se van alternando. */
const LATEST_VERSION = '5';
/** Los primeros ejemplos no tienen errores en sus celdas. */
const SOUND_BUDGETS = 3;

const CLIENTS = [
  {
    name: 'Rivera Family',
    email: 'rivera@example.com',
    installedVersion: LATEST_VERSION,
    wantsReport: true,
    income: { Employment: { 'Salary, Elena': [6200, [6200, 6200, 6200]], 'Salary, Marcos': [4100, [4100, 3280, 4100]] } },
    expenses: {
      Shelter: { Mortgage: [2350, [2350, 2350, 2350]], Utilities: [310, [342, 298, 325]] },
      'Food & Supplies': { Grocery: [1100, [1385.4, 1120.75, 1462.1]], 'Dining Out': [350, [512.3, 340, 296.5]] },
      Transportation: { Fuel: [280, [264.8, 301.2, 275]], 'Car Insurance': [165, [165, 165, 165]] },
    },
    savings: { 'Emergency Fund': [800, [800, 300, 800]] },
  },
  {
    name: 'Okafor Household',
    email: 'okafor@example.com',
    installedVersion: '4',
    wantsReport: true,
    income: { Employment: { Salary: [7400, [7400, 7400, 7400]], Consulting: [900, [1450, 600, 0]] } },
    expenses: {
      Shelter: { Rent: [2100, [2100, 2100, 2100]], Repairs: [150, [0, 640, 95]] },
      'Food & Supplies': { Grocery: [950, [921.6, 968.15, 1004.3]] },
      Children: { 'School Fees': [600, [600, 600, 600]], Activities: [220, [385, 210, 240]] },
    },
    savings: { Retirement: [1200, [1200, 1200, 1200]] },
  },
  {
    name: 'Hanna Lindqvist',
    email: 'hanna@example.com',
    installedVersion: '',
    wantsReport: false,
    income: { Employment: { Salary: [5300, [5300, 5300, 5300]] } },
    expenses: {
      Shelter: { Rent: [1650, [1650, 1650, 1650]], Utilities: [180, [176.4, 192.8, 188]] },
      'Food & Supplies': { Grocery: [520, [498.2, 541.9, 530]] },
      Holiday: { Trips: [0, [0, 1240, 0]] },
    },
    savings: { 'Emergency Fund': [600, [600, 600, 600]] },
  },
  {
    // Una celda con texto: el lector del presupuesto real se detiene y dice cuál es.
    name: 'Tanaka and Moore',
    email: 'tanaka.moore@example.com',
    installedVersion: LATEST_VERSION,
    wantsReport: true,
    income: { Employment: { 'Salary, Yui': [4800, [4800, 4800, 4800]], 'Salary, Daniel': [5100, [5100, 5100, 5100]] } },
    expenses: {
      Shelter: { Mortgage: [2700, [2700, 2700, 2700]], Landscaping: [200, ['pending', 'pending', 'pending']] },
      'Food & Supplies': { Grocery: [1000, [1042, 987, 1011]] },
    },
    savings: { 'College Fund': [500, [500, 500, 500]] },
  },
  {
    // Falla solo este cliente: los demás continúan.
    name: 'Bello Bakery',
    email: 'accounts@example.com',
    installedVersion: '',
    hasEditAccess: false,
    wantsReport: false,
    income: { Business: { 'Owner Draw': [6000, [6000, 5200, 6400]] } },
    expenses: { Shelter: { Rent: [1900, [1900, 1900, 1900]] } },
    savings: { 'Tax Reserve': [900, [900, 900, 900]] },
  },
];

const NEW_CLIENT = { email: '', notes: '', installedVersion: '', hasEditAccess: true, wantsReport: false, status: '', details: '', lastRun: null, report: null };

export function createClients() {
  return CLIENTS.map((client, index) => ({ ...NEW_CLIENT, ...client, spreadsheetId: `sample-${index + 1}` }));
}

/** Los clientes importados no se leen de Google: toman prestadas las cifras de un ejemplo. */
export function createImportedClient({ name, spreadsheetId, details }, position) {
  const { income, expenses, savings } = CLIENTS[position % SOUND_BUDGETS];
  return {
    ...NEW_CLIENT, name: name || `Client ${position + 1}`, spreadsheetId, notes: details, income, expenses, savings, hasBorrowedFigures: true,
  };
}

/** Devuelve las filas como las lee Apps Script de la pestaña "Monthly Budget". */
export function buildBudgetRows(client, monthNumber) {
  const row = (section, category, item, planned = '', actual = '') => [section, category, item, planned, '', actual];
  const toCents = (amount) => Math.round(amount * 100) / 100;
  const add = (total, [planned, actual]) => [toCents(total[0] + planned), toCents(total[1] + (typeof actual === 'number' ? actual : 0))];
  const rows = [];

  const addCategory = (name, items) => {
    let total = [0, 0];
    rows.push(row('', name, ''));
    Object.entries(items).forEach(([item, [planned, actuals]]) => {
      const amounts = [planned, actuals[monthNumber % actuals.length]];
      rows.push(row('', '', item, ...amounts));
      total = add(total, amounts);
    });
    rows.push(row('', `Total ${name}`, '', ...total));
    return total;
  };
  const addSection = (categories) => Object.entries(categories)
    .reduce((total, [name, items]) => add(total, addCategory(name, items)), [0, 0]);

  rows.push(row('Income', '', ''));
  const income = addSection(client.income);
  rows.push(row('Total Income', '', '', ...income), row('Expenses & Debt Service', '', ''));
  const expenses = addSection(client.expenses);
  rows.push(row('Total Expenses', '', '', ...expenses));
  const savings = addCategory('Savings', client.savings);
  rows.push(row('Cash Flow Position', '', '', ...[0, 1].map((column) => toCents(income[column] - expenses[column] - savings[column]))));
  return rows;
}
