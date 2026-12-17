
import {config} from './config.js';
const $=id=>document.getElementById(id), admin=!!$('raffleAdmin'), root=admin?$('raffleAdmin'):$('raffleDialog');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const q=s=>root.querySelector(s), canvas=q('canvas'), ctx=canvas.getContext('2d'), status=q('.raffle-status'), result=q('.raffle-result');
let state=null, offset=0, timer=0, frame=0, pending=false, dirty=false, newMode=false, renderedRevision='', generation=0, lastError='';
const current=()=>state?.round, active=()=>admin?!$('dashboard').hidden:root.open;
const now=()=>Date.now()+offset;
async function request(action,payload={}){
 const token=admin?sessionStorage.getItem('taiOwnerToken')||'':'';
 const start=Date.now();
 const r=await fetch(config.url+'/functions/v1/tai-raffle',{method:'POST',headers:{'Content-Type':'application/json',apikey:config.key},body:JSON.stringify({action,payload,token}),signal:AbortSignal.timeout(12000)});
 const d=await r.json();if(!r.ok||d.error)throw Error(d.error||'Não foi possível atualizar o sorteio.');
 const server=Date.parse(d.server_time);if(Number.isFinite(server))offset=server-(start+Date.now())/2;return d;
}
function angleFor(r,t){
 if(!r||r.winner_index==null)return 0;
 const s=Date.parse(r.starts_at),e=Date.parse(r.ends_at);
 const progress=Math.min(1,Math.max(0,(t-s)/(e-s)));
 const end=360*6-(r.winner_index+.5)*360/r.names.length;
 return end*(1-Math.pow(1-progress,4));
}
function drawWheel(r){
 const names=r?.names||[],n=names.length||8,R=285,C=300;
 ctx.clearRect(0,0,600,600);ctx.save();ctx.translate(C,C);
 const colors=['#382649','#69498a','#4b335f','#977649','#30203e','#79599a','#574064','#b39463'];
 const step=2*Math.PI/n;
 for(let i=0;i<n;i++){
  const a=-Math.PI/2+i*step;
  ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,R,a,a+step);ctx.closePath();ctx.fillStyle=colors[i%colors.length];ctx.fill();ctx.strokeStyle='#e6ca8b66';ctx.lineWidth=1.5;ctx.stroke();
  if(names.length){
   ctx.save();ctx.rotate(a+step/2);ctx.textAlign='right';ctx.textBaseline='middle';ctx.fillStyle='#fff6e5';
   const fs=Math.max(9,Math.min(24,Math.floor(380/n)));ctx.font='600 '+fs+'px system-ui';
   let label=names[i];while(label.length>2&&ctx.measureText(label).width>R-75)label=label.slice(0,-2)+'…';
   ctx.fillText(label,R-20,0,R-70);ctx.restore();
  }
 }
 ctx.beginPath();ctx.arc(0,0,R,0,2*Math.PI);ctx.lineWidth=6;ctx.strokeStyle='#d3b477';ctx.stroke();ctx.restore();
}
function listText(el,items){el.replaceChildren(...items.map(v=>{const li=document.createElement('li');li.textContent=v;return li}))}
function updateLists(){
 const r=current(),key=r?r.id+':'+r.revision:'empty';if(key===renderedRevision)return;
 renderedRevision=key;drawWheel(r);q('.raffle-count').textContent=r?'('+r.names.length+')':'(0)';
 listText(q('.raffle-names ol'),r?.names||[]);
 listText(q('.raffle-history ul'),(state?.history||[]).map(x=>x.title+' — '+x.winner));
 q('.raffle-history').hidden=!state?.history?.length;
 if(admin&&!dirty&&!newMode){$('raffleName').value=r?.title||'';$('raffleEntries').value=(r?.names||[]).join('\n')}
}
function phase(r){return !r?'empty':r.winner_index==null?'waiting':now()<Date.parse(r.ends_at)?'spinning':'done'}
function paint(){
 const r=current(),p=phase(r);canvas.style.transform='rotate('+angleFor(r,reduce.matches&&p==='spinning'?Date.parse(r.starts_at):now())+'deg)';
 const msg=p==='empty'?'Nenhum sorteio disponível no momento.':p==='waiting'?'Aguardando a administradora iniciar.':p==='spinning'?'Sorteio em andamento…':'Sorteio concluído.';
 if(!lastError&&status.textContent!==msg)status.textContent=msg;
 const winner=p==='done'?'Vencedor: '+r.names[r.winner_index]:'';
 if(result.textContent!==winner)result.textContent=winner;
 result.classList.toggle('has-winner',!!winner);
 if(!admin)$('raffleTitle').textContent=r?.title||'Sorteios';
 if(admin){
  const locked=p==='spinning'||(p==='done'&&!newMode);
  $('raffleName').disabled=locked;$('raffleEntries').disabled=locked;
  $('raffleSave').disabled=pending||locked;
  $('raffleDraw').disabled=pending||p!=='waiting'||dirty||newMode;
  $('raffleNew').hidden=p!=='done'||newMode;
  $('raffleNew').disabled=pending;
 }
 if(p==='spinning'&&active()&&!document.hidden){frame=requestAnimationFrame(paint)}else frame=0;
}
function apply(d){state=d;lastError='';updateLists();if(frame)cancelAnimationFrame(frame);frame=0;paint()}
function report(e){lastError=e.message||'Não foi possível carregar.';status.textContent=lastError;if(admin)$('raffleError').textContent=lastError}
async function refresh(){
 if(pending||!active()||document.hidden)return;
 pending=true;const g=generation;
 try{const d=await request(admin?'admin_read':'read');if(g===generation&&active())apply(d)}
 catch(e){if(g===generation&&active())report(e)}
 finally{pending=false;if(g===generation&&active()&&admin){if(frame)cancelAnimationFrame(frame);paint()}}
}
function stop(){generation++;clearInterval(timer);timer=0;if(frame)cancelAnimationFrame(frame);frame=0}
function start(){stop();renderedRevision='';lastError='';status.textContent='Carregando…';drawWheel(null);canvas.style.transform='none';refresh();timer=setInterval(refresh,2000)}
function payload(){const r=current();return {id:r?.id||null,revision:r?.revision||null}}
async function mutate(action,data){
 if(pending)return;pending=true;$('raffleError').textContent='';lastError='';paint();
 try{const d=await request(action,data);dirty=false;newMode=false;renderedRevision='';apply(d)}
 catch(e){report(e)}
 finally{pending=false;if(frame)cancelAnimationFrame(frame);paint()}
}
if(admin){
 const dashboard=$('dashboard');let wasVisible=false;
 const obs=new MutationObserver(()=>{const show=!dashboard.hidden;if(show===wasVisible)return;wasVisible=show;if(show)start();else{stop();state=null;dirty=false;newMode=false}});
 obs.observe(dashboard,{attributes:true,attributeFilter:['hidden']});if(!dashboard.hidden){wasVisible=true;start()}
 $('raffleForm').addEventListener('input',()=>{dirty=true;if(frame)cancelAnimationFrame(frame);paint()});
 $('raffleForm').addEventListener('submit',e=>{e.preventDefault();const names=$('raffleEntries').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);mutate(newMode?'new':'save',{...payload(),title:$('raffleName').value.trim(),names})});
 $('raffleDraw').addEventListener('click',()=>{if(!dirty&&phase(current())==='waiting'&&confirm('Iniciar o sorteio? O resultado será registrado e não poderá ser alterado.'))mutate('draw',payload())});
 $('raffleNew').addEventListener('click',()=>{newMode=true;dirty=true;$('raffleName').value='';$('raffleEntries').value='';paint();$('raffleName').focus()});
 $('raffleAdminRefresh').addEventListener('click',()=>{if(dirty&&!confirm('Descartar alterações não salvas?'))return;dirty=false;newMode=false;renderedRevision='';refresh()});
}else{
 $('raffleFab').addEventListener('click',()=>{root.showModal();start()});
 $('raffleClose').addEventListener('click',()=>root.close());root.addEventListener('close',stop);
 root.addEventListener('click',e=>{if(e.target===root)root.close()});
 $('raffleRefresh').addEventListener('click',refresh);
 const syncFab=()=>{$('raffleFab').hidden=!$('gate').hidden||!$('order').hidden};
 const obs=new MutationObserver(syncFab);obs.observe($('gate'),{attributes:true,attributeFilter:['hidden']});obs.observe($('order'),{attributes:true,attributeFilter:['hidden']});syncFab();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(frame)cancelAnimationFrame(frame);frame=0}else if(active())refresh()});
