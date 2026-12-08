// Runs after the normal build. Writes each page's real text, title, description and canonical address into
// dist/<page>/index.html so search engines and AI crawlers that do not run JavaScript can read the site.
// Visitors see exactly the same site: the browser still loads the app and takes over as before.
// If anything here fails, the build keeps the normal single-page output, so a deploy is never broken by it.
import {build} from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {buildLlms} from './llms.js';

const SITE='https://needcentricconsultancy.org';
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');

export default async function prerender(){
  const root=process.cwd(),dist=path.join(root,'dist'),ssr=path.join(root,'dist-ssr');
  try{
    await build({logLevel:'warn',build:{ssr:'src/entry-server.jsx',outDir:'dist-ssr',emptyOutDir:true,copyPublicDir:false}});
    const {render,routes,data}=await import(pathToFileURL(path.join(ssr,'entry-server.js')).href);
    const tpl=fs.readFileSync(path.join(dist,'index.html'),'utf8');
    if(!tpl.includes('<div id="root"></div>'))throw new Error('index.html root not found');
    let n=0;const pages={};
    for(const url of routes){
      const {html,seo}=render(url);
      if(seo)pages[url]=seo;
      let out=tpl.replace('<div id="root"></div>','<div id="root">'+html+'</div>');
      if(url!=='/'&&seo){
        const title=seo.title||(seo.t+' | Need-Centric Consultancy'),page=SITE+url;
        out=out.replace(/<title>[\s\S]*?<\/title>/,'<title>'+esc(title)+'</title>')
          .replace(/(<meta name="description" content=")[^"]*(")/,'$1'+esc(seo.d)+'$2')
          .replace(/(<link rel="canonical" href=")[^"]*(")/,'$1'+page+'$2')
          .replace(/(<link rel="alternate" hreflang="[^"]*" href=")[^"]*(")/g,'$1'+page+'$2')
          .replace(/(<meta property="og:title" content=")[^"]*(")/,'$1'+esc(seo.t)+'$2')
          .replace(/(<meta property="og:description" content=")[^"]*(")/,'$1'+esc(seo.d)+'$2')
          .replace(/(<meta property="og:url" content=")[^"]*(")/,'$1'+page+'$2');
        if(url.startsWith('/insights/')){
          const ld={'@context':'https://schema.org','@type':'Article',headline:seo.t,description:seo.d,mainEntityOfPage:page,image:SITE+'/og.png',
            author:{'@type':'Person',name:'Adeshile Adeolu Odunuga',url:SITE+'/about'},
            publisher:{'@type':'Organization',name:'Need-Centric Consultancy',logo:{'@type':'ImageObject',url:SITE+'/logo-512.png'}}};
          out=out.replace('</head>','<script type="application/ld+json">'+JSON.stringify(ld).replace(/</g,'\\u003c')+'</script></head>');
        }
      }
      const file=url==='/'?path.join(dist,'index.html'):path.join(dist,url.slice(1),'index.html');
      fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,out);n++;
    }
    console.log('Prerendered '+n+' pages.');
    // A real "not found" page. The host serves it, with a 404 status, for any address that does not exist.
    const nf=render('/page-not-found');
    fs.writeFileSync(path.join(dist,'404.html'),tpl.replace('<div id="root"></div>','<div id="root">'+nf.html+'</div>')
      .replace(/<title>[\s\S]*?<\/title>/,'<title>Page not found | Need-Centric Consultancy</title>')
      .replace(/(<meta name="description" content=")[^"]*(")/,'$1The page you are looking for does not exist.$2')
      .replace(/<link rel="canonical"[^>]*>/,'').replace(/<link rel="alternate" hreflang[^>]*>/g,'')
      .replace('</head>','<meta name="robots" content="noindex"/></head>'));
    // /website-check is a short, shareable address: it sends visitors to the assessment tool on the home page.
    fs.mkdirSync(path.join(dist,'website-check'),{recursive:true});
    fs.writeFileSync(path.join(dist,'website-check','index.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>Website Quick Assessment | Need-Centric Consultancy</title><meta name="robots" content="noindex"/><meta http-equiv="refresh" content="0;url=/#website-check"/><link rel="canonical" href="'+SITE+'/"/></head><body><p>Taking you to the <a href="/#website-check">Website Quick Assessment</a>…</p><script>location.replace("/#website-check")</script></body></html>');
    // llms.txt / llms-full.txt: plain-Markdown guides for AI tools, built from the same data as the site
    const {short,full}=buildLlms(data,pages);
    fs.writeFileSync(path.join(dist,'llms.txt'),short);fs.writeFileSync(path.join(dist,'llms-full.txt'),full);
    console.log('Wrote llms.txt ('+Math.round(short.length/1024)+' KB) and llms-full.txt ('+Math.round(full.length/1024)+' KB).');
  }catch(e){
    console.error('Prerender FAILED. The build is stopped on purpose, because every page must exist as a file (unknown addresses return a real 404). Your previous deployment stays live. Reason: '+(e&&e.message||e));
    throw e;
  }finally{
    fs.rmSync(ssr,{recursive:true,force:true});
  }
}
