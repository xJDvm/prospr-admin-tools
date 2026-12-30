/** Valores que el negocio puede querer cambiar. Aquí no hay nada secreto. */
const CONFIG = Object.freeze({
  budget: Object.freeze({
    sheetName: 'Monthly Budget',
    yearCell: 'F2',
    monthCell: 'F3',
    // Posición de las columnas que lee el reporte, empezando en cero.
    columns: Object.freeze({ section: 0, category: 1, item: 2, planned: 3, actual: 5 }),
  }),
  report: Object.freeze({
    // Una desviación es importante solo si alcanza LOS DOS límites.
    minDeviationRatio: 0.15,
    minDeviationAmount: 50,
    maxDrivers: 5,
  }),
  access: Object.freeze({
    sessionSeconds: 30 * 60,
    maxFailedAttempts: 5,
    lockoutSeconds: 10 * 60,
  }),
});
