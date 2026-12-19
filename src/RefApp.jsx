import React, { useEffect, useState, useCallback } from 'react';
import { rpc } from './api.js';
import { t, LANGS, LEAGUE_NAMES, fmtTime, fmtDay, dayKey } from './i18n.js';

function Toast({ msg }) {
  if (!msg) return null;
  return <div className={'toast' + (msg.bad ? ' bad' : '')}>{msg.text}</div>;
}

function LangSwitch({ lang, setLang }) {
  return (
    <div className="langs">
      {Object.keys(LANGS).map((l) => (
        <button key={l} className={l === lang ? 'on' : ''} onClick={() => setLang(l)}>{l.toUpperCase()}</button>
      ))}
    </div>
  );
}

export default function RefApp({ token }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [tab, setTab] = useState('games');
  const [lang, setLangState] = useState(() => { try { return localStorage.getItem('lang') || 'he'; } catch { return 'he'; } });
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [skipWelcome, setSkipWelcome] = useState(false);
  const L = t(lang);

  const setLang = (l) => { setLangState(l); try { localStorage.setItem('lang', l); } catch {} };
  const flash = (text, bad) => { setToast({ text, bad }); setTimeout(() => setToast(null), 2600); };

  const load = useCallback(async () => {
    try {
      const d = await rpc('ref_home', { p_token: token });
      setData(d);
      if (d.me.lang) { try { if (!localStorage.getItem('lang')) setLangState(d.me.lang); } catch { setLangState(d.me.lang); } }
    } catch (e) { setErr(e.message); }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => { document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr'; document.documentElement.lang = lang; }, [lang]);

  async function take(slotId) {
    setBusy(true);
    const r = await rpc('ref_take', { p_token: token, p_slot: slotId });
    setBusy(false);
    if (r === 'ok') flash(L.youreOn); else flash(L.err[r] || r, true);
    load();
  }
  async function drop(slotId) {
    if (!confirm(L.confirmDrop)) return;
    const r = await rpc('ref_drop', { p_token: token, p_slot: slotId });
    if (r === 'ok') flash(L.dropped); else flash(L.err[r] || r, true);
    load();
  }

  if (err) return <div className="welcome"><div className="card center" style={{ marginTop: 60 }}>{L.badLink}</div></div>;
  if (!data) return <div className="empty">{L.loading}</div>;

  const me = data.me;
  if (!me.claimed && !skipWelcome) {
    return <Welcome me={me} token={token} lang={lang} setLang={setLang} onDone={() => { setSkipWelcome(true); load(); }} />;
  }

  const first = me.name.split(' ')[0];
  return (
    <>
      <div className="top">
        <div className="top-row">
          <div className="brand"><div className="brand-mark">🏒</div><div>{first}<small>IHF Referees</small></div></div>
          <LangSwitch lang={lang} setLang={setLang} />
        </div>
      </div>
      <div className="wrap">
        {tab === 'games' ? <Games data={data} L={L} lang={lang} take={take} busy={busy} /> :
          <Me data={data} L={L} lang={lang} drop={drop} token={token} reload={load} flash={flash} setLang={setLang} />}
      </div>
      <div className="tabs">
        <button className={tab === 'games' ? 'on' : ''} onClick={() => setTab('games')}>
          🏒 {L.games} {data.open_games.length > 0 && <span className="count">{data.open_games.length}</span>}
        </button>
        <button className={tab === 'me' ? 'on' : ''} onClick={() => setTab('me')}>👤 {L.me}</button>
      </div>
      <Toast msg={toast} />
    </>
  );
}

function Welcome({ me, token, lang, setLang, onDone }) {
  const L = t(lang);
  const [email, setEmail] = useState(me.email || '');
  const [phone, setPhone] = useState(me.phone || '');
  async function save() {
    await rpc('ref_save_profile', { p_token: token, p_email: email, p_phone: phone, p_lang: lang, p_blocked: me.blocked_teams || [] });
    onDone();
  }
  return (
    <div className="welcome">
      <div className="row"><div className="brand"><div className="brand-mark">🏒</div><div>IHF Referees</div></div><div className="spacer" /><LangSwitch lang={lang} setLang={setLang} /></div>
      <h1>{L.hi} {me.name.split(' ')[0]} 👋</h1>
      <p style={{ opacity: .85, fontSize: 17 }}>{L.welcomeText}</p>
      <div className="card" style={{ marginTop: 20 }}>
        <label className="f">{L.email}</label>
        <input className="input" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@email.com" dir="ltr" />
        <label className="f">{L.phone}</label>
        <input className="input" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="05X-XXX-XXXX" dir="ltr" />
        <button className="btn big" style={{ marginTop: 18 }} onClick={save} disabled={!email && !phone}>{L.start}</button>
        <button className="btn ghost big" style={{ marginTop: 8 }} onClick={onDone}>{L.later}</button>
      </div>
    </div>
  );
}

function Games({ data, L, lang, take, busy }) {
  const games = data.open_games;
  if (!games.length) return <div className="empty"><div style={{ fontSize: 48 }}>🧊</div>{L.noOpen}</div>;
  const byDay = {};
  games.forEach((g) => { (byDay[dayKey(g.starts_at)] ||= []).push(g); });
  return (
    <>
      <h2>{L.openGames}</h2>
      {Object.entries(byDay).map(([k, list]) => (
        <div key={k}>
          <div className="day">{fmtDay(list[0].starts_at, lang)}</div>
          {list.map((g) => {
            const refs = g.open_slots.filter((s) => s.role === 'R');
            const lines = g.open_slots.filter((s) => s.role === 'L');
            return (
              <div className="card" key={g.game_id}>
                <div className="game-top">
                  <span className="game-time">{fmtTime(g.starts_at)}</span>
                  <span className={'chip ' + g.league}>{LEAGUE_NAMES[g.league]}</span>
                  <span className="spacer" />
                  <span>📍 {g.venue}</span>
                </div>
                <div className="teams">{g.home}<span className="vs">vs</span>{g.away}</div>
                {g.crew && <div className="crew">{L.crew}: {g.crew.join(', ')}</div>}
                <div className="takes">
                  {refs.length > 0 && <button className="btn green big" disabled={busy} onClick={() => take(refs[0].slot_id)}>{L.take} · {L.referee}</button>}
                  {lines.length > 0 && <button className="btn light big" disabled={busy} onClick={() => take(lines[0].slot_id)}>{L.take} · {L.linesman}</button>}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}

function Me({ data, L, lang, drop, token, reload, flash, setLang }) {
  const pay = data.pay || { games_worked: 0, bonus_pay: 0, toward_next_bonus: 0 };
  const every = Number(data.settings.bonus_every || 4);
  const amt = Number(data.settings.bonus_amount || 100);
  const done = Number(pay.toward_next_bonus || 0);
  const cutoff = Number(data.settings.drop_cutoff_hours || 48);
  return (
    <>
      <div className="money">
        <div className="lbl">{L.thisMonth}</div>
        <div className="big">₪{Number(data.month_pay || 0).toLocaleString()}</div>
        <div className="pucks">{Array.from({ length: every }, (_, i) => <span key={i} className={i < done ? 'on' : ''} />)}</div>
        <div className="small" style={{ opacity: .9 }}>{L.bonusLeft(every - done, amt)}</div>
        <div className="money-grid">
          <div><span className="lbl">{L.season}</span><b>{pay.games_worked} {L.gamesWord}</b></div>
          <div><span className="lbl">{L.bonuses}</span><b>₪{Number(pay.bonus_pay || 0).toLocaleString()}</b></div>
        </div>
      </div>

      <h2>{L.myNext}</h2>
      {data.my_games.length === 0 ? <div className="card muted">{L.noNext}</div> :
        data.my_games.map((g) => (
          <div className="card" key={g.slot_id}>
            <div className="mine">
              <div className="when">{fmtTime(g.starts_at)}<small>{fmtDay(g.starts_at, lang)}</small></div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700 }}>{g.home} <span className="muted">vs</span> {g.away}</div>
                <div className="small muted"><span className={'chip ' + g.league}>{LEAGUE_NAMES[g.league]}</span> · {g.role === 'R' ? L.referee : L.linesman} · {g.venue}</div>
              </div>
            </div>
            {g.can_drop ? <button className="btn ghost sm" style={{ marginTop: 10 }} onClick={() => drop(g.slot_id)}>{L.drop}</button> :
              <div className="small muted" style={{ marginTop: 10 }}>🔒 {L.lockedDrop(cutoff)}</div>}
          </div>
        ))}

      {data.history.length > 0 && (
        <>
          <h2>{L.past}</h2>
          <div className="card">
            {data.history.map((h, i) => (
              <div className="hist" key={i}>
                <span><span className={'chip ' + h.league}>{LEAGUE_NAMES[h.league]}</span> {h.home} – {h.away}<br /><span className="small muted">{fmtDay(h.starts_at, lang)}</span></span>
                <b>₪{Number(h.amount).toLocaleString()}</b>
              </div>
            ))}
          </div>
        </>
      )}

      <Details data={data} L={L} lang={lang} token={token} reload={reload} flash={flash} setLang={setLang} />
    </>
  );
}

function Details({ data, L, lang, token, reload, flash, setLang }) {
  const me = data.me;
  const [email, setEmail] = useState(me.email || '');
  const [phone, setPhone] = useState(me.phone || '');
  const [blocked, setBlocked] = useState(me.blocked_teams || []);
  const [teams, setTeams] = useState([]);
  useEffect(() => { rpc('team_names').then(setTeams); }, []);
  const toggle = (tm) => setBlocked((b) => (b.includes(tm) ? b.filter((x) => x !== tm) : [...b, tm]));
  async function save() {
    await rpc('ref_save_profile', { p_token: token, p_email: email, p_phone: phone, p_lang: lang, p_blocked: blocked });
    flash(L.saved); reload();
  }
  return (
    <>
      <h2>{L.details}</h2>
      <div className="card">
        <label className="f">{L.email}</label>
        <input className="input" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="f">{L.phone}</label>
        <input className="input" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <label className="f">{L.language}</label>
        <div className="teampick">{Object.entries(LANGS).map(([k, v]) => <button key={k} className={k === lang ? 'on' : ''} onClick={() => setLang(k)}>{v}</button>)}</div>
        <label className="f">{L.teams}</label>
        <div className="teampick">{teams.map((tm) => <button key={tm} className={blocked.includes(tm) ? 'on' : ''} onClick={() => toggle(tm)}>{tm}</button>)}</div>
        <button className="btn big" style={{ marginTop: 16 }} onClick={save}>{L.save}</button>
      </div>
    </>
  );
}
