// Lets the same /api handlers (written for Vercel: handler(req,res)) run as Netlify Functions.
// Vercel ignores this folder; Netlify uses it. The handlers themselves are unchanged.
export default handler => async req => {
  const url = new URL(req.url);
  const r = { method: req.method, query: Object.fromEntries(url.searchParams), headers: Object.fromEntries(req.headers), body: undefined };
  if (req.method === 'POST') { try { r.body = await req.json(); } catch { r.body = {}; } }
  let status = 200, payload = '';
  const headers = { 'Content-Type': 'application/json' };
  const res = {
    status(c) { status = c; return res; },
    json(o) { payload = JSON.stringify(o); return res; },
    setHeader(k, v) { headers[k] = v; return res; },
    end(b) { payload = b ?? ''; return res; }
  };
  try { await handler(r, res); }
  catch (e) { status = 500; payload = JSON.stringify({ error: 'Server error: ' + e.message }); }
  return new Response(payload, { status, headers });
};
