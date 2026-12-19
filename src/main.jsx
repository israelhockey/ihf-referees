import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import RefApp from './RefApp.jsx';
import Admin from './Admin.jsx';
import { DEMO } from './api.js';

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  if (h.startsWith('r/')) return { page: 'ref', token: h.slice(2).split(/[/?]/)[0] };
  // coming back from the email login link: tokens/code/error arrive in the hash or the query string
  if (h.startsWith('admin') || /access_token|error_description|type=(magiclink|signup)/.test(h) || /[?&]code=/.test(location.search)) return { page: 'admin' };
  return { page: 'home' };
}

function Home() {
  return (
    <div className="welcome">
      <div className="brand"><div className="brand-mark">🏒</div><div>IHF Referees<small>Israel Ice Hockey Federation</small></div></div>
      <h1>Referee hub</h1>
      <p style={{ opacity: .8 }}>Refs: open the personal link Josh or Ofer sent you on WhatsApp.<br />שופטים: פתחו את הקישור האישי שקיבלתם בוואטסאפ.<br />Судьи: откройте личную ссылку из WhatsApp.</p>
      <div className="card" style={{ marginTop: 24 }}>
        <a className="btn big" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }} href="#/admin">Admin login</a>
        {DEMO && (
          <>
            <p className="small muted center" style={{ margin: '14px 0 8px' }}>Demo — try it as a ref:</p>
            <div className="row">
              <a className="btn light sm" href="#/r/00000000-0000-0000-0000-000000000001">Ariel (has games)</a>
              <a className="btn light sm" href="#/r/00000000-0000-0000-0000-000000000002">Alon (new ref)</a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function App() {
  const [r, setR] = useState(route());
  useEffect(() => {
    const f = () => setR(route());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return (
    <>
      {DEMO && <div className="demo-banner">Demo mode: sample pay rates, nothing is saved</div>}
      {r.page === 'ref' ? <RefApp token={r.token} key={r.token} /> : r.page === 'admin' ? <Admin /> : <Home />}
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
