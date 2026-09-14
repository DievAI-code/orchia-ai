import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-admin-grant' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const encoder = new TextEncoder();
async function hash(value: string) { const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value)); return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join(''); }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = Deno.env.get('SUPABASE_URL')!;
  const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return json({ error: 'Access denied' }, 401);
  const token = auth.slice(7);
  const { data: { user }, error } = await service.auth.getUser(token);
  if (error || !user) return json({ error: 'Access denied' }, 401);
  const grant = req.headers.get('x-admin-grant');
  const body = await req.json().catch(() => ({}));
  if (body.action === 'authenticate') {
    if ((await service.rpc('admin_auth_is_limited', { p_user_id: user.id })).data) return json({ error: 'Too many attempts' }, 429);
    const supplied = typeof body.password === 'string' ? body.password : '';
    const expected = Deno.env.get('ADMIN_PASSWORD');
    if (!expected || supplied !== expected) { await service.rpc('admin_auth_record_failure', { p_user_id: user.id }); return json({ error: 'Invalid password' }, 403); }
    const raw = crypto.randomUUID() + crypto.randomUUID();
    const tokenHash = await hash(raw);
    await service.from('admin_grants').delete().eq('user_id', user.id).lt('expires_at', new Date().toISOString());
    const { error: insertError } = await service.from('admin_grants').insert({ user_id: user.id, token_hash: tokenHash, expires_at: new Date(Date.now() + 20 * 60_000).toISOString() });
    if (insertError) return json({ error: 'Admin service unavailable' }, 503);
    await service.rpc('admin_auth_clear_failures', { p_user_id: user.id });
    return json({ grant: raw, expiresIn: 1200 });
  }
  if (body.action === 'logout') {
    if (grant) {
      await service.from('admin_grants').update({ revoked_at: new Date().toISOString() })
        .eq('user_id', user.id).eq('token_hash', await hash(grant));
    }
    return json({ ok: true });
  }
  if (body.action === 'validate') {
    const { data: activeGrant } = grant
      ? await service.from('admin_grants').select('id').eq('user_id', user.id).eq('token_hash', await hash(grant)).is('revoked_at', null).gt('expires_at', new Date().toISOString()).maybeSingle()
      : { data: null };
    const valid = Boolean(activeGrant);
    return valid ? json({ valid: true }) : json({ error: 'Admin session expired' }, 403);
  }
  return json({ error: 'Unknown action' }, 400);
});