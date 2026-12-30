import { element } from './dom.js';
import { TRANSLATIONS } from './translations.js';

const PARAMETER = 'lang';
let language = initialLanguage();

/** El idioma va en la dirección: se puede compartir y no hace falta guardar nada. */
function initialLanguage() {
  const requested = new URLSearchParams(window.location.search).get(PARAMETER);
  if (Object.hasOwn(TRANSLATIONS, requested)) return requested;
  return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export function t(key, ...values) {
  const text = TRANSLATIONS[language][key];
  return typeof text === 'function' ? text(...values) : text;
}

export function setLanguage(selected) {
  language = selected;
  const url = new URL(window.location.href);
  url.searchParams.set(PARAMETER, language);
  window.history.replaceState(null, '', url);
}

/** Convierte `**texto**` en negrita, sin interpretar nada como HTML. */
export function richText(text) {
  return text.split('**').map((part, index) => (index % 2 ? element('strong', { text: part }) : part));
}

/** Los textos fijos de la página indican su clave con `data-text`, `data-label`, `data-tip-text` o `data-link`. */
export function translatePage() {
  document.documentElement.lang = language;
  document.title = t('pageTitle');
  document.querySelectorAll('[data-text]').forEach((node) => node.replaceChildren(...richText(t(node.dataset.text))));
  document.querySelectorAll('[data-label]').forEach((node) => node.setAttribute('aria-label', t(node.dataset.label)));
  document.querySelectorAll('[data-tip-text]').forEach((node) => { node.dataset.tip = t(node.dataset.tipText); });
  document.querySelectorAll('[data-language]').forEach((node) => node.setAttribute('aria-pressed', String(node.dataset.language === language)));
  document.querySelectorAll('[data-link]').forEach((node) => { node.href = t(node.dataset.link); });
}
