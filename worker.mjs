const SERVICES = new Set(['360° Digital Marketing','Performance Marketing','Creative Direction','Website & E-commerce','CRO & Analytics','AI & Automation','SEO, AEO & GEO','Video Production','Social Media Management','Other / Not sure yet']);
const BUDGETS = new Set(['','Under $500','USD $500–$1,499','USD $1,500–$2,999','USD $3,000+','Discuss in a call']);
const HOSTS = new Set(['mohitparmar.agency','www.mohitparmar.agency']);
const json = (value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
export default {async fetch(request,env) {
  const url=new URL(request.url);
  if(url.pathname!='/api/enquiry') return env.ASSETS.fetch(request);
  if(request.method!=='POST') return json({error:'Method not allowed'},405);
  if(!HOSTS.has(url.hostname)||request.headers.get('origin')!==url.origin) return json({error:'Same-origin request required'},403);
  if(!(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json')) return json({error:'JSON required'},415);
  if(Number(request.headers.get('content-length')||0)>12000) return json({error:'Request too large'},413);
  try {
    const ip=request.headers.get('cf-connecting-ip')||'unknown';
    const {success}=await env.LEAD_LIMIT.limit({key:ip});
    if(!success) return json({error:'Too many requests. Please try again in a minute.'},429);
    const reader=request.body?.getReader();
    if(!reader) return json({error:'Request body required'},400);
    const chunks=[];let size=0;
    try {while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>12000){await reader.cancel();return json({error:'Request too large'},413)}chunks.push(value)}}finally{reader.releaseLock()}
    const bytes=new Uint8Array(size);let offset=0;
    for(const part of chunks){bytes.set(part,offset);offset+=part.byteLength}
    let data;try{data=JSON.parse(new TextDecoder().decode(bytes))}catch{return json({error:'Invalid JSON'},400)}
    if(!data||typeof data!=='object'||Array.isArray(data))return json({error:'Invalid request'},400);
    const val=(key)=>typeof data[key]==='string'?data[key].trim():'';
    const name=val('name'),email=val('email').toLowerCase(),service=val('service'),details=val('details'),website=val('website'),budget=val('budget');
    if(val('fax'))return json({error:'Unable to submit request.'},400);
    if(!name||name.length>90||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>200||!SERVICES.has(service)||!details||details.length>1600||website.length>250||!BUDGETS.has(budget))return json({error:'Please check the enquiry details.'},400);
    if(website){try{const site=new URL(website);if(!['http:','https:'].includes(site.protocol)||site.username||site.password)throw Error()}catch{return json({error:'Please enter a valid website URL, including https://.'},400)}}
    const ref=crypto.randomUUID();
    const now=new Date().toISOString();
    await env.AGENCY_LEADS.put('lead:'+now+':'+ref,JSON.stringify({ref,receivedAt:now,name,email,service,details,website,budget,status:'new'}),{expirationTtl:15552000});
    return json({ok:true,reference:ref},201);
  }catch(e){console.error('Agency enquiry processing failed',e?.name||'Error');return json({error:'We could not save your enquiry. Please try again or contact Mohit by email.'},503)}
}};