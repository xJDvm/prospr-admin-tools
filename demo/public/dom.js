export const byId = (id) => document.getElementById(id);

/** `createElement` y `textContent`: ningún dato, tampoco el del CSV, se interpreta como HTML. */
export function element(tag, { className = '', text = '', ...properties } = {}, ...children) {
  const node = Object.assign(document.createElement(tag), { className, textContent: text }, properties);
  node.append(...children);
  return node;
}

export const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

/** Pestañas con el patrón de teclado habitual: las flechas cambian de pestaña. */
export function setUpTabs(names, onSelect = () => {}) {
  const select = (selected) => {
    names.forEach((name) => {
      const isSelected = name === selected;
      byId(`tab-${name}`).setAttribute('aria-selected', String(isSelected));
      byId(`tab-${name}`).tabIndex = isSelected ? 0 : -1;
      byId(`panel-${name}`).hidden = !isSelected;
    });
    onSelect(selected);
  };
  names.forEach((name, index) => {
    byId(`tab-${name}`).onclick = () => select(name);
    byId(`tab-${name}`).onkeydown = (event) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!step) return;
      const next = names[(index + step + names.length) % names.length];
      select(next);
      byId(`tab-${next}`).focus();
    };
  });
  return select;
}
