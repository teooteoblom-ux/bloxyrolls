/* =========================================================
   Live chat panel: polls the server every few seconds.
   Messages are plain text (escaped), links are blocked
   server-side, and players need level 2 to post.
   ========================================================= */
import { api, state, subscribe, esc } from './core.js';
import { icon } from './art.js';
import { avatar, toast } from './ui.js';

const POLL_MS = 4000;

export function startChat(root, { onToggle } = {}) {
  let lastId = 0, timer = 0;

  root.innerHTML = `
    <div class="chat-head">
      <b>Live Chat</b>
      <span class="chat-online"><i></i><span id="chatOnline">–</span> online</span>
      <button class="icon-btn chat-close" id="chatClose" aria-label="Close chat">${icon('close', 16)}</button>
    </div>
    <div class="chat-notice">${icon('shield', 15)}<span>Be kind. Never share passwords or personal info. Links are blocked.</span></div>
    <div class="chat-list" id="chatList" aria-live="polite"><div class="chat-empty">Loading chat…</div></div>
    <form class="chat-form" id="chatForm" autocomplete="off">
      <input id="chatInput" maxlength="200" placeholder="Send a message…" aria-label="Chat message">
      <button class="chat-send" aria-label="Send">${icon('send', 16)}</button>
    </form>`;
  const list = root.querySelector('#chatList');
  const form = root.querySelector('#chatForm');
  const input = root.querySelector('#chatInput');
  root.querySelector('#chatClose').onclick = () => onToggle?.();

  const timeStr = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const msgHTML = (m) => `<div class="chat-msg ${state.me?.username === m.username ? 'mine' : ''}">
      <a class="chat-av" href="#/profile/${encodeURIComponent(m.username)}">${avatar(m.cosmetics, 34)}<span class="chat-lvl">${m.level}</span></a>
      <div class="chat-body">
        <div class="chat-meta"><a href="#/profile/${encodeURIComponent(m.username)}" class="chat-name">${esc(m.username)}</a><time>${timeStr(m.createdAt)}</time></div>
        <p>${esc(m.body)}</p>
      </div>
    </div>`;

  async function poll() {
    clearTimeout(timer);
    if (document.hidden) { timer = setTimeout(poll, POLL_MS); return; }
    try {
      const { messages, online } = await api('/chat?after=' + lastId);
      root.querySelector('#chatOnline').textContent = online;
      const first = lastId === 0;
      if (first) list.innerHTML = messages.length ? '' : '<div class="chat-empty">No messages yet. Say hi!</div>';
      if (messages.length) {
        list.querySelector('.chat-empty')?.remove();
        const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
        list.insertAdjacentHTML('beforeend', messages.map(msgHTML).join(''));
        lastId = messages[messages.length - 1].id;
        while (list.children.length > 120) list.firstElementChild.remove();
        if (atBottom || first) list.scrollTop = list.scrollHeight;
      }
    } catch {}
    timer = setTimeout(poll, POLL_MS);
  }

  function syncForm() {
    const me = state.me;
    input.readOnly = !me;
    input.placeholder = !me ? 'Log in to chat' : me.level < 2 ? 'Reach level 2 to chat' : 'Send a message…';
  }

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!state.me) return window.dispatchEvent(new CustomEvent('br-auth', { detail: 'login' }));
    const body = input.value.trim();
    if (!body) return;
    try {
      await api('/chat', { body });
      input.value = '';
      await poll();
      list.scrollTop = list.scrollHeight;
    } catch (err) { toast(err.message, 'error'); }
  };
  input.addEventListener('focus', () => { if (!state.me) window.dispatchEvent(new CustomEvent('br-auth', { detail: 'login' })); });

  subscribe(syncForm);
  syncForm();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  poll();
}
