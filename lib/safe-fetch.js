// Server-side fetch for untrusted web addresses (used by the Website Quick Assessment).
// Protects against: requests to internal/private networks (checked when the connection is made, so DNS tricks
// and redirects cannot bypass it), huge or endless responses, decompression bombs, unusual ports and credentials in URLs.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import zlib from 'node:zlib';

const blocked = new net.BlockList();
[['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],
 ['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]]
  .forEach(([a,p])=>blocked.addSubnet(a,p,'ipv4'));
[['::',128],['::1',128],['64:ff9b::',96],['100::',64],['2001:db8::',32],['2002::',16],['fc00::',7],['fe80::',10],['ff00::',8]]
  .forEach(([a,p])=>blocked.addSubnet(a,p,'ipv6'));

export const isBlockedIp = ip => { const f = net.isIP(ip); return f === 0 ? true : blocked.check(ip, f === 4 ? 'ipv4' : 'ipv6'); };

const guardedLookup = (hostname, opts, cb) => {
  dns.lookup(hostname, { ...opts, all: true }, (err, addrs) => {
    if (err) return cb(err);
    if (!addrs.length || addrs.some(a => isBlockedIp(a.address))) return cb(Object.assign(new Error('Blocked address'), { code: 'EBLOCKED' }));
    return opts && opts.all ? cb(null, addrs) : cb(null, addrs[0].address, addrs[0].family);
  });
};

const REDIRECT = new Set([301, 302, 303, 307, 308]);

// Returns null on any failure/refusal. Otherwise {ok,status,url,headers:{get},text()} like fetch().
// opts: {timeout,maxBytes,follow,maxRedirects,ports,userAgent,lookup}
export async function safeFetch(startUrl, opts = {}) {
  const { timeout = 10000, maxBytes = 800000, follow = true, maxRedirects = 5, ports = ['', '80', '443'], userAgent = 'Mozilla/5.0 (compatible)', lookup = guardedLookup } = opts;
  const deadline = AbortSignal.timeout(timeout);
  let url;
  try { url = new URL(startUrl); } catch { return null; }
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || !ports.includes(url.port)) return null;
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host) && isBlockedIp(host)) return null;
    const res = await new Promise(resolve => {
      const lib = url.protocol === 'https:' ? https : http;
      const req = lib.request(url, { method: 'GET', lookup, signal: deadline, headers: { 'User-Agent': userAgent, Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5', 'Accept-Encoding': 'gzip, deflate, br' } }, resolve);
      req.on('error', () => resolve(null));
      req.end();
    });
    if (!res) return null;
    const status = res.statusCode, headers = res.headers;
    if (REDIRECT.has(status) && headers.location && follow) {
      res.destroy();
      try { url = new URL(headers.location, url); } catch { return null; }
      continue;
    }
    const get = n => { const v = headers[n.toLowerCase()]; return v == null ? null : Array.isArray(v) ? v.join(', ') : String(v); };
    const meta = { ok: status >= 200 && status < 300, status, url: url.href, headers: { get } };
    if (REDIRECT.has(status)) { res.destroy(); return { ...meta, text: async () => '' }; }
    // Read the body with a hard size limit (applied after decompression too)
    const enc = (headers['content-encoding'] || '').toLowerCase();
    const dec = enc === 'gzip' ? zlib.createGunzip() : enc === 'br' ? zlib.createBrotliDecompress() : enc === 'deflate' ? zlib.createInflate() : null;
    const body = await new Promise(resolve => {
      const chunks = []; let size = 0, done = false;
      const finish = () => { if (done) return; done = true; res.destroy(); dec && dec.destroy(); resolve(Buffer.concat(chunks).toString('utf8')); };
      const src = dec ? res.pipe(dec) : res;
      src.on('data', c => { chunks.push(c); size += c.length; if (size >= maxBytes) finish(); });
      src.on('end', finish); src.on('error', finish); res.on('error', finish);
      deadline.addEventListener('abort', finish, { once: true });
    });
    return { ...meta, text: async () => body.slice(0, maxBytes) };
  }
  return null; // too many redirects
}
