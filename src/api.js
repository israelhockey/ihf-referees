// One tiny layer: real Supabase when configured, an in-browser demo database otherwise.
import { createClient } from '@supabase/supabase-js';

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const DEMO = !URL || !KEY || new URLSearchParams(location.search).has('demo');

let supabase = null;
let demo = null;

export async function ready() {
  if (DEMO) {
    if (!demo) demo = await import('./demo.js').then((m) => m.start());
  } else if (!supabase) {
    supabase = createClient(URL, KEY, { auth: { flowType: 'implicit', detectSessionInUrl: true, persistSession: true } });
  }
}

export async function rpc(fn, args = {}) {
  await ready();
  if (DEMO) return demo.rpc(fn, args);
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
}

// ---- admin login (email magic link) ----
export async function session() {
  await ready();
  if (DEMO) return { user: { email: 'demo@ihfi.co.il' } };
  const { data } = await supabase.auth.getSession();
  return data.session;
}
export async function sendLoginLink(email) {
  await ready();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true },
  });
  if (error) throw new Error(error.message);
}
export async function signOut() {
  if (!DEMO) await supabase.auth.signOut();
  location.hash = '#/admin';
  location.reload();
}
export function onAuth(cb) {
  if (DEMO || !supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange(() => cb());
  return () => data.subscription.unsubscribe();
}

export function refLink(token) {
  return location.origin + location.pathname + '#/r/' + token;
}
