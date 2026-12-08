# Need-Centric Consultancy website (React + Vite)

Live domain: https://needcentricconsultancy.org

## Run locally
    npm install
    npm run dev          # serves the site AND the /api functions (forms, Quick Assessment) in dev mode

## Deploy: GitHub → Vercel

1. **Push to GitHub**
   ```
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/<your-username>/need-centric-consultancy.git
   git push -u origin main
   ```

2. **Import into Vercel**
   - vercel.com → Add New → Project → select the repo.
   - Framework preset: Vite (auto-detected). Build command `npm run build`, output `dist` (auto-filled).

3. **Add environment variables** (Project → Settings → Environment Variables) **before** your first real deploy, or redeploy after adding them:
   - `RESEND_API_KEY`, `NOTIFY_EMAIL`, `FROM_EMAIL` — required for the Assessment, Proposal and Consultation forms to actually send you an email (via https://resend.com — verify your sending domain there first).
   - `PSI_API_KEY` — optional; raises the Google PageSpeed quota used by the Quick Assessment's Speed tab.
   - `VITE_CONTACT_EMAIL`, `VITE_WHATSAPP`, `VITE_WHATSAPP_URL`, `VITE_TELEGRAM_URL`, `VITE_X_URL`, `VITE_BOOKING_URL`, `VITE_GA_ID` — public-facing contact/social links and analytics ID.

4. **Connect the domain**
   - Project → Settings → Domains → Add → `needcentricconsultancy.org` (and `www.needcentricconsultancy.org`).
   - Vercel shows the exact A/CNAME records to add at your registrar's DNS panel.
   - SSL is issued automatically once DNS resolves — no action needed.

5. **After adding env vars**, trigger a redeploy (Vercel → Deployments → ⋯ → Redeploy) so the forms and assessment pick them up.

## Real website assessment results (live APIs)

The Quick Assessment is already wired to real services. Nothing is mocked:
- `api/assess.js` fetches the visitor's website from the server and checks what it can actually observe (title, description, headings, robots.txt, sitemap, HTTPS and security headers, links, images, social profiles, structured data, calls to action).
- `api/speed.js` asks Google PageSpeed Insights for the speed scores and Core Web Vitals.

They go live as soon as the site is deployed:
- **Vercel:** nothing extra to do. `vercel.json` already enables the `/api` functions (60 second limit for the speed check).
- **Netlify:** `netlify.toml`, `netlify/functions/` and the `/api/*` line in `public/_redirects` run the same handlers as Netlify Functions.
- **Locally:** `npm run dev` serves the same `/api` endpoints.

**Add a Google PageSpeed key (strongly recommended).** Without a key Google rate-limits requests and the Speed tab will often show a "rate-limiting" message.
1. Go to https://console.cloud.google.com and create (or pick) a project.
2. APIs & Services, then Library: search "PageSpeed Insights API" and click Enable.
3. APIs & Services, then Credentials: Create credentials, then API key. Restrict the key to the PageSpeed Insights API.
4. In your host's dashboard (Vercel: Settings, Environment Variables; Netlify: Site configuration, Environment variables) add `PSI_API_KEY` with that key.
5. Redeploy so the functions pick it up.

**Check it is working** after deploying (replace the domain):
- `https://needcentricconsultancy.org/api/assess?url=example.com` returns JSON with an `overall` score and a `findings` list.
- `https://needcentricconsultancy.org/api/speed?url=example.com&strategy=mobile` returns JSON with `scores` (allow 15 to 40 seconds).

Notes: some websites block automated requests, and the tool then reports that it could not reach the site. Private or local addresses are rejected on purpose. The enquiry forms need `RESEND_API_KEY`, `NOTIFY_EMAIL` and `FROM_EMAIL` (see above).

## Security notes

What is already in place:
- **Headers** (`vercel.json`, and `public/_headers` for Netlify): HSTS, no framing (clickjacking), no content-type sniffing, strict referrer policy, restricted browser features, and `no-store` on API answers.
- **Content-Security-Policy-Report-Only** carries a full strict policy. It only logs in the browser console (nothing is blocked). After a week of normal browsing with no warnings in the console, change the header name to `Content-Security-Policy` in `vercel.json` and `public/_headers` to enforce it. If you add new tracking or chat tools through Tag Manager, add their domains to the policy first.
- **Assessment tool** (`lib/safe-fetch.js`): refuses internal and private addresses (checked when each connection is made and on every redirect), allows only ports 80/443, caps how much it downloads, and uses linear-time page parsing.
- **Rate limits** (`lib/rate-limit.js`): per visitor, per running server instance. This is best-effort. For real protection also add a rate-limit rule in your host (Vercel: Firewall, rate limiting rules on `/api/*`).
- **Forms:** values are escaped and length-limited, emails are validated strictly, and a hidden honeypot field catches simple bots.

Accounts to protect with 2-step verification (passkey or authenticator app, not SMS where possible): GitHub, Vercel (or Netlify), your domain registrar, Google (Analytics, Search Console, Tag Manager), Resend, and the email inboxes that receive enquiries. Anyone who can publish in Tag Manager can run code on your site, so keep that access list short.

## Build and hosting notes

- `npm run build` writes every page as a real HTML file (prerender), plus `404.html`, `llms.txt` and `llms-full.txt`. If the prerender step fails, the build stops with an error on purpose: your previous deployment stays live, because without the page files visitors would hit "not found".
- Unknown addresses return a real 404 status with the "page not found" page (no catch-all rewrite). When you add a new page or article, add it to `routes` in `src/entry-server.jsx` (articles are picked up automatically) and to `public/sitemap.xml`.
- `/website-check` is a short, shareable address that sends visitors to the assessment tool on the home page. Inside the site, link to `/#website-check` directly.

## Architecture
Content lives in `src/data.js`; pages and components in `src/App.jsx`; styles in `src/styles.css`. `api/enquiry.js` emails form submissions via Resend; `api/assess.js` and `api/speed.js` power the Quick Assessment (site analysis + Google PageSpeed).
