import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';



// A real React controlled application. No _valueTracker or setter imitation.
function LoginForm({ prefix }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(null);
  const [revision, setRevision] = useState(0);
  const state = { username, password };
  return <form id={`${prefix}-form`} onSubmit={event => { event.preventDefault(); setSubmitted(state); }}>
    <h2>Account login</h2>
    <label htmlFor={`${prefix}-username`}>Username
      <input id={`${prefix}-username`} name="username" type="text" autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} />
    </label>
    <label htmlFor={`${prefix}-password`}>Password
      <input id={`${prefix}-password`} name="password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} />
    </label>
    <button id={`${prefix}-rerender`} type="button" onClick={() => setRevision(value => value + 1)}>Re-render controlled form</button>
    <button id={`${prefix}-submit`} type="submit">Sign in</button>
    <output id={`${prefix}-state`}>{JSON.stringify(state)}</output>
    <output id={`${prefix}-submitted`}>{submitted ? JSON.stringify(submitted) : ''}</output>
    <output id={`${prefix}-revision`}>{revision}</output>
  </form>;
}

function Application() {
  const [pathname, setPathname] = useState(location.pathname);
  const spa = pathname.startsWith('/spa/');
  const prefix = spa ? (pathname.endsWith('login-b') ? 'new' : 'old') : 'target';
  useEffect(() => {
    const onPopState = () => setPathname(location.pathname);
    // Fixture-only application routing, used to avoid outside-click dismissal
    // masking a broken extension history listener. This calls real history APIs.
    window.fixtureNavigate = next => { history.pushState({ fixture: true }, '', next); setPathname(location.pathname); };
    addEventListener('popstate', onPopState);
    return () => { delete window.fixtureNavigate; removeEventListener('popstate', onPopState); };
  }, []);
  return <main>
    <h1>{spa ? 'SPA account login' : 'React account login'}</h1>
    <output id="fixture-route">{pathname}</output>
    {spa && <button id="spa-next" type="button" onClick={() => window.fixtureNavigate('/spa/login-b')}>Next login route</button>}
    <LoginForm key={prefix} prefix={prefix} />
    <output id="fixture-react-version">{React.version}</output>
  </main>;
}

createRoot(document.getElementById('app')).render(<Application />);
