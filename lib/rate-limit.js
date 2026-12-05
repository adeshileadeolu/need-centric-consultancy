// Best-effort per-visitor rate limiting for serverless functions. Counts live in each running instance's memory, so
// it slows abuse and accidental floods but is not a substitute for a firewall rule at your host (see README).
const hits = new Map();
export const clientIp = req => {
  const h = req.headers || {};
  const first = v => String(v || '').split(',')[0].trim();
  return first(h['x-vercel-forwarded-for']) || first(h['x-nf-client-connection-ip']) || first(h['x-real-ip']) || first(h['x-forwarded-for']) || (req.socket && req.socket.remoteAddress) || 'unknown';
};
// Returns true when this visitor has gone over the limit for this bucket.
export function limited(req, bucket, max, windowMs) {
  const now = Date.now(), key = bucket + '|' + clientIp(req);
  const e = hits.get(key);
  if (!e || now > e.reset) { hits.set(key, { n: 1, reset: now + windowMs }); if (hits.size > 5000) for (const [k, v] of hits) if (now > v.reset) hits.delete(k); return false; }
  e.n++;
  return e.n > max;
}
