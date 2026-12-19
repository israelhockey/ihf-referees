import React, { useEffect, useState, useCallback } from 'react';
import { rpc, session, sendLoginLink, signOut, onAuth, refLink, DEMO } from './api.js';
import { LEAGUE_NAMES, fmtTime, fmtDay, dayKey } from './i18n.js';

const ROLE = { R: 'Ref', L: 'Lines' };
const todayISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const weekStart = (iso) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() - d.getDay()); return d.toISOString().slice(0, 10); }; // Sunday
const waPhone = (p) => { let d = (p || '').replace(/[^\d+]/g, ''); if (d.startsWith('+')) return d.slice(1); if (d.startsWith('0')) return '972' + d.slice(1); return d; };
const WA_INVITE = {
  he: (n, l) => `היי ${n}! זה הקישור האישי שלך למערכת השופטים של איגוד ההוקי. כאן לוקחים משחקים ורואים כמה הרווחת:\n${l}`,
  en: (n, l) => `Hi ${n}! Here's your personal link for the IHF ref system. Take games and see your pay here:\n${l}`,
  ru: (n, l) => `Привет, ${n}! Твоя личная ссылка в систему судей IHF. Здесь можно брать игры и видеть оплату:\n${l}`,
};

export default function Admin() {
  const [state, setState] = useState('loading'); // loading | login | denied | ok
  const [me, setMe] = useState(null);
  const [linkErr, setLinkErr] = useState('');
  const check = useCallback(async () => {
    const err = new URLSearchParams(location.hash.replace(/^#\/?/, '')).get('error_description');
    if (err) { setLinkErr(err.replace(/\+/g, ' ')); }
    const s = await session();
    if (s && !location.hash.startsWith('#/admin')) history.replaceState(null, '', location.pathname + '#/admin');
    if (!s) return setState('login');
    try { const w = await rpc('admin_whoami'); setMe(w); setState(w.admin ? 'ok' : 'denied'); } catch { setState('denied'); }
  }, []);
  useEffect(() => { document.documentElement.dir = 'ltr'; check(); return onAuth(check); }, [check]);

  if (state === 'loading') return <div className="empty">Loading…</div>;
  if (state === 'login') return <Login linkErr={linkErr} />;
  if (state === 'denied') return (
    <div className="welcome"><div className="card" style={{ marginTop: 60 }}>
      <b>This email isn't an admin yet.</b><p className="muted">Ask Tal to add you.</p>
      <button className="btn" onClick={signOut}>Sign out</button></div></div>
  );
  return <Dashboard me={me} />;
}

function Login({ linkErr }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  return (
    <div className="welcome">
      <div className="brand"><div className="brand-mark">🏒</div><div>IHF Referees<small>Admin</small></div></div>
      <h1>Admin login</h1>
      <div className="card">
        {sent ? <p>Check your email and tap the login link. 📬</p> : (
          <>
            {linkErr && <p style={{ color: 'var(--red)' }}>That login link didn't work ({linkErr}). Send yourself a new one below.</p>}
            <label className="f">Your email</label>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            {err && <p style={{ color: 'var(--red)' }}>{err}</p>}
            <button className="btn big" style={{ marginTop: 14 }} disabled={!email}
              onClick={async () => { try { await sendLoginLink(email); setSent(true); } catch (e) { setErr(e.message); } }}>
              Send me a login link
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function Dashboard({ me }) {
  const [tab, setTab] = useState('week');
  const [checks, setChecks] = useState(null);
  const [toast, setToast] = useState(null);
  const flash = (text, bad) => { setToast({ text, bad }); setTimeout(() => setToast(null), 2600); };
  const loadChecks = useCallback(() => rpc('admin_checks').then(setChecks), []);
  useEffect(() => { loadChecks(); }, [loadChecks, tab]);
  const issues = checks ? checks.mismatches.length + checks.unknown_names.length + checks.unconfirmed.length + checks.open_soon.length : 0;
  const tabs = [['week', 'Games'], ['refs', 'Refs'], ['pay', 'Pay'], ['check', 'Check'], ['settings', 'Settings']];
  return (
    <>
      <div className="top">
        <div className="top-row">
          <div className="brand"><div className="brand-mark">🏒</div><div>IHF Referees<small>Admin · {me?.name || ''}</small></div></div>
          {!DEMO && <button className="btn sm ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }} onClick={signOut}>Sign out</button>}
        </div>
        <div className="atabs">
          {tabs.map(([k, v]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              {v}{k === 'check' && issues > 0 && <span className="dot">{issues}</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="wrap">
        {tab === 'week' && <Week flash={flash} />}
        {tab === 'refs' && <Refs flash={flash} />}
        {tab === 'pay' && <Pay />}
        {tab === 'check' && <Checks checks={checks} reload={loadChecks} flash={flash} />}
        {tab === 'settings' && <Settings flash={flash} />}
      </div>
      {toast && <div className={'toast' + (toast.bad ? ' bad' : '')}>{toast.text}</div>}
    </>
  );
}

// ---------------- Games / week board ----------------
function Week({ flash }) {
  const [from, setFrom] = useState(weekStart(todayISO()));
  const [games, setGames] = useState(null);
  const [refs, setRefs] = useState([]);
  const [pick, setPick] = useState(null); // {game, slot}
  const [edit, setEdit] = useState(null);
  const load = useCallback(() => rpc('admin_board', { p_from: from, p_days: 7 }).then(setGames), [from]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { rpc('admin_refs').then(setRefs); }, []);

  const open = (games || []).filter((g) => g.status === 'scheduled').reduce((n, g) => n + g.slots.filter((s) => !s.ref_id).length, 0);
  const filled = (games || []).reduce((n, g) => n + g.slots.filter((s) => s.ref_id).length, 0);

  function copyWhatsApp() {
    const lines = [`🏒 *Ref games ${fmtDay(from + 'T12:00:00Z', 'en')} – ${fmtDay(addDays(from, 6) + 'T12:00:00Z', 'en')}*`, ''];
    const openGames = games.filter((g) => g.status === 'scheduled' && g.slots.some((s) => !s.ref_id));
    if (!openGames.length) lines.push('All games are covered ✅ Thanks everyone!');
    else {
      lines.push('*Open spots:*');
      openGames.forEach((g) => {
        const r = g.slots.filter((s) => !s.ref_id && s.role === 'R').length, l = g.slots.filter((s) => !s.ref_id && s.role === 'L').length;
        const need = [r && `${r} ref${r > 1 ? 's' : ''}`, l && `${l} lines`].filter(Boolean).join(' + ');
        lines.push(`• ${fmtDay(g.starts_at, 'en')} ${fmtTime(g.starts_at)} · ${LEAGUE_NAMES[g.league]} · ${g.home} v ${g.away} (${g.venue}) – need ${need}`);
      });
      lines.push('', '👉 Open *your personal ref link* and tap "Take it". First come, first served.');
    }
    navigator.clipboard.writeText(lines.join('\n')).then(() => flash('Copied. Paste it in the WhatsApp group'));
  }

  async function assign(refId) {
    const r = await rpc('admin_assign', { p_slot: pick.slot.id, p_ref: refId });
    if (r !== 'ok') flash(r === 'already_on_game' ? 'Already on this game' : r, true);
    setPick(null); load();
  }

  const byDay = {};
  (games || []).forEach((g) => { (byDay[dayKey(g.starts_at)] ||= []).push(g); });
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <button className="btn light sm" onClick={() => setFrom(addDays(from, -7))}>‹</button>
        <b>{fmtDay(from + 'T12:00:00Z', 'en')} – {fmtDay(addDays(from, 6) + 'T12:00:00Z', 'en')}</b>
        <button className="btn light sm" onClick={() => setFrom(addDays(from, 7))}>›</button>
        <span className="spacer" />
        <button className="btn green sm" onClick={copyWhatsApp} disabled={!games}>📋 Copy WhatsApp message</button>
      </div>
      <div className="kpis">
        <div className="card"><b>{(games || []).length}</b><span>games</span></div>
        <div className="card"><b style={{ color: 'var(--green)' }}>{filled}</b><span>spots filled</span></div>
        <div className="card"><b style={{ color: open ? 'var(--red)' : 'var(--green)' }}>{open}</b><span>open spots</span></div>
      </div>
      {!games ? <div className="empty">Loading…</div> : !games.length ? <div className="empty">No games this week.</div> :
        Object.entries(byDay).map(([k, list]) => (
          <div key={k}>
            <div className="day">{fmtDay(list[0].starts_at, 'en')}</div>
            {list.map((g) => {
              const need = g.slots.filter((s) => !s.ref_id).length;
              return (
                <div className="card" key={g.id}>
                  <div className="game-top">
                    <span className="game-time">{fmtTime(g.starts_at)}</span>
                    <span className={'chip ' + g.league}>{LEAGUE_NAMES[g.league]}</span>
                    {g.status !== 'scheduled' ? <span className={'status ' + g.status}>{g.status === 'final' ? `Final ${g.home_score ?? ''}–${g.away_score ?? ''}` : g.status}</span> :
                      need ? <span className="status need">{need} open</span> : <span className="status full">Covered</span>}
                    <span className="spacer" />
                    <button className="btn ghost sm" onClick={() => setEdit(g)}>•••</button>
                  </div>
                  <div className="teams">{g.home}<span className="vs">vs</span>{g.away}</div>
                  <div className="small muted">📍 {g.venue}{g.code ? ' · ' + g.code : ''}</div>
                  <div className="slots">
                    {g.slots.filter((s) => s.ref_id || g.status === 'scheduled').map((s) => (
                      <button key={s.id} className={'slot ' + (s.ref_id ? 'filled' : 'open')} onClick={() => setPick({ game: g, slot: s })}>
                        <span className="r">{ROLE[s.role]}</span>{s.ref_name || 'Open'}{s.gas && ' ⛽'}
                      </button>
                    ))}
                  </div>
                  {g.note && <div className="note">{g.note}</div>}
                </div>
              );
            })}
          </div>
        ))}
      {pick && <PickRef pick={pick} refs={refs} onPick={assign} onClose={() => setPick(null)}
        onGas={async () => { await rpc('admin_toggle_gas', { p_slot: pick.slot.id }); setPick(null); load(); }}
        onRemove={async () => { const r = await rpc('admin_remove_slot', { p_slot: pick.slot.id }); if (r !== 'ok') flash('Clear the ref first', true); setPick(null); load(); }} />}
      {edit && <EditGame g={edit} onClose={() => setEdit(null)} reload={load} flash={flash} />}
    </>
  );
}

function PickRef({ pick, refs, onPick, onClose, onGas, onRemove }) {
  const [q, setQ] = useState('');
  const g = pick.game, s = pick.slot;
  const onGame = new Set(g.slots.map((x) => x.ref_id).filter(Boolean));
  const list = refs.filter((r) => r.active && r.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <b>{ROLE[s.role] === 'Ref' ? 'Referee' : 'Linesman'}: {g.home} v {g.away}</b>
        <div className="small muted">{fmtDay(g.starts_at, 'en')} {fmtTime(g.starts_at)} · {g.venue}</div>
        <div className="row" style={{ marginTop: 12 }}>
          {s.ref_id && <button className="btn red sm" onClick={() => onPick(null)}>Remove {s.ref_name}</button>}
          {s.ref_id && <button className="btn light sm" onClick={onGas}>{s.gas ? 'Remove gas ⛽' : 'Add gas ⛽'}</button>}
          {!s.ref_id && <button className="btn ghost sm" onClick={onRemove}>Delete this spot</button>}
        </div>
        <input className="input" style={{ marginTop: 12 }} placeholder="Search ref…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        <div className="reflist">
          {list.map((r) => (
            <button key={r.id} disabled={onGame.has(r.id)} onClick={() => onPick(r.id)} style={onGame.has(r.id) ? { opacity: .4 } : {}}>
              <span>{r.name} {r.grade && <span className="grade">· {r.grade}</span>}</span>
              <span className="small muted">{r.games_worked} games · {r.upcoming} upcoming</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function EditGame({ g, onClose, reload, flash }) {
  const [note, setNote] = useState(g.note || '');
  const act = async (fn, args, msg) => { const r = await rpc(fn, args); if (r === 'ok') flash(msg); else flash(r, true); onClose(); reload(); };
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <b>{g.home} v {g.away}</b>
        <div className="small muted">{fmtDay(g.starts_at, 'en')} {fmtTime(g.starts_at)} · status: {g.status}</div>
        {g.site_officials?.length > 0 && <p className="small">Website game sheet: <b>{g.site_officials.join(', ')}</b></p>}
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn light sm" onClick={() => act('admin_add_slot', { p_game: g.id, p_role: 'R' }, 'Ref spot added')}>+ Ref spot</button>
          <button className="btn light sm" onClick={() => act('admin_add_slot', { p_game: g.id, p_role: 'L' }, 'Linesman spot added')}>+ Linesman spot</button>
          {g.site_officials?.length > 0 && <button className="btn light sm" onClick={() => act('admin_use_website', { p_game: g.id }, 'Matched to website')}>Use website officials</button>}
        </div>
        <label className="f">Note (refs don't see this)</label>
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn sm" onClick={() => act('admin_set_game', { p_game: g.id, p_status: null, p_note: note }, 'Saved')}>Save note</button>
          <span className="spacer" />
          {g.status !== 'final' && <button className="btn green sm" onClick={() => act('admin_set_game', { p_game: g.id, p_status: 'final', p_note: note }, 'Marked played')}>Mark played</button>}
          {g.status !== 'cancelled' && <button className="btn red sm" onClick={() => act('admin_set_game', { p_game: g.id, p_status: 'cancelled', p_note: note }, 'Cancelled')}>Cancel game</button>}
          {g.status !== 'scheduled' && <button className="btn ghost sm" onClick={() => act('admin_set_game', { p_game: g.id, p_status: 'scheduled', p_note: note }, 'Back to scheduled')}>Undo</button>}
        </div>
      </div>
    </div>
  );
}

// ---------------- Refs ----------------
function Refs({ flash }) {
  const [refs, setRefs] = useState(null);
  const [edit, setEdit] = useState(null);
  const load = useCallback(() => rpc('admin_refs').then(setRefs), []);
  useEffect(() => { load(); }, [load]);
  if (!refs) return <div className="empty">Loading…</div>;
  const claimed = refs.filter((r) => r.claimed).length;
  const copy = (r) => navigator.clipboard.writeText(refLink(r.token)).then(() => flash('Link copied'));
  const wa = (r) => {
    const text = (WA_INVITE[r.lang] || WA_INVITE.he)(r.name.split(' ')[0], refLink(r.token));
    window.open(`https://wa.me/${waPhone(r.phone)}?text=${encodeURIComponent(text)}`, '_blank');
  };
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <span className="muted">{refs.filter((r) => r.active).length} refs · {claimed} signed up</span>
        <span className="spacer" />
        <button className="btn sm" onClick={() => setEdit({})}>+ Add ref</button>
      </div>
      <div className="card">
        {refs.map((r) => (
          <div className="refrow" key={r.id} style={r.active ? {} : { opacity: .45 }}>
            <div className="avatar">{r.name.split(' ').map((x) => x[0]).slice(0, 2).join('')}</div>
            <div style={{ flex: 1, minWidth: 140 }}>
              <b>{r.name}</b> {r.grade && <span className="grade">· {r.grade}</span>}
              <div className="small muted">{r.claimed ? '✅ signed up' : '⏳ not signed up'} {r.phone ? '· ' + r.phone : ''}</div>
            </div>
            <div className="stat"><b>{r.games_worked}</b><span>worked</span></div>
            <div className="stat"><b>{r.upcoming}</b><span>upcoming</span></div>
            <div className="stat"><b style={r.drops > 2 ? { color: 'var(--red)' } : {}}>{r.drops}</b><span>drops</span></div>
            <div className="row">
              {r.phone && <button className="btn green sm" onClick={() => wa(r)}>Send link</button>}
              <button className="btn light sm" onClick={() => copy(r)}>Copy link</button>
              <button className="btn ghost sm" onClick={() => setEdit(r)}>Edit</button>
            </div>
          </div>
        ))}
      </div>
      {edit && <EditRef r={edit} onClose={() => setEdit(null)} reload={load} flash={flash} />}
    </>
  );
}

function EditRef({ r, onClose, reload, flash }) {
  const [f, setF] = useState({ name: r.name || '', grade: r.grade || '', phone: r.phone || '', email: r.email || '', active: r.active ?? true });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  async function save() {
    await rpc('admin_save_ref', { p_id: r.id || null, p_name: f.name, p_grade: f.grade, p_phone: f.phone, p_email: f.email, p_active: f.active });
    flash('Saved'); onClose(); reload();
  }
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <b>{r.id ? 'Edit ref' : 'Add ref'}</b>
        <label className="f">Full name (as on the game sheet)</label><input className="input" value={f.name} onChange={set('name')} />
        <label className="f">Grade (A / B / C)</label><input className="input" value={f.grade} onChange={set('grade')} />
        <label className="f">Phone</label><input className="input" value={f.phone} onChange={set('phone')} dir="ltr" />
        <label className="f">Email</label><input className="input" value={f.email} onChange={set('email')} dir="ltr" />
        {r.id && <label className="row" style={{ marginTop: 12 }}><input type="checkbox" checked={f.active} onChange={set('active')} /> Active</label>}
        <div className="row" style={{ marginTop: 16 }}>
          <button className="btn" onClick={save} disabled={!f.name}>Save</button>
          {r.id && <button className="btn ghost sm" onClick={async () => { if (confirm('Make a new link? The old one stops working.')) { await rpc('admin_new_link', { p_id: r.id }); flash('New link made'); onClose(); reload(); } }}>New link</button>}
        </div>
      </div>
    </div>
  );
}

// ---------------- Pay ----------------
function Pay() {
  const months = [];
  for (let d = new Date('2026-11-15'); d <= new Date(Date.now() + 86400000 * 20); d.setMonth(d.getMonth() + 1)) months.push(d.toISOString().slice(0, 7));
  const [month, setMonth] = useState(months[months.length - 1] > todayISO().slice(0, 7) ? todayISO().slice(0, 7) : months[months.length - 1]);
  const [rows, setRows] = useState(null);
  useEffect(() => { setRows(null); rpc('admin_pay', { p_month: month }).then(setRows); }, [month]);
  const sum = (k) => (rows || []).reduce((n, r) => n + Number(r[k] || 0), 0);
  function csv() {
    const head = 'Name,D1+D2,Masters+U16,U13+U10+Girls,Gas,Games,Game pay,Bonus,Total';
    const body = rows.map((r) => [r.name, r.tier_a, r.tier_b, r.tier_c, r.gas, r.games, r.game_pay, r.bonus, r.total].join(','));
    const blob = new Blob([[head, ...body].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `ref-pay-${month}.csv`; a.click();
  }
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        {months.map((m) => <button key={m} className={'btn sm ' + (m === month ? '' : 'light')} onClick={() => setMonth(m)}>{new Date(m + '-15').toLocaleString('en', { month: 'short', year: 'numeric' })}</button>)}
        <span className="spacer" />
        <button className="btn ghost sm" onClick={csv} disabled={!rows?.length}>⬇ Download CSV</button>
      </div>
      <p className="small muted">Only games marked played (final on the website) count. Set the per-game rates in Settings.</p>
      <div className="card scroll">
        {!rows ? 'Loading…' : !rows.length ? <div className="empty">No played games this month yet.</div> : (
          <table className="tbl">
            <thead><tr><th>Ref</th><th className="num">D1+D2</th><th className="num">Masters+U16</th><th className="num">U13/U10/Girls</th><th className="num">Gas</th><th className="num">Game pay</th><th className="num">Bonus</th><th className="num">Total ₪</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.name}><td>{r.name}</td><td className="num">{r.tier_a}</td><td className="num">{r.tier_b}</td><td className="num">{r.tier_c}</td><td className="num">{r.gas}</td>
                <td className="num">{Number(r.game_pay).toLocaleString()}</td><td className="num">{Number(r.bonus).toLocaleString()}</td><td className="num"><b>{Number(r.total).toLocaleString()}</b></td></tr>
            ))}</tbody>
            <tfoot><tr><td>Total</td><td className="num">{sum('tier_a')}</td><td className="num">{sum('tier_b')}</td><td className="num">{sum('tier_c')}</td><td className="num">{sum('gas')}</td>
              <td className="num">{sum('game_pay').toLocaleString()}</td><td className="num">{sum('bonus').toLocaleString()}</td><td className="num">{sum('total').toLocaleString()}</td></tr></tfoot>
          </table>
        )}
      </div>
    </>
  );
}

// ---------------- Checks ----------------
function Checks({ checks, reload, flash }) {
  const [refs, setRefs] = useState([]);
  useEffect(() => { rpc('admin_refs').then(setRefs); }, []);
  if (!checks) return <div className="empty">Loading…</div>;
  const act = async (fn, args, msg) => { const r = await rpc(fn, args); if (r === 'ok') flash(msg); else flash(r, true); reload(); };
  const none = !checks.mismatches.length && !checks.unknown_names.length && !checks.unconfirmed.length && !checks.open_soon.length;
  return (
    <>
      {none && <div className="empty"><div style={{ fontSize: 44 }}>✅</div>Everything matches. Nothing to fix.</div>}
      {checks.open_soon.length > 0 && <>
        <h2>🚨 Open spots in the next 3 days</h2>
        {checks.open_soon.map((g) => <div className="card" key={g.id}><b>{fmtDay(g.starts_at, 'en')} {fmtTime(g.starts_at)}</b> · {LEAGUE_NAMES[g.league]} · {g.home} v {g.away} — <span style={{ color: 'var(--red)' }}>{g.open_spots} open</span></div>)}
      </>}
      {checks.mismatches.length > 0 && <>
        <h2>Website says different refs</h2>
        <p className="small muted">The website wins. Tap to copy the website's officials onto the game (this changes pay).</p>
        {checks.mismatches.map((m) => (
          <div className="card" key={m.game_id}>
            <b>{fmtDay(m.starts_at, 'en')}</b> · {LEAGUE_NAMES[m.league]} · {m.home} v {m.away}
            <div className="small" style={{ marginTop: 6 }}>Website: <b>{m.site_officials.join(', ')}</b><br />Ours: <b>{(m.assigned || []).join(', ') || '—'}</b></div>
            <button className="btn sm" style={{ marginTop: 10 }} onClick={() => act('admin_use_website', { p_game: m.game_id }, 'Fixed')}>Use website</button>
          </div>
        ))}
      </>}
      {checks.unknown_names.length > 0 && <>
        <h2>New names on the website</h2>
        <p className="small muted">Pick who this is (a new spelling), or add them as a new ref in Refs.</p>
        {checks.unknown_names.map((n) => (
          <div className="card row" key={n}><b>{n}</b><span className="spacer" />
            <select className="input" style={{ maxWidth: 220 }} defaultValue="" onChange={(e) => e.target.value && act('admin_add_alias', { p_alias: n, p_ref: e.target.value }, 'Linked')}>
              <option value="">This is…</option>{refs.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
        ))}
      </>}
      {checks.unconfirmed.length > 0 && <>
        <h2>Played? Not on the website yet</h2>
        <p className="small muted">These aren't paid until the website shows a result, or you mark them played.</p>
        {checks.unconfirmed.map((g) => (
          <div className="card" key={g.id}>
            <b>{fmtDay(g.starts_at, 'en')} {fmtTime(g.starts_at)}</b> · {LEAGUE_NAMES[g.league]} · {g.home} v {g.away}
            <div className="small muted">Refs: {(g.crew || []).join(', ') || 'none'}</div>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn green sm" onClick={() => act('admin_set_game', { p_game: g.id, p_status: 'final', p_note: 'Marked played by admin' }, 'Marked played')}>It was played</button>
              <button className="btn ghost sm" onClick={() => act('admin_set_game', { p_game: g.id, p_status: 'cancelled', p_note: g.note }, 'Cancelled')}>Didn't happen</button>
            </div>
          </div>
        ))}
      </>}
    </>
  );
}

// ---------------- Settings ----------------
function Settings({ flash }) {
  const [s, setS] = useState(null);
  useEffect(() => { rpc('admin_settings').then(setS); }, []);
  if (!s) return <div className="empty">Loading…</div>;
  const upd = (list, i, k, v) => { const c = { ...s }; c[list] = c[list].map((x, j) => (j === i ? { ...x, [k]: v } : x)); setS(c); };
  return (
    <>
      <h2>Pay per game (₪)</h2>
      <div className="card scroll">
        <table className="tbl">
          <thead><tr><th>Leagues</th><th className="num">Referee</th><th className="num">Linesman</th></tr></thead>
          <tbody>{s.tiers.map((t, i) => (
            <tr key={t.code}><td>{t.label}</td>
              <td className="num"><input className="input" style={{ width: 90 }} type="number" value={t.ref_rate} onChange={(e) => upd('tiers', i, 'ref_rate', e.target.value)} /></td>
              <td className="num"><input className="input" style={{ width: 90 }} type="number" value={t.linesman_rate} onChange={(e) => upd('tiers', i, 'linesman_rate', e.target.value)} /></td></tr>
          ))}</tbody>
        </table>
      </div>
      <h2>Rules</h2>
      <div className="card">
        {s.settings.map((x, i) => (
          <div className="row" key={x.key} style={{ marginBottom: 8 }}><span style={{ flex: 1 }}>{x.label}</span>
            <input className="input" style={{ width: 100 }} type="number" value={x.value} onChange={(e) => upd('settings', i, 'value', e.target.value)} /></div>
        ))}
      </div>
      <h2>Which pay group is each league in?</h2>
      <div className="card">
        {s.leagues.map((l, i) => (
          <div className="row" key={l.code} style={{ marginBottom: 8 }}><span style={{ flex: 1 }}><span className={'chip ' + l.code}>{l.name}</span></span>
            <select className="input" style={{ width: 200 }} value={l.tier} onChange={(e) => upd('leagues', i, 'tier', e.target.value)}>
              {s.tiers.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
            </select></div>
        ))}
      </div>
      <button className="btn big" onClick={async () => { await rpc('admin_save_settings', { p: s }); flash('Saved'); }}>Save settings</button>
    </>
  );
}
