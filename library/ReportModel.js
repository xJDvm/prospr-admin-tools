/**
 * Reglas de negocio del reporte mensual. Las usan la pestaña y el correo, así que
 * los dos muestran siempre las mismas cifras.
 */

/** @returns {{month: string, year: string, summary: Array, categories: Array}} */
function buildReport_(budget, period) {
  const summary = ['Total Income', 'Total Expenses', 'Cash Flow Position']
    .filter((name) => budget.totals[name])
    .map((name) => Object.assign({ name }, compare_(budget.totals[name])));

  const categories = budget.categories
    .filter((category) => category.planned !== 0 || category.actual !== 0)
    .map((category) => {
      const comparison = compare_(category);
      const flagged = isSignificant_(comparison);
      return Object.assign({ name: category.name, kind: category.kind }, comparison, {
        flagged,
        favorable: isFavorable_(category.kind, comparison.difference),
        explanation: flagged ? explain_(category, comparison) : '',
        drivers: flagged ? findDrivers_(category, comparison) : [],
      });
    });
  return { month: period.month, year: period.year, summary, categories };
}

/** La proporción es null si no había nada planificado: un porcentaje no tendría sentido. */
function compare_({ planned, actual }) {
  const difference = Math.round((actual - planned) * 100) / 100;
  return { planned, actual, difference, ratio: planned === 0 ? null : difference / Math.abs(planned) };
}

function isSignificant_({ difference, ratio }) {
  if (Math.abs(difference) < CONFIG.report.minDeviationAmount) return false;
  return ratio === null || Math.abs(ratio) >= CONFIG.report.minDeviationRatio;
}

/** Gastar menos es buena noticia; ganar o ahorrar menos, no. */
function isFavorable_(kind, difference) {
  return kind === 'expense' ? difference <= 0 : difference >= 0;
}

/**
 * Conceptos que empujaron la categoría en la dirección en que se movió. Los que
 * fueron en sentido contrario se omiten: reducen la desviación, no la causan.
 */
function findDrivers_(category, categoryComparison) {
  const direction = Math.sign(categoryComparison.difference);
  const candidates = category.items
    .map((item) => Object.assign({ name: item.name }, compare_(item)))
    .filter((item) => Math.sign(item.difference) === direction)
    .sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));
  const significant = candidates.filter(isSignificant_);
  return (significant.length ? significant : candidates.slice(0, 1)).slice(0, CONFIG.report.maxDrivers);
}

function explain_(category, { difference, ratio }) {
  const reference = category.kind === 'expense' ? 'budget' : 'plan';
  if (ratio === null) return `${category.name} was not planned: ${formatMoney_(Math.abs(difference))}.`;
  return `${category.name} is ${difference > 0 ? 'over' : 'under'} ${reference} by ${formatPercent_(Math.abs(ratio))}.`;
}

function describeDriver_(driver) {
  return `${driver.name}: ${formatMoney_(driver.actual)} (Actual) vs ${formatMoney_(driver.planned)} (Planned)`;
}

function formatMoney_(amount) {
  const digits = Number.isInteger(amount) ? 0 : 2;
  const text = Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${amount < 0 ? '-' : ''}$${text}`;
}

function formatPercent_(ratio) {
  return `${Math.round(ratio * 100).toLocaleString('en-US')}%`;
}
