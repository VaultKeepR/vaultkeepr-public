// Reserved .test names are served exclusively by the deny-by-default proxy.
export const FIXTURE_ORIGIN = 'http://vk-installed.test';
export const FRAME_ORIGIN = 'http://auth.vk-installed.test';
export const SIBLING_ORIGIN = 'http://sibling.vk-installed.test';
export const FIXTURE_HOSTS = new Set([new URL(FIXTURE_ORIGIN).hostname, new URL(FRAME_ORIGIN).hostname, new URL(SIBLING_ORIGIN).hostname]);

// Deliberately fake credentials. Never replace these with a real vault export.
export const SYNTHETIC = Object.freeze({
  alpha: { id: 'installed-fake-alpha', type: 'login', name: 'Synthetic Alpha', url: `${FIXTURE_ORIGIN}/login`, username: 'alpha-synthetic@example.invalid', password: 'NOT-A-REAL-SECRET-Alpha42!' },
  beta: { id: 'installed-fake-beta', type: 'login', name: 'Synthetic Beta', url: `${FIXTURE_ORIGIN}/login`, username: 'beta-synthetic@example.invalid', password: 'NOT-A-REAL-SECRET-Beta73!' },
});
export const NEIGHBOR = Object.freeze({ username: 'neighbor-fake@example.invalid', password: 'UNCHANGED-FAKE-Neighbor99!' });

const style = `
  * { box-sizing: border-box; } body { margin: 0; padding: 40px; background: #eef1f5; color: #172033; font: 16px system-ui; }
  h1 { margin: 0 0 22px; } .forms { display: flex; gap: 70px; align-items: flex-start; } form { width: 360px; padding: 24px; border: 1px solid #bbc5d4; background: white; border-radius: 8px; }
  label { display: block; margin: 10px 0 14px; } input { display: block; width: 100%; height: 44px; margin-top: 8px; padding: 10px; font: inherit; }
  button { padding: 10px 16px; margin-top: 12px; } output, pre { display: block; margin: 16px 0; white-space: pre-wrap; font-size: 12px; overflow-wrap: anywhere; }
  iframe { width: 500px; height: 410px; border: 2px solid #8492aa; margin-right: 20px; } .frame-row { display: flex; margin-top: 30px; }
  .frame-body { padding: 20px; } .top-form { width: 360px; } .frame-row form { width: 360px; }
`;
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
function form(prefix, title, defaults = { username: '', password: '' }) {
  return `<form id="${prefix}-form" data-fixture-form="${prefix}"><h2>${title}</h2>
    <label for="${prefix}-username">Username<input id="${prefix}-username" name="username" type="text" autocomplete="username" value="${escape(defaults.username)}"></label>
    <label for="${prefix}-password">Password<input id="${prefix}-password" name="password" type="password" autocomplete="current-password" value="${escape(defaults.password)}"></label>
    <button id="${prefix}-submit" type="submit">Sign in</button>
    <output id="${prefix}-state"></output><output id="${prefix}-submitted"></output></form>`;
}
const observeApplication = `<script>
  window.fixtureEvents = [];
  for (const form of document.querySelectorAll('[data-fixture-form]')) {
    const prefix = form.dataset.fixtureForm;
    const username = form.querySelector('[name=username]');
    const password = form.querySelector('[name=password]');
    const state = { username: username.value, password: password.value };
    const render = () => document.getElementById(prefix + '-state').textContent = JSON.stringify(state);
    for (const field of [username, password]) {
      for (const type of ['input', 'change']) field.addEventListener(type, e => {
        state[field.name] = field.value;
        window.fixtureEvents.push({ type: e.type, id: field.id, trusted: e.isTrusted }); render();
      });
    }
    form.addEventListener('submit', e => {
      e.preventDefault();
      document.getElementById(prefix + '-submitted').textContent = JSON.stringify(state);
    });
    render();
  }
</script>`;
const shell = (title, body, script = observeApplication, extraClass = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>${style}</style></head><body class="${extraClass}">${body}${script}</body></html>`;

export function fixtureResponse(url, reactBundle) {
  if (!FIXTURE_HOSTS.has(url.hostname) || url.protocol !== 'http:' || url.port) return null;
  if (url.pathname === '/favicon.ico') return { status: 204, type: 'image/x-icon', body: '' };
  if (url.pathname === '/fixture-react.js') return { status: 200, type: 'text/javascript', body: reactBundle };
  const paths = {
    '/login': () => shell('Installed extension: login', `<h1>Sign in</h1>${form('target', 'Account login')}`),
    '/two-forms': () => shell('Installed extension: active form', `<h1>Independent accounts</h1><div class="forms">${form('neighbor', 'Neighbor login', NEIGHBOR)}${form('target', 'Target login')}</div>`),
    '/iframe': () => shell('Installed extension: iframe routing', `<h1>Embedded account login</h1>${form('top', 'Top-level neighbor login', NEIGHBOR)}<div class="frame-row"><iframe id="login-frame" name="login-frame" src="${FRAME_ORIGIN}/frame-login" title="Target login frame"></iframe><iframe id="sibling-frame" name="sibling-frame" src="${SIBLING_ORIGIN}/frame-neighbor" title="Untouched sibling login frame"></iframe></div>`),
    '/frame-login': () => shell('Target iframe login', form('target', 'Account login'), observeApplication, 'frame-body'),
    '/frame-neighbor': () => shell('Neighbor iframe login', form('neighbor', 'Neighbor login', NEIGHBOR), observeApplication, 'frame-body'),
    '/react-login': () => shell('Installed extension: real React controlled login', '<div id="app"></div>', '<script src="/fixture-react.js" defer></script>'),
    '/spa/login-a': () => shell('Installed extension: SPA', '<div id="app"></div>', '<script src="/fixture-react.js" defer></script>'),
    '/spa/login-b': () => shell('Installed extension: SPA', '<div id="app"></div>', '<script src="/fixture-react.js" defer></script>'),
  };
  const body = paths[url.pathname]?.();
  return body ? { status: 200, type: 'text/html', body } : { status: 404, type: 'text/plain', body: 'Unknown installed-extension fixture path' };
}
