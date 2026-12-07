// Vercel serverless function (Netlify runs it through netlify/adapt.mjs). Emails each form submission to NOTIFY_EMAIL via Resend.
import {limited} from '../lib/rate-limit.js';
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const clean=(s,n)=>String(s??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,'').slice(0,n);
export default async function handler(req,res){
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  if(limited(req,'enquiry',5,10*60*1000))return res.status(429).json({error:'Too many requests. Please wait a few minutes, or message us on WhatsApp or Telegram.'});
  const b=req.body&&typeof req.body==='object'&&!Array.isArray(req.body)?req.body:{};
  if(b.website_hp)return res.status(200).json({ok:true});
  const {formType,...f}=b;
  const email=clean(f.email,254).trim();
  if(!/^[^@\s<>,;"'()]{1,64}@[^@\s<>,;"'()]{1,190}\.[^@\s<>,;"'()]{2,}$/.test(email))return res.status(400).json({error:'Valid email required'});
  const rows=Object.entries({...f,email}).slice(0,20).map(([k,v])=>`<p><b>${esc(clean(k,40))}:</b> ${esc(clean(v,3000))}</p>`).join('');
  const type=clean(formType||'enquiry',60).replace(/[^\w &\-]/g,'');
  try{
    const r=await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(15000),headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},
      body:JSON.stringify({from:process.env.FROM_EMAIL,to:[process.env.NOTIFY_EMAIL],reply_to:email,subject:`New ${type}`,html:rows})});
    return r.ok?res.status(200).json({ok:true}):res.status(502).json({error:'Could not send. Please email us directly.'});
  }catch{return res.status(502).json({error:'Could not send. Please email us directly.'})}
}
