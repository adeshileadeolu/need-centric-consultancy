// Fetches the target site server-side and reports only what can actually be observed.
import {safeFetch} from '../lib/safe-fetch.js';
import {limited} from '../lib/rate-limit.js';
const UA='NeedCentricAssessBot/1.0 (website assessment)';
const priv=h=>!h.includes('.')||/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h);
// Linear-time helpers: a page built to be slow (thousands of unclosed tags) cannot tie the function up.
const stripBlocks=s=>{const lo=s.toLowerCase(),tags=['<script','<style','<noscript'],nx={};let out='',i=0;
  const find=t=>{if(nx[t]===-1)return -1;if(nx[t]===undefined||nx[t]<i)nx[t]=lo.indexOf(t,i);return nx[t]};
  while(i<s.length){let a=-1,tag='';for(const t of tags){const p=find(t);if(p>=0&&(a<0||p<a)){a=p;tag=t}}
    if(a<0){out+=s.slice(i);break}
    out+=s.slice(i,a)+' ';const e=lo.indexOf('</'+tag.slice(1),a);if(e<0)break;const g=lo.indexOf('>',e);if(g<0)break;i=g+1}
  return out};
const stripTags=s=>{let out='',i=0;while(i<s.length){const a=s.indexOf('<',i);if(a<0){out+=s.slice(i);break}out+=s.slice(i,a)+' ';const b=s.indexOf('>',a+1);if(b<0)break;i=b+1}return out};
const anchors=html=>{const out=[],re=/<a\b/gi;let m,c=0;while((m=re.exec(html))&&++c<=20000){const w=html.slice(m.index,m.index+2000),end=w.indexOf('>');if(end<0)continue;const h=/href=["']([^"'#][^"']*)["']/i.exec(w.slice(0,end+1));if(!h)continue;const inner=html.slice(m.index+end+1,m.index+end+301),e2=inner.search(/<\/a/i);out.push([h[1],stripTags(e2<0?inner:inner.slice(0,e2)).trim()])}return out};
const g=(re,s)=>((s.match(re)||[])[1]||'').trim(),uniq=a=>[...new Set(a)];
// createHandler is exported so tests can run the handler against local servers; the deployed function uses the strict defaults.
export const createHandler=(cfg={})=>{
const F=async(u,t=10000,o={})=>safeFetch(u,{timeout:t,userAgent:UA,follow:o.redirect!=='manual',maxBytes:o.maxBytes||800000,ports:cfg.ports,lookup:cfg.lookup});
return async function handler(req,res){
  if(limited(req,'assess',cfg.max||12,10*60*1000))return res.status(429).json({error:'Too many checks from your connection. Please wait a few minutes and try again.'});
  let url;try{let r=String(req.query.url||'').trim();if(!/^https?:\/\//i.test(r))r='https://'+r;url=new URL(r);if(priv(url.hostname))throw 0}catch{return res.status(400).json({error:'Enter a valid public website address.'})}
  const t0=Date.now(),r=await F(url.href,12000,{maxBytes:600000});
  if(!r)return res.status(502).json({error:'We could not reach that website. Check the address; some sites also block automated requests.'});
  const ms=Date.now()-t0,html=(await r.text()).slice(0,600000),H=r.headers,fu=new URL(r.url),host=fu.hostname.replace(/^www\./,'');
  const [rb,sm,hp]=await Promise.all([F(fu.origin+'/robots.txt',6000,{maxBytes:200000}),F(fu.origin+'/sitemap.xml',6000,{maxBytes:100000}),fu.protocol==='https:'?F('http://'+fu.host,6000,{redirect:'manual',maxBytes:1000}):null]);
  const robots=rb&&rb.ok?await rb.text():'',smt=sm&&sm.ok?(await sm.text()).slice(0,3000):'';
  const hasRobots=/user-agent/i.test(robots),blocked=/user-agent:\s*\*[^]*?disallow:\s*\/\s*(\n|$)/i.test(robots),hasSm=/<urlset|<sitemapindex/i.test(smt)||/sitemap:/i.test(robots);
  const txt=stripTags(stripBlocks(html));
  const words=txt.split(/\s+/).filter(w=>/\w/.test(w)).length,all=html.toLowerCase();
  const title=g(/<title[^>]{0,2000}>([^<]*)/i,html).replace(/\s+/g,' '),meta=g(/<meta[^>]{1,2000}name=["']description["'][^>]{0,2000}content=["']([^"']*)/i,html)||g(/<meta[^>]{1,2000}content=["']([^"']*)["'][^>]{0,2000}name=["']description["']/i,html);
  const n=t=>(html.match(new RegExp('<'+t+'[\\s>]','gi'))||[]).length,h1=n('h1'),h2=n('h2'),h3=n('h3');
  const links=anchors(html);
  const ext=l=>{try{return new URL(l,fu).hostname.replace(/^www\./,'')!==host}catch{return false}};
  const internal=links.filter(l=>!ext(l[0])&&!/^(mailto|tel|javascript)/i.test(l[0])).length,external=links.filter(l=>ext(l[0])).length,generic=links.filter(l=>/^(click here|read more|here|learn more|more)$/i.test(l[1])).length,hrefs=links.map(l=>l[0]).join(' ').toLowerCase();
  const imgs=html.match(/<img\b[^>]{0,2000}>/gi)||[],noAlt=imgs.filter(i=>!/\balt=["'][^"']+/i.test(i)).length,modern=imgs.filter(i=>/\.(webp|avif|svg)/i.test(i)).length,lazy=imgs.filter(i=>/loading=["']lazy/i.test(i)).length;
  const soc={Facebook:/facebook\.com/,LinkedIn:/linkedin\.com/,Instagram:/instagram\.com/,'X / Twitter':/twitter\.com|x\.com\//,YouTube:/youtube\.com/,TikTok:/tiktok\.com/},socials=Object.keys(soc).filter(k=>soc[k].test(hrefs));
  const schema=uniq([...html.matchAll(/"@type"\s*:\s*"([^"]+)"/g)].map(m=>m[1])),og=['og:title','og:description','og:image'].filter(x=>new RegExp('property=["\']'+x,'i').test(html)).length;
  const cta=[...html.matchAll(/<(a|button)\b[^>]{0,2000}>([^<]{2,40})</gi)].filter(m=>/contact|book|get started|request|quote|enquir|schedule|call us|subscribe|sign up|buy|shop|demo|consult/i.test(m[2])).length;
  // Many sites (including single-page apps) start analytics from their own scripts, e.g. after a cookie choice, so look there too.
  const aRe=/gtag\(|googletagmanager|google-analytics|fbq\(|plausible|matomo|hotjar|clarity\.ms/;
  const scriptUrls=[...html.matchAll(/<script\b[^>]{0,2000}\bsrc=["']([^"']+)["']/gi)].map(m=>{try{return new URL(m[1],fu)}catch{return null}}).filter(u=>u&&u.origin===fu.origin).slice(0,3);
  const jsText=(await Promise.all(scriptUrls.map(async u=>{const x=await F(u.href,6000,{maxBytes:400000});return x&&x.ok?(await x.text()).toLowerCase():''}))).join('\n');
  const analytics=aRe.test(all)||aRe.test(jsText),noidx=/<meta[^>]{1,2000}name=["']robots["'][^>]{0,2000}noindex/i.test(html)||/noindex/i.test(H.get('x-robots-tag')||'');
  const tech=['wp-content:WordPress','cdn.shopify:Shopify','wixstatic:Wix','squarespace:Squarespace','_next/:Next.js','webflow:Webflow'].filter(x=>all.includes(x.split(':')[0])).map(x=>x.split(':')[1]);
  const csp=H.get('content-security-policy')||'',sec=[['HSTS',H.get('strict-transport-security')],['Content-Security-Policy',csp],['X-Content-Type-Options',H.get('x-content-type-options')],['Clickjacking protection',H.get('x-frame-options')||/frame-ancestors/i.test(csp)],['Referrer-Policy',H.get('referrer-policy')]],missing=sec.filter(s=>!s[1]).map(s=>s[0]);
  const thin=html.length<2500||(words<80&&/id=["'](root|__next|app)["']/.test(html));
  const f=[],k=(lens,w,s,msg,fix)=>f.push({lens,w,s,msg,fix}),T=(c,p)=>c?'pass':p?'warn':'fail',tl=title.length,ml=meta.length;
  k('Discoverability',3,T(tl>=30&&tl<=65,tl>0),tl?`Page title is ${tl} characters.`:'No page title found.','Write a unique 30–65 character title that leads with what you do and who for. It is the strongest on-page signal in search results.');
  k('Discoverability',3,T(ml>=120&&ml<=165,ml>0),ml?`Meta description is ${ml} characters.`:'No meta description found.','Add a 120–160 character description stating your value and inviting the click.');
  k('Discoverability',2,T(h1===1,h1>1),`${h1} main heading(s) (H1) found.`,'Use exactly one H1 naming the page topic in the words your customers use.');
  k('Discoverability',1,T(h2>=2,h2===1),`${h2} section headings (H2) found.`,'Structure content under clear H2/H3 headings so people and search engines can scan it.');
  k('Discoverability',3,T(!noidx),noidx?'The page tells search engines not to index it.':'The page can be indexed.','Remove the noindex directive unless the page is meant to be hidden.');
  k('Discoverability',1,T(/rel=["']canonical/i.test(html)),/rel=["']canonical/i.test(html)?'A canonical URL is set.':'No canonical URL found.','Set a canonical URL to prevent duplicate-content dilution.');
  k('Discoverability',1,T(hasRobots&&!blocked,hasRobots),hasRobots?(blocked?'robots.txt blocks all crawlers.':'robots.txt found.'):'No robots.txt found.','Publish a robots.txt that guides crawlers and points to your sitemap.');
  k('Discoverability',2,T(hasSm),hasSm?'An XML sitemap was found.':'No XML sitemap found.','Publish and submit an XML sitemap so search engines discover every important page.');
  k('Discoverability',2,T(words>=300,words>=120),`About ${words} words of visible text${thin?' (the site may load content with JavaScript)':''}.`,'Substantive, useful content earns visibility and trust. Explain services, outcomes and proof in depth.');
  k('Discoverability',1,T(internal>=5,internal>=2),`${internal} internal links found.`,'Link related pages together to spread authority and guide visitors deeper.');
  k('Discoverability',1,T(generic===0),generic?`${generic} vague link labels such as "read more".`:'Link labels are descriptive.','Use descriptive link text that tells people and search engines what they will find.');
  k('Discoverability',1,T(/<html[^>]{1,2000}lang=/i.test(html)),/<html[^>]{1,2000}lang=/i.test(html)?'Page language is declared.':'No page language declared.','Declare the page language for search engines and assistive technology.');
  k('Discoverability',1,T(/hreflang=/i.test(html),true),/hreflang=/i.test(html)?'Language/region targeting (hreflang) found.':'No hreflang found. Relevant if you serve several countries or languages.','Add hreflang tags when targeting multiple markets.');
  k('Positioning',2,T(og===3,og>0),`${og} of 3 core Open Graph tags present.`,'Complete the title, description and image tags so shared links look credible.');
  k('Positioning',1,T(/name=["']twitter:card/i.test(html)),/name=["']twitter:card/i.test(html)?'Twitter/X card tags found.':'No Twitter/X card tags found.','Add card tags for polished previews on X.');
  k('Positioning',2,T(schema.some(t=>/Organization|LocalBusiness|ProfessionalService|Corporation|WebSite/.test(t)),schema.length>0),schema.length?`Structured data: ${schema.slice(0,5).join(', ')}.`:'No structured data found.','Add Organization schema so search engines understand who you are and what you offer.');
  k('Positioning',2,T(socials.length>=2,socials.length===1),socials.length?`Linked profiles: ${socials.join(', ')}.`:'No social profiles linked.','Link your active profiles to reinforce brand presence and credibility.');
  k('Positioning',1,T(/rel=["'](shortcut )?icon/i.test(html)),/rel=["'](shortcut )?icon/i.test(html)?'A favicon is set.':'No favicon found.','Add a favicon for brand recognition in tabs and bookmarks.');
  k('Conversion',3,T(/<form/i.test(all)||/mailto:|tel:/.test(hrefs)||/wa\.me|whatsapp/.test(all)),(/<form/i.test(all)||/mailto:|tel:/.test(hrefs)||/wa\.me|whatsapp/.test(all))?'A way to make contact is present.':'No obvious way to make contact on this page.','Make it effortless to enquire: a visible form, email, phone or WhatsApp.');
  k('Conversion',2,T(cta>=2,cta===1),`${cta} action-oriented call(s) to action detected.`,'Give each page a clear primary action phrased around the visitor’s goal.');
  k('Conversion',1,T(/wa\.me|whatsapp|calendly|cal\.com|booking|schedule/.test(all),true),/wa\.me|whatsapp|calendly|cal\.com|booking|schedule/.test(all)?'An instant contact or booking channel was found.':'No instant contact or booking channel found.','Offer a low-friction route such as WhatsApp or online booking.');
  k('Conversion',2,T(analytics),analytics?'Analytics tracking was detected.':'No analytics tracking detected.','Without measurement you cannot see where enquiries are won or lost. Install analytics.');
  k('Trust',1,T(/about/.test(hrefs)),/about/.test(hrefs)?'An About page is linked.':'No About page link found.','An About page answers “who are you?” and is one of the most visited trust pages.');
  k('Trust',2,T(/privacy/.test(hrefs)),/privacy/.test(hrefs)?'A privacy policy is linked.':'No privacy policy link found.','Publish a privacy policy; it is expected by visitors and required in many jurisdictions.');
  k('Trust',1,T(/terms/.test(hrefs)),/terms/.test(hrefs)?'Terms are linked.':'No terms link found.','Link your terms of service or use.');
  k('Trust',2,T(/testimonial|review|case stud|trusted by|our clients|success stor/.test(all)),/testimonial|review|case stud|trusted by|our clients|success stor/.test(all)?'Social proof signals were found.':'No visible social proof (testimonials, reviews, case studies).','Show genuine evidence of results; it is among the strongest conversion levers.');
  k('Trust',1,T(/<address|tel:/.test(all)||/\+\d[\d\s-]{8,}/.test(txt),true),'Physical or phone contact details '+((/<address|tel:/.test(all)||/\+\d[\d\s-]{8,}/.test(txt))?'were found.':'were not found.'),'Visible contact details reassure first-time visitors.');
  k('Experience',3,T(fu.protocol==='https:'),fu.protocol==='https:'?'Served over HTTPS.':'Not served over HTTPS.','HTTPS is a baseline for trust and search performance.');
  if(hp)k('Experience',1,T(hp.status>=300&&hp.status<400&&/^https/i.test(hp.headers.get('location')||''),true),'HTTP to HTTPS redirect '+((hp.status>=300&&hp.status<400&&/^https/i.test(hp.headers.get('location')||''))?'works.':'was not confirmed.'),'Redirect all HTTP traffic to HTTPS.');
  k('Experience',3,T(/name=["']viewport/i.test(html)),/name=["']viewport/i.test(html)?'Mobile viewport configured.':'No mobile viewport tag.','Add a responsive viewport so the site works on phones, where most visits happen.');
  if(imgs.length)k('Experience',2,T(noAlt===0,noAlt/imgs.length<=.25),`${noAlt} of ${imgs.length} images lack alt text.`,'Describe images for accessibility and image search.');
  if(imgs.length>2)k('Experience',1,T(modern/imgs.length>=.5,modern>0),`${modern} of ${imgs.length} images use modern formats (WebP, AVIF, SVG).`,'Serve images in WebP or AVIF to cut load times.');
  if(imgs.length>3)k('Experience',1,T(lazy>0),lazy?`${lazy} images load lazily.`:'No lazy loading detected.','Lazy-load below-the-fold images to speed up first view.');
  k('Experience',2,T(ms<800,ms<2000),`Server responded in about ${ms} ms (includes distance from our server).`,'Slow responses lose visitors. Review hosting, caching and a CDN.');
  k('Technical',2,T(r.status===200),`HTTP status ${r.status}.`,'Key pages should return status 200.');
  k('Technical',2,T(missing.length<=1,missing.length<=3),missing.length?`Missing security headers: ${missing.join(', ')}.`:'All five common security headers present.','Add standard security headers to protect visitors and signal professionalism.');
  k('Technical',2,T(/gzip|br|deflate|zstd/.test(H.get('content-encoding')||'')),/gzip|br|deflate|zstd/.test(H.get('content-encoding')||'')?'Compression is enabled.':'No compression detected.','Enable gzip or Brotli to reduce page weight.');
  k('Technical',1,T(!!H.get('cache-control')),H.get('cache-control')?'Cache headers present.':'No cache-control header.','Set cache headers so returning visitors load faster.');
  k('Technical',1,T(/<meta[^>]{1,2000}charset/i.test(html)||/charset/i.test(H.get('content-type')||'')),'Character encoding '+((/<meta[^>]{1,2000}charset/i.test(html)||/charset/i.test(H.get('content-type')||''))?'is declared.':'is not declared.'),'Declare UTF-8 to avoid garbled text.');
  const val={pass:1,warn:.5,fail:0},sc=a=>Math.round(100*a.reduce((s,x)=>s+x.w*val[x.s],0)/a.reduce((s,x)=>s+x.w,0));
  const lenses=uniq(f.map(x=>x.lens)).map(n=>({n,v:sc(f.filter(x=>x.lens===n))}));
  const pr=x=>x.w*(x.s==='fail'?1:.5),priority=f.filter(x=>x.s!=='pass').sort((a,b)=>pr(b)-pr(a)).slice(0,6);
  res.json({url:fu.href,host,status:r.status,overall:sc(f),lenses,priority,findings:f,thin,profile:{words,headings:[h1,h2,h3],links:{internal,external},images:{total:imgs.length,noAlt},socials,schema:schema.slice(0,6),analytics,tech,server:H.get('server')||'not disclosed',robots:hasRobots,sitemap:hasSm}});
}
};
export default createHandler();
