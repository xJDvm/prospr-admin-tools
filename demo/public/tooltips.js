import { element } from './dom.js';

const OPEN_DELAY_MS = 250;
const GAP = 8;
const MARGIN = 12;

/**
 * Un único globo para todos los botones con `data-tip-text`. Aparece al pasar el ratón, al
 * enfocar con el teclado y al tocar. Vive en la capa superior, así que nada lo recorta.
 */
export function setUpTooltips(root = document) {
  const bubble = element('div', { id: 'tooltip', className: 'tooltip', popover: 'manual' });
  bubble.setAttribute('role', 'tooltip');
  document.body.append(bubble);
  let owner = null;
  let timer = 0;

  const close = () => {
    clearTimeout(timer);
    if (!owner) return;
    owner.removeAttribute('aria-describedby');
    owner = null;
    bubble.hidePopover();
  };
  const open = (trigger) => {
    clearTimeout(timer);
    if (owner === trigger) return;
    close();
    owner = trigger;
    bubble.textContent = trigger.dataset.tip;
    trigger.setAttribute('aria-describedby', bubble.id);
    bubble.showPopover();
    place(bubble, trigger);
  };

  root.querySelectorAll('[data-tip-text]').forEach((trigger) => {
    trigger.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'touch') timer = setTimeout(() => open(trigger), OPEN_DELAY_MS);
    });
    trigger.addEventListener('pointerleave', (event) => { if (event.pointerType !== 'touch') close(); });
    trigger.addEventListener('focus', () => { if (trigger.matches(':focus-visible')) open(trigger); });
    trigger.addEventListener('blur', close);
    trigger.addEventListener('click', () => open(trigger));
  });
  document.addEventListener('pointerdown', (event) => { if (owner && !owner.contains(event.target)) close(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') close(); });
  window.addEventListener('scroll', close, { passive: true });
}

/** Debajo del botón, o encima si no cabe, sin salirse de la pantalla. */
function place(bubble, trigger) {
  const target = trigger.getBoundingClientRect();
  const center = target.left + target.width / 2;
  const left = Math.max(MARGIN, Math.min(center - bubble.offsetWidth / 2, document.documentElement.clientWidth - bubble.offsetWidth - MARGIN));
  const fitsBelow = target.bottom + GAP + bubble.offsetHeight + MARGIN <= window.innerHeight;
  bubble.style.left = `${left}px`;
  bubble.style.top = `${fitsBelow ? target.bottom + GAP : target.top - GAP - bubble.offsetHeight}px`;
  bubble.style.transformOrigin = `${center - left}px ${fitsBelow ? '0' : '100%'}`;
}
