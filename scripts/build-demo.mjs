import { copyFileSync, mkdirSync, rmSync } from 'node:fs';

// La demo ejecuta estos archivos tal cual, así que sus reglas son las mismas que en Google Sheets.
export const DEMO_SOURCES = [
  'library/Config.js',
  'library/BudgetParser.js',
  'library/ReportModel.js',
  'library/ReportSheet.js',
  'library/EmailDraft.js',
  'deployer/Config.js',
  'deployer/MonthlyReports.js',
];

const root = new URL('../', import.meta.url);
const target = new URL('demo/public/source/', root);
rmSync(target, { recursive: true, force: true });
for (const file of DEMO_SOURCES) {
  const destination = new URL(file, target);
  mkdirSync(new URL('./', destination), { recursive: true });
  copyFileSync(new URL(file, root), destination);
}
