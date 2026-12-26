
const legacyOrigin="https://player22-code.github.io",newOrigin="https://tarocomtai.pages.dev";
const allowedOrigins=new Set([legacyOrigin,newOrigin]);
const corsFor=(origin:string|null)=>({
 ...(origin===null||allowedOrigins.has(origin)?{"Access-Control-Allow-Origin":origin||legacyOrigin}:{}),
 "Access-Control-Allow-Headers":"content-type,apikey,authorization,x-client-info",
 "Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store","Vary":"Origin"
});
const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]||c));
export function winnerMessage(title:string,prize:string,roundId:string,claimEnabled:boolean){
 const subject="Você ganhou uma tiragem!";
 const safeTitle=escapeHtml(title),safePrize=escapeHtml(prize);
 const link="https://tarocomtai.pages.dev/"+(claimEnabled?"?prize="+encodeURIComponent(roundId):"");
 const instructions=claimEnabled?"Acesse sua conta, resgate sua tiragem e envie suas perguntas ou o contexto da leitura. A Tai receberá seu pedido diretamente no painel. Não é necessário pagar nada.":"Entre na sua conta para conferir o resultado e fale com a Tai para combinar sua leitura gratuita. Não é necessário pagar nada.";
 const cta=claimEnabled?"Resgatar minha tiragem":"Conferir meu prêmio";
 const text="Parabéns! Você ganhou uma tiragem de presente!\n\nSorteio: "+title+"\nSeu prêmio: "+prize+"\n\n"+instructions+"\n"+link+"\n\nCom carinho, Tarô com Tai";
 const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Você ganhou!</title></head><body style="margin:0;background:#100c16;font-family:Arial,sans-serif;color:#f8efde"><table width="100%" role="presentation" cellspacing="0" cellpadding="0" style="background:#100c16"><tr><td align="center" style="padding:32px 14px"><table width="100%" role="presentation" cellspacing="0" cellpadding="0" style="max-width:540px;border:1px solid #82663e;background:#20172a;border-radius:16px"><tr><td align="center" style="padding:35px 22px 10px"><div style="font-size:44px;color:#d9ba7a">✧</div><p style="font-size:12px;letter-spacing:4px;color:#d9ba7a;margin:9px 0 25px">TARÔ COM TAI</p><h1 style="font-family:Georgia,serif;font-weight:400;font-size:32px;line-height:1.1;margin:0 0 16px;color:#fff1d5">O destino sorriu para você.</h1><p style="font-size:16px;line-height:1.6;margin:0;color:#d8c7df">Parabéns! Você foi a pessoa sorteada.</p></td></tr><tr><td style="padding:21px 22px"><table width="100%" role="presentation" cellpadding="0" cellspacing="0" style="border:1px solid #b99a62;background:#32243d;border-radius:12px"><tr><td align="center" style="padding:24px 15px"><div style="font-size:11px;letter-spacing:2px;color:#d9ba7a">SUA TIRAGEM DE PRESENTE</div><h2 style="font:400 26px Georgia,serif;color:#fff1d5;margin:12px 0 8px">${safePrize}</h2><p style="font-size:13px;color:#d6c8df;margin:0">Sorteio: ${safeTitle}</p></td></tr></table></td></tr><tr><td align="center" style="padding:0 26px 37px"><p style="color:#e4d5e9;font-size:15px;line-height:1.65;margin:0 0 23px">${instructions}</p><a href="${escapeHtml(link)}" style="display:inline-block;background:#d9ba7a;color:#21172a;padding:15px 27px;text-decoration:none;border-radius:7px;font-weight:bold;font-size:15px">${cta}</a><p style="font-size:13px;color:#c5b3ce;margin:28px 0 0">Com carinho,<br>Tarô com Tai</p></td></tr></table><p style="font-size:11px;color:#ac9bb6;line-height:1.5;margin-top:18px">Mensagem enviada à conta vencedora do sorteio.</p></td></tr></table></body></html>`;
 return {subject,text,html};
}
async function sendWinnerMail(to:string,title:string,prize:string,roundId:string,claimEnabled:boolean){
 if(typeof to!=="string"||!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(to))throw Error("Invalid recipient");
 const user=Deno.env.get("SMTP_USERNAME")||"", pass=(Deno.env.get("SMTP_PASSWORD")||"").replace(/\s/g,"");
 if(user!=="suportetarocomtai@gmail.com"||pass.length!==16)throw new Error("SMTP configuration");
 const enc=new TextEncoder(),dec=new TextDecoder(); let conn:Deno.TlsConn|undefined;
 const timer=setTimeout(()=>{try{conn?.close()}catch{}},12000);
 const b64=(v:string)=>btoa(String.fromCharCode(...enc.encode(v)));
 try{
  conn=await Deno.connectTls({hostname:"smtp.gmail.com",port:465});
  const c=conn; let buf="";
  async function write(v:string){const bytes=enc.encode(v);let n=0;while(n<bytes.length){n+=await c.write(bytes.subarray(n));}}
  async function expect(code:number){let size=0;for(;;){const i=buf.indexOf("\n");if(i<0){const a=new Uint8Array(4096);const n=await c.read(a);if(n===null)throw new Error("SMTP closed");size+=n;if(size>65536)throw new Error("SMTP response");buf+=dec.decode(a.subarray(0,n));continue}const line=buf.slice(0,i).trimEnd();buf=buf.slice(i+1);if(/^\d{3} /.test(line)){if(Number(line.slice(0,3))!==code)throw new Error("SMTP response "+line.slice(0,3));return}if(!/^\d{3}-/.test(line))throw new Error("SMTP response");}}
  async function cmd(v:string,code:number){await write(v+"\r\n");await expect(code);}
  await expect(220);await cmd("EHLO tarocomtai.local",250);await cmd("AUTH LOGIN",334);await cmd(b64(user),334);await cmd(b64(pass),235);await cmd("MAIL FROM:<"+user+">",250);await cmd("RCPT TO:<"+to+">",250);await cmd("DATA",354);
  const message=winnerMessage(title,prize,roundId,claimEnabled);
  const boundary="tai_"+crypto.randomUUID().replace(/-/g,"");
  const content=(v:string)=>b64(v).match(/.{1,76}/g)?.join("\r\n")||"";
  const part=(type:string,body:string)=>"--"+boundary+"\r\nContent-Type: "+type+"; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"+content(body)+"\r\n";
  await cmd("From: =?UTF-8?B?"+b64("Tarô com Tai")+"?= <"+user+">\r\nTo: <"+to+">\r\nSubject: =?UTF-8?B?"+b64(message.subject)+"?=\r\nMIME-Version: 1.0\r\nContent-Type: multipart/alternative; boundary=\""+boundary+"\"\r\n\r\n"+part("text/plain",message.text)+part("text/html",message.html)+"--"+boundary+"--\r\n.",250);
 }finally{clearTimeout(timer);try{conn?.close()}catch{}}
}

async function rpc(action,payload,token){
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const r=await fetch(url+"/rest/v1/rpc/tai_raffle_api",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({p_action:action,p_payload:payload,p_token:token}),signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error("Raffle RPC failed");return await r.json();
}
Deno.serve(async req=>{
 const origin=req.headers.get("origin"),cors=corsFor(origin);
 const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}});
 if(origin!==null&&!allowedOrigins.has(origin))return reply({error:"Origem inválida."},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply({error:"Método inválido."},405);
 try{
 const raw=await req.text();if(raw.length>20000)return reply({error:"Solicitação muito grande."},413);
 const b=JSON.parse(raw);if(!["read","admin_read","save","draw","new","schedule","accounts","account","my_notices","seen","claim_info","claim_submit","worker"].includes(b.action)||typeof b.token!=="string"||!b.payload||typeof b.payload!=="object"||Array.isArray(b.payload))return reply({error:"Solicitação inválida."},400);
 if(b.action==="worker"){
  const d=await rpc("worker_claim",{},b.token);
  if(d.error)return reply({error:"Acesso restrito."},403);
  if(!d.job)return reply({ok:true});
  let ok=false;try{await sendWinnerMail(d.job.email,d.job.title,d.job.prize||"1 pergunta",d.job.id,d.job.claim_enabled===true);ok=true}catch(e){console.warn("raffle mail delivery failed",e instanceof Error?e.message:"unknown")}
  await rpc("worker_done",{id:d.job.id,lease:d.job.lease,ok},b.token);
  return reply({ok});
 }
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key)return reply({error:"Serviço indisponível."},503);
 const r=await fetch(url+"/rest/v1/rpc/tai_raffle_api",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({p_action:b.action,p_payload:b.payload,p_token:b.token}),signal:AbortSignal.timeout(10000)});
 if(!r.ok){console.error("raffle rpc failed",r.status);return reply({error:"Não foi possível carregar o sorteio."},502)}
 const data=await r.json();return reply(data,data.error?400:200);
 }catch{return reply({error:"Não foi possível concluir. Tente novamente."},400)}
});
