// Demo mode: the real database code running inside the browser, filled with this season's data.
import { PGlite } from '@electric-sql/pglite';
import schema from '../supabase/schema.sql?raw';
import seed from '../supabase/seed.sql?raw';

export async function start() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role; create schema auth;
    create function auth.uid() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000a0a0'::uuid $$;
    create function auth.jwt() returns jsonb language sql as $$ select '{"email":"demo@ihfi.co.il"}'::jsonb $$;
  `);
  await db.exec(schema);
  await db.exec(seed);
  await db.exec(`
    insert into admins values ('demo@ihfi.co.il', 'Demo admin');
    -- sample rates so the money screens have numbers (set the real ones in Settings)
    update pay_tiers set ref_rate = case code when 'A' then 200 when 'B' then 150 else 100 end, linesman_rate = 100;
    update refs set token = '00000000-0000-0000-0000-000000000001' where full_name = 'Ariel Levites';
    update refs set token = '00000000-0000-0000-0000-000000000002' where full_name = 'Alon Shpinel';
  `);

  async function rpc(fn, args) {
    const keys = Object.keys(args);
    const vals = keys.map((k) => {
      const v = args[k];
      if (Array.isArray(v)) return '{' + v.map((x) => '"' + String(x).replace(/"/g, '\\"') + '"').join(',') + '}';
      if (v && typeof v === 'object') return JSON.stringify(v);
      return v;
    });
    const sql = `select ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`;
    const res = await db.query(sql, vals);
    return res.rows[0].r;
  }
  return { rpc };
}
