// Supabase Edge Function: 校验 Cloudflare Turnstile 后写入评论
// 部署：supabase functions deploy submit-comment
// 密钥：supabase secrets set TURNSTILE_SECRET=你的secret
const TURNSTILE_SECRET = Deno.env.get('TURNSTILE_SECRET') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' }
  });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  try {
    const body = await req.json();
    const pagePath = String(body.page_path || '').slice(0, 200);
    const nickname = String(body.nickname || '').trim().slice(0, 40) || '匿名访客';
    const content = String(body.content || '');
    const token = String(body.token || '');
    const userAgent = String(body.user_agent || '').slice(0, 300);
    const parentId = body.parent_id ? String(body.parent_id) : null;

    if (!pagePath || !content || content.length > 1200) return json({ error: 'invalid' }, 400);
    if (!token) return json({ error: 'captcha_missing' }, 400);
    if (!TURNSTILE_SECRET) return json({ error: 'captcha_not_configured' }, 500);

    const verify = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret: TURNSTILE_SECRET,
        response: token,
        remoteip: req.headers.get('x-forwarded-for') || ''
      })
    });
    const outcome = await verify.json();
    if (!outcome.success) return json({ error: 'captcha_failed' }, 400);

    const payload: Record<string, unknown> = {
      page_path: pagePath,
      nickname,
      content,
      user_agent: userAgent || null,
      status: 'approved'
    };
    if (parentId) payload.parent_id = parentId;

    const insert = await fetch(`${SUPABASE_URL}/rest/v1/comments`, {
      method: 'POST',
      headers: {
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(payload)
    });
    if (!insert.ok) return json({ error: 'insert_failed', detail: await insert.text() }, 500);

    return json({ ok: true });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
