import { icon } from '../art.js';
import { button } from '../ui.js';

export function loginGate(view, title, text) {
  view.innerHTML = `<div class="container page">
    <div class="page-head"><h1>${title}</h1></div>
    <div class="empty-state card">${icon('lock', 34)}<h2>Log in to continue</h2><p class="muted">${text}</p>
      <div class="gate-actions">${button('Log in', { variant: 'secondary', attrs: 'data-auth="login"' })}${button('Sign up free', { attrs: 'data-auth="register"' })}</div>
    </div></div>`;
  view.querySelectorAll('[data-auth]').forEach((b) => (b.onclick = () => window.dispatchEvent(new CustomEvent('br-auth', { detail: b.dataset.auth }))));
}
