/**
 * Convierte la tabla de "Monthly Budget" en categorías. No llama a servicios de
 * Google, por lo que se puede probar fuera de Apps Script.
 *
 * Estructura: la columna A tiene las secciones y los totales generales; la B, las
 * categorías y sus filas "Total ..."; la C, los conceptos. Se busca por etiqueta y
 * no por número de fila, porque cada cliente puede añadir o quitar conceptos.
 *
 * @param {Array<Array<*>>} rows Valores de la hoja, desde la fila 1.
 */
function parseBudget_(rows) {
  const columns = CONFIG.budget.columns;
  const categories = [];
  const totals = {};
  let section = null;
  let current = null;

  rows.forEach((row, index) => {
    const label = (column) => String(row[column] === null || row[column] === undefined ? '' : row[column]).trim();
    const amounts = () => ({
      planned: toAmount_(row[columns.planned], `D${index + 1}`),
      actual: toAmount_(row[columns.actual], `F${index + 1}`),
    });

    const sectionLabel = label(columns.section);
    if (sectionLabel === 'Income') section = 'income';
    else if (sectionLabel.startsWith('Expenses')) section = 'expense';
    else if (section && sectionLabel) totals[sectionLabel] = amounts();
    if (!section) return;

    const categoryLabel = label(columns.category);
    if (categoryLabel) {
      if (current && categoryLabel === `Total ${current.name}`) {
        categories.push(Object.assign(current, amounts()));
        current = null;
      } else if (current) {
        throw new Error(`Row ${index + 1}: expected "Total ${current.name}" but found "${categoryLabel}".`);
      } else {
        current = { name: categoryLabel, kind: categoryLabel === 'Savings' ? 'savings' : section, items: [] };
      }
      return;
    }
    const itemLabel = label(columns.item);
    if (current && itemLabel) current.items.push(Object.assign({ name: itemLabel }, amounts()));
  });

  if (current) throw new Error(`The "Total ${current.name}" row is missing.`);
  if (!categories.length) throw new Error('No budget categories were found.');
  return { categories, totals };
}

/** Una celda vacía vale cero. Cualquier otro texto es un error, nunca un cero oculto. */
function toAmount_(value, cell) {
  if (value === '' || value === null || value === undefined) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  throw new Error(`Cell ${cell} should contain a number but contains "${value}".`);
}
