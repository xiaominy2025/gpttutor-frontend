import { useEffect } from 'react';
import './tooltips.css';

const selector = '[data-tooltip]';
const resolve = node => node instanceof Element ? node.closest(selector) : null;

export function useWorkspaceTooltips() {
  useEffect(() => {
    const tooltip = document.createElement('div');
    tooltip.className = 'workspace-tooltip';
    tooltip.setAttribute('aria-hidden', 'true');
    tooltip.hidden = true;
    document.body.append(tooltip);
    let timer, active, keyboard;
    const hide = () => {
      clearTimeout(timer);
      active = null;
      tooltip.hidden = true;
    };
    const position = target => {
      const rect = target.getBoundingClientRect();
      const width = tooltip.offsetWidth, height = tooltip.offsetHeight;
      tooltip.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) + 'px';
      tooltip.style.top = Math.max(8, Math.min(window.innerHeight-height-8, rect.top > height + 12 ? rect.top - height - 5 : rect.bottom + 5)) + 'px';
    };
    const show = event => {
      if (event.type === 'pointerover' && (event.pointerType === 'touch' || event.buttons)) return;
      const target = resolve(event.target);
      if (!target?.getAttribute('data-tooltip') || target === active) return;
      hide();
      active = target;
      keyboard = event.type === 'focusin';
      timer = setTimeout(() => {
        if (!target.isConnected) return hide();
        tooltip.textContent = target.getAttribute('data-tooltip');
        tooltip.hidden = false;
        position(target);
      }, 250);
    };
    const leave = event => {
      if (resolve(event.target) === active && resolve(event.relatedTarget) !== active &&
          (event.type === 'focusout' || !keyboard)) hide();
    };
    const scroll = () => {
      if (!keyboard || document.activeElement !== active) hide();
      else if (!tooltip.hidden) position(active);
    };
    const escape = event => { if (event.key === 'Escape') hide(); };
    document.addEventListener('pointerover', show);
    document.addEventListener('pointerout', leave);
    document.addEventListener('pointerdown', hide);
    document.addEventListener('focusin', show);
    document.addEventListener('focusout', leave);
    document.addEventListener('keydown', escape);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', hide);
    return () => {
      hide();
      tooltip.remove();
      document.removeEventListener('pointerover', show);
      document.removeEventListener('pointerout', leave);
      document.removeEventListener('pointerdown', hide);
      document.removeEventListener('focusin', show);
      document.removeEventListener('focusout', leave);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', hide);
    };
  }, []);
}
