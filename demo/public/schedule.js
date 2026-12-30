/** El día 28 existe en todos los meses. */
export const LAST_DAY_OFFERED = 28;

/** Próximo día de reportes a partir de hoy. El mismo día aún cuenta. */
export function nextRunDate(today, day) {
  const monthsAhead = today.getDate() <= day ? 0 : 1;
  return new Date(today.getFullYear(), today.getMonth() + monthsAhead, day);
}

export function ordinal(day) {
  const isTeen = day >= 11 && day <= 13;
  return `${day}${(!isTeen && { 1: 'st', 2: 'nd', 3: 'rd' }[day % 10]) || 'th'}`;
}
