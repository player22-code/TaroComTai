
import {config} from './config.js';
import {subscribeRaffle} from './raffle-live.js?v=33';
const $=id=>document.getElementById(id), admin=!!$('raffleAdmin'), root=admin?$('raffleAdmin'):$('raffleDialog');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const q=s=>root.querySelector(s), canvas=q('canvas'), ctx=canvas.getContext('2d'), status=q('.raffle-status'), result=q('.raffle-result');
let state=null, offset=0, timer=0, frame=0, pending=false, dirty=false, newMode=false, renderedRevision='', generation=0, lastError='';
const prizeLabel=r=>r?.prize||'1 pergunta';
let scheduledTimer=0,noticeEndTimer=0,backgroundBusy=false,backgroundRound=null,stopRealtime=null,startNoticeTimer=0;
const startSeen=new Set();
const current=()=>state?.round, active=()=>admin?!$('dashboard').hidden:root.open;
let selectedAccounts=[],searchGeneration=0,searchTimer=0,searchOffset=0,searchResults=[],replay=null,noticeRows=[],noticeBusy=false,noticeShown=null;
let loaded=false,readSerial=0,activeRead=0,mutationVersion=0,pendingAction='',uncertainMutation=null;
const displayDate=v=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(v));
const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el};
const getLocal=k=>{try{return localStorage.getItem(k)}catch{return null}};
const setLocal=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const replayed=new Set();
const now=()=>Date.now()+offset;
const writeActions=new Set(['save','new','draw','schedule']);
function connectionError(message){const e=new Error(message);e.transient=true;return e}
async function request(action,payload={}){
 const token=admin?sessionStorage.getItem('taiOwnerToken')||'':['my_notices','seen'].includes(action)?getLocal('taiCustomerToken')||'':'';
 const start=Date.now(),controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),writeActions.has(action)?28000:22000);
 try{
  const r=await fetch(config.url+'/functions/v1/tai-raffle',{method:'POST',headers:{'Content-Type':'application/json',apikey:config.key},body:JSON.stringify({action,payload,token}),signal:controller.signal});
  let d;try{d=await r.json()}catch{throw connectionError('O serviço de sorteios não respondeu corretamente. Tente atualizar.')}
  if(!r.ok||d.error){if(r.status===429||r.status>=500)throw connectionError('O serviço de sorteios está temporariamente indisponível. Tente atualizar.');throw Error(d.error||'Não foi possível atualizar o sorteio.')}
  const server=Date.parse(d.server_time);if(Number.isFinite(server))offset=server-(start+Date.now())/2;return d;
 }catch(e){
  if(controller.signal.aborted||e?.name==='TimeoutError'||e?.name==='AbortError'||/timed out/i.test(e?.message||''))throw connectionError('A conexão demorou mais que o esperado. Verifique a internet e tente atualizar.');
  if(e instanceof TypeError)throw connectionError('Sem conexão com o serviço de sorteios. Verifique a internet e tente atualizar.');
  throw e;
 }finally{clearTimeout(timeout)}
}
function angleFor(r,t){
 if(!r||r.winner_index==null)return 0;
 const s=Date.parse(r.starts_at),e=Date.parse(r.ends_at);
 const progress=Math.min(1,Math.max(0,(t-s)/(e-s)));
 const end=360*6-(r.winner_index+.5)*360/r.names.length;
 return end*(1-Math.pow(1-progress,4));
}
let wheelLabelAngle=0;
function drawWheel(r,rotation=0){
 wheelLabelAngle=rotation;
 const names=r?.names||[],n=names.length||8,R=285,C=300;
 ctx.clearRect(0,0,600,600);ctx.save();ctx.translate(C,C);
 const colors=['#382649','#69498a','#4b335f','#977649','#30203e','#79599a','#574064','#b39463'];
 const step=2*Math.PI/n;
 for(let i=0;i<n;i++){
  const a=-Math.PI/2+i*step;
  ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,R,a,a+step);ctx.closePath();ctx.fillStyle=colors[i%colors.length];ctx.fill();ctx.strokeStyle='#e6ca8b66';ctx.lineWidth=1.5;ctx.stroke();
  if(names.length){
   // Flip lettering on the left half, taking the resting wheel rotation into account.
   const mid=a+step/2, upsideDown=Math.cos(mid+rotation*Math.PI/180)<-1e-10;
   ctx.save();ctx.rotate(mid);ctx.translate(R-20,0);
   if(upsideDown)ctx.rotate(Math.PI);
   ctx.textAlign=upsideDown?'left':'right';ctx.textBaseline='middle';ctx.fillStyle='#fff6e5';
   const fs=Math.max(9,Math.min(24,Math.floor(380/n)));ctx.font='600 '+fs+'px system-ui';
   let label=names[i];while(label.length>2&&ctx.measureText(label).width>R-75)label=label.slice(0,-2)+'…';
   ctx.fillText(label,0,0,R-70);ctx.restore();
  }
 }
 ctx.beginPath();ctx.arc(0,0,R,0,2*Math.PI);ctx.lineWidth=6;ctx.strokeStyle='#d3b477';ctx.stroke();ctx.restore();
}
function listText(el,items){el.replaceChildren(...items.map(v=>{const li=document.createElement('li');li.textContent=v;return li}))}
function updateLists(){
 const r=current(),key=r?r.id+':'+r.revision:'empty';if(key===renderedRevision)return;
 renderedRevision=key;drawWheel(r);q('.raffle-count').textContent=r?'('+r.names.length+')':'(0)';
 listText(q('.raffle-names ol'),r?.names||[]);
 listText(q('.raffle-history ul'),(state?.history||[]).map(x=>x.title+' — '+x.winner+' · '+prizeLabel(x)));
 q('.raffle-history').hidden=!state?.history?.length;
 if(admin&&!dirty&&!newMode){$('raffleName').value=r?.title||'';$('rafflePrize').value=r?(r.prize_code||'basic'):'';selectedAccounts=r?.accounts||[];renderSelected();}
}
function phase(r){return !r?'empty':r.winner_index==null?r.scheduled_at?'scheduled':'waiting':now()<Date.parse(r.ends_at)?'spinning':'done'}
function beginReplay(r){if(admin||!r||r.winner_index==null||replay?.id===r.id||replayed.has(r.id)||getLocal('taiRafflePlayed:'+r.id))return;replayed.add(r.id);setLocal('taiRafflePlayed:'+r.id,'1');if(!reduce.matches&&now()>=Date.parse(r.ends_at))replay={id:r.id,start:performance.now()};}
function paint(){
 const r=current(),real=phase(r);if(replay&&replay.id!==r?.id)replay=null;if(replay&&performance.now()-replay.start>=8000)replay=null;const p=replay?'spinning':real;const animationTime=replay?Date.parse(r.starts_at)+performance.now()-replay.start:reduce.matches&&p==='spinning'?Date.parse(r.starts_at):now();const angle=angleFor(r,animationTime);
 // Keep the natural rotation while spinning; reorient labels once the wheel rests.
 if((p!=='spinning'||reduce.matches)&&Math.abs(wheelLabelAngle-angle)>0.0001)drawWheel(r,angle);
 canvas.style.transform='rotate('+angle+'deg)';
 const msg=admin&&newMode?'Novo sorteio · escolha o prêmio e os participantes.':p==='empty'?(admin?'Crie seu primeiro sorteio abaixo.':'Nenhum sorteio disponível no momento.'):p==='waiting'?'Aguardando a administradora iniciar.':p==='scheduled'?'Agendado para '+displayDate(r.scheduled_at)+' (Brasília).':p==='spinning'?'Sorteio em andamento…':'Sorteio concluído.';
 if(!lastError&&status.textContent!==msg)status.textContent=msg;
 const winner=p==='done'?'Vencedor: '+r.names[r.winner_index]+' · '+prizeLabel(r):'';
 if(result.textContent!==winner)result.textContent=winner;
 result.classList.toggle('has-winner',!!winner);
 const prize=q('.raffle-prize');
 const prizeSelect=admin?$('rafflePrize'):null;
 const prizeText=admin&&(newMode||dirty)?prizeSelect.options[prizeSelect.selectedIndex]?.value?prizeSelect.options[prizeSelect.selectedIndex].text:'':r?prizeLabel(r):'';
 prize.hidden=!prizeText;const prizeName=prize.querySelector('strong');if(prizeName.textContent!==prizeText)prizeName.textContent=prizeText;
 if(!admin)$('raffleTitle').textContent=r?.title||'Sorteios';
 if(admin){
  const completed=loaded&&p==='done'&&!newMode;
  const editingNew=loaded&&newMode;
  const locked=!loaded||pending||p==='spinning'||p==='scheduled'||completed;
  $('raffleCompleted').hidden=!completed;
  $('raffleDraftHeader').hidden=!editingNew;
  $('raffleReuseAccounts').hidden=!editingNew||!(r?.accounts?.length);
  $('raffleReuseAccounts').disabled=pending;
  $('raffleCancelDraft').disabled=pending;
  $('raffleForm').hidden=completed||p==='spinning'||p==='scheduled';
  $('raffleScheduleSection').hidden=completed||editingNew||p==='spinning'||p==='scheduled';
  $('raffleDraw').hidden=completed||editingNew||p==='spinning'||p==='scheduled';
  $('raffleName').disabled=locked;$('rafflePrize').disabled=locked;$('raffleSearch').disabled=locked;
  $('raffleDate').disabled=locked||dirty||newMode||p!=='waiting';$('raffleSchedule').disabled=locked||dirty||newMode||p!=='waiting';
  $('raffleSelected').querySelectorAll('button').forEach(b=>b.disabled=locked);
  syncAccountButtons();
  $('raffleForm').setAttribute('aria-busy',String(pending));
  $('raffleSchedule').textContent=pendingAction==='schedule'?'Agendando…':'Agendar sorteio';
  $('raffleDraw').textContent=pendingAction==='draw'?'Iniciando…':'Sortear agora';
  const hint=$('raffleScheduleHint');
  hint.textContent=!loaded?'Carregando sorteio…':dirty||newMode||p==='empty'?'Salve o título, a tiragem e os participantes primeiro.':p==='waiting'?'Sorteio salvo. Escolha a data e hora ou use Sortear agora.':p==='scheduled'?'Sorteio agendado. O prêmio e os participantes estão bloqueados.':p==='spinning'?'Sorteio em andamento.': 'Para criar outro sorteio, toque em Novo sorteio.';
  const w=$('raffleWinnerAccount');const winnerAccount=r?.winner_account;const emailLabels={sent:'Enviado',pending:'Aguardando envio',failed:'Falha no envio',no_email:'Conta sem e-mail'};const winnerKey=winnerAccount?winnerAccount.id+':'+r.email_status+':'+r.claim_status:'';if(w.dataset.key!==winnerKey){w.dataset.key=winnerKey;w.replaceChildren();if(winnerAccount){w.append(make('strong','Conta vencedora'),make('p',winnerAccount.name),make('p','E-mail: '+(winnerAccount.email||'Não informado')),make('p','Telefone: '+(winnerAccount.phone||'Não informado')),make('p','Aviso por e-mail: '+(emailLabels[r.email_status]||'Preparando')),make('p','Resgate: '+({claimed:'Tiragem enviada',available:'Aguardando o vencedor',legacy:'Combinar manualmente'}[r.claim_status]||'Preparando')));}}w.hidden=!winnerAccount;
  $('raffleSave').disabled=locked;
  $('raffleSave').textContent=['new','save'].includes(pendingAction)?'Salvando…':'Salvar sorteio';
  $('raffleDraw').disabled=locked||p!=='waiting'||dirty||newMode;
  $('raffleNew').disabled=!loaded||pending;
 }
 if(p==='spinning'&&active()&&!document.hidden){frame=requestAnimationFrame(paint)}else frame=0;
}
function mutationApplied(action,data,d){
 const round=d?.round;if(!round)return false;
 if(action==='save'||action==='new'){
  const expected=data.account_ids||[],actual=(round.accounts||[]).map(a=>a.id);
  const same=round.title===data.title&&(round.prize_code||'basic')===data.prize_code&&actual.length===expected.length&&expected.every((id,i)=>id===actual[i]);
  if(!same)return false;
  return action==='new'||!data.id?round.id!==data.id:round.id===data.id&&String(round.revision)!==String(data.revision)
 }
 if(round.id!==data.id||String(round.revision)===String(data.revision)||!round.scheduled_at)return false;
 if(action==='schedule')return Date.parse(round.scheduled_at)===Date.parse(data.scheduled_at);
 return action==='draw';
}
function mutationSuccess(action){
 dirty=false;newMode=false;renderedRevision='';uncertainMutation=null;
 $('raffleError').textContent='';
 $('raffleFeedback').textContent=action==='schedule'?'Sorteio agendado com sucesso!':action==='draw'?'Sorteio iniciado!':'Sorteio salvo! Agora você pode agendar ou sortear.';
}
function apply(d){
 if(admin&&uncertainMutation&&mutationApplied(uncertainMutation.action,uncertainMutation.data,d)){
  mutationSuccess(uncertainMutation.action);
 }
 state=d;loaded=true;lastError='';updateLists();if(!admin){backgroundRound=current();checkStart(current(),true)}scheduleRead(current());beginReplay(current());if(frame)cancelAnimationFrame(frame);frame=0;paint()
}
function report(e,action=false){
 const message=e?.message||'Não foi possível carregar o sorteio.';
 if(action&&admin)$('raffleError').textContent=message;
 else{lastError=message;status.textContent=message;}
}
async function refresh(){
 if(pending||activeRead||!active()||document.hidden)return;
 const read=++readSerial,g=generation,version=mutationVersion;activeRead=read;
 const valid=()=>g===generation&&version===mutationVersion&&!pending&&active();
 try{const d=await request(admin?'admin_read':'read');if(valid())apply(d)}
 catch(e){if(valid())report(e)}
 finally{if(activeRead===read)activeRead=0;if(valid()&&admin){if(frame)cancelAnimationFrame(frame);paint()}}
}
function scheduleRead(r){
 clearTimeout(scheduledTimer);clearTimeout(noticeEndTimer);
 if(!admin&&r?.ends_at&&Date.parse(r.ends_at)>now())noticeEndTimer=setTimeout(refreshNotices,Date.parse(r.ends_at)-now()+300);
 if(!r?.scheduled_at||r.winner_index!=null||document.hidden||admin&&!active())return;
 const delay=Math.max(350,Date.parse(r.scheduled_at)-now()+35);
 scheduledTimer=setTimeout(readLive,Math.min(delay,2147483647));
}
function checkStart(r,watching=false){
 if(admin||!r||r.winner_index==null||!r.starts_at)return;
 const age=now()-Date.parse(r.starts_at);
 if(age<0||age>60000||startSeen.has(r.id)||getLocal('taiRaffleStart:'+r.id))return;
 if(!watching&&(!$('gate').hidden||!$('order').hidden))return;
 startSeen.add(r.id);setLocal('taiRaffleStart:'+r.id,'1');
 if(watching||root.open)return;
 $('raffleStartText').textContent='Prêmio: '+prizeLabel(r);
 $('raffleStartNotice').hidden=false;
 clearTimeout(startNoticeTimer);startNoticeTimer=setTimeout(()=>{$('raffleStartNotice').hidden=true},22000);
}
async function pollBackground(){
 if(admin||root.open||backgroundBusy||document.hidden)return;
 backgroundBusy=true;
 try{const d=await request('read');if(!root.open){backgroundRound=d.round;scheduleRead(backgroundRound);checkStart(backgroundRound)}}catch{}finally{backgroundBusy=false}
}
function readLive(){if(active()){refresh();if(!admin)refreshNotices()}else if(!admin){pollBackground();refreshNotices()}}
function connectRealtime(){if(!stopRealtime)stopRealtime=subscribeRaffle(config,readLive)}
function disconnectRealtime(){if(stopRealtime)stopRealtime();stopRealtime=null;clearTimeout(scheduledTimer)}
function stop(){replay=null;generation++;activeRead=0;loaded=false;clearInterval(timer);timer=0;if(frame)cancelAnimationFrame(frame);frame=0}
function start(){stop();renderedRevision='';lastError='';if(admin)clearAdminFeedback();status.textContent='Carregando…';drawWheel(null);canvas.style.transform='none';if(admin)paint();refresh();timer=setInterval(refresh,admin?5000:2000)}
function payload(){const r=current();return {id:r?.id||null,revision:r?.revision||null}}
function clearAdminFeedback(){if(admin){$('raffleError').textContent='';$('raffleFeedback').textContent=''}}
async function mutate(action,data){
 if(pending||!loaded)return;
 pending=true;pendingAction=action;mutationVersion++;clearAdminFeedback();lastError='';uncertainMutation=null;paint();
 try{
  const d=await request(action,data);mutationSuccess(action);apply(d);
 }catch(e){
  if(e.transient){
   // A disconnected browser cannot tell if a write reached the server. Never retry a draw automatically.
   uncertainMutation={action,data};
   $('raffleError').textContent='A conexão falhou. Verificando se o sorteio foi salvo…';
   try{
    const d=await request('admin_read');const confirmed=mutationApplied(action,data,d);apply(d);
    if(!confirmed)$('raffleError').textContent='Não foi possível confirmar a alteração. Seu rascunho foi mantido. Confira o sorteio e tente novamente.';
   }catch{
    $('raffleError').textContent='A conexão falhou. Toque em Atualizar sorteio antes de tentar novamente.';
   }
  }else report(e,true);
 }finally{pending=false;pendingAction='';if(frame)cancelAnimationFrame(frame);paint()}
}

function renderSelected(){
 if(!admin)return;
 const list=$('raffleSelected');
 list.replaceChildren(...selectedAccounts.map(a=>{
  const li=make('li');li.append(make('span',a.name));
  const b=make('button','Remover');b.type='button';b.addEventListener('click',()=>{if(!editable())return;selectedAccounts=selectedAccounts.filter(x=>x.id!==a.id);dirty=true;clearAdminFeedback();renderSelected();paint()});li.append(b);return li
 }));
 $('raffleSelectedCount').textContent=selectedAccounts.length+' participante'+(selectedAccounts.length===1?'':'s')+' selecionado'+(selectedAccounts.length===1?'':'s')+(selectedAccounts.length<2?' · mínimo de 2':'');
}
function editable(){return loaded&&!pending&&(newMode||['empty','waiting'].includes(phase(current())))}
function syncAccountButtons(){
 if(!admin)return;
 root.querySelectorAll('[data-add-account]').forEach(b=>{
  const selected=selectedAccounts.some(a=>a.id===b.dataset.addAccount);
  b.textContent=selected?'Adicionado':b.dataset.detailButton==='true'?'Adicionar à roleta':'Adicionar';
  b.disabled=selected||!editable();
 });
}
function addAccount(a){
 if(!editable()||selectedAccounts.some(x=>x.id===a.id))return;
 if(selectedAccounts.length>=80){$('raffleError').textContent='Limite de 80 contas.';return;}
 selectedAccounts.push(a);dirty=true;clearAdminFeedback();renderSelected();paint()
}
async function searchAccounts(append=false){
 if(!admin||!active())return;const g=++searchGeneration,query=$('raffleSearch').value.trim();const offset=append?searchOffset:0;$('raffleSearchStatus').textContent='Buscando contas…';
 try{
  const d=await request('accounts',{q:query,offset});if(g!==searchGeneration||!active())return;searchResults=append?[...searchResults,...d.accounts]:d.accounts;searchOffset=offset+d.accounts.length;
  $('raffleAccounts').replaceChildren(...searchResults.map(a=>{
   const row=make('div',null,'raffle-account-row');
   const info=make('button',null,'raffle-account-info');info.type='button';info.setAttribute('aria-label','Ver informações da conta de '+a.name);info.append(make('strong',a.name),make('small',a.email||a.phone||'Sem contato'));info.addEventListener('click',()=>showAccount(a.id));
   const add=make('button','Adicionar','raffle-account-add');add.type='button';add.dataset.addAccount=a.id;add.addEventListener('click',()=>addAccount(a));
   row.append(info,add);return row
  }));
  $('raffleMore').hidden=d.accounts.length<100;$('raffleSearchStatus').textContent=searchResults.length?searchResults.length+' contas encontradas':'Nenhuma conta encontrada.';
  syncAccountButtons();
 }catch(e){if(g===searchGeneration)$('raffleSearchStatus').textContent=e.message}
}
let detailGeneration=0;
async function showAccount(id){
 const seq=++detailGeneration;const panel=$('raffleAccountDetail');panel.hidden=false;panel.replaceChildren(make('p','Carregando conta…'));
 try{
  const d=await request('account',{id});if(seq!==detailGeneration||!active())return;const a=d.account;if(!a)throw Error('Conta não encontrada.');
  panel.replaceChildren(make('strong',a.name),make('p','E-mail: '+(a.email||'Não informado')),make('p','Telefone: '+(a.phone||'Não informado')),make('p','Cadastro: '+displayDate(a.created_at)),make('p','Consultas: '+a.orders));
  const b=make('button','Adicionar à roleta','secondary');b.type='button';b.dataset.addAccount=a.id;b.dataset.detailButton='true';b.addEventListener('click',()=>addAccount(a));panel.append(b);syncAccountButtons()
 }catch(e){if(seq===detailGeneration)panel.replaceChildren(make('p',e.message))}
}
function openPrize(id){$('raffleWinNotice').hidden=true;if(root.open)root.close();window.dispatchEvent(new CustomEvent('tai:claim-prize',{detail:{id}}))}
function renderPrizeInbox(){
 const available=noticeRows.filter(x=>x.claim_enabled&&!x.order_id);
 for(const id of ['prizeInbox','prizeHistoryInbox']){
  const el=$(id);if(!el)continue;const key=JSON.stringify(available.map(x=>[x.id,x.prize,x.title]));el.hidden=!available.length;if(el.dataset.key===key)continue;el.dataset.key=key;
  el.replaceChildren(...available.map(x=>{
   const card=make('article',null,'prize-inbox-card'),info=make('div');info.append(make('span','✧ Prêmio do sorteio','raffle-kicker'),make('strong',prizeLabel(x)),make('small','Resgate sua leitura gratuita.'));
   const b=make('button','Resgatar tiragem','secondary');b.type='button';b.onclick=()=>openPrize(x.id);card.append(info,b);return card;
  }));
 }
}
function renderNotices(){
 if(admin)return;
 renderPrizeInbox();
 const unseen=noticeRows.filter(x=>!x.seen);
 $('raffleDot').hidden=!unseen.length&&!noticeRows.some(x=>x.claim_enabled&&!x.order_id);
 const panel=$('raffleMyNotices');panel.hidden=!noticeRows.length;
 panel.replaceChildren(...noticeRows.map(x=>{
  const div=make('div');div.append(make('strong','Você ganhou!'),make('p',prizeLabel(x)+' · '+x.title+' · '+displayDate(x.ended_at)));
  if(x.claim_enabled&&!x.order_id){const b=make('button','Resgatar tiragem gratuita','secondary');b.type='button';b.onclick=()=>openPrize(x.id);div.append(b)}
  else if(x.order_id)div.append(make('p','Tiragem enviada · Acompanhe em Minhas Leituras.'));
  else div.append(make('p','Sorteio anterior · Combine o prêmio com a Tai.'));
  if(!x.seen){const b=make('button','Marcar como lido','text-button');b.type='button';b.onclick=()=>markSeen(x.id);div.append(b)}return div
 }));
 const next=unseen.find(x=>x.id!==noticeShown);
 if(next&&$('gate').hidden&&$('order').hidden){noticeShown=next.id;$('raffleWinText').textContent='Você ganhou '+prizeLabel(next)+'!';$('raffleWinOpen').textContent=next.claim_enabled&&!next.order_id?'Resgatar':'Ver sorteio';$('raffleWinNotice').hidden=false;}
 if(!unseen.length||!$('gate').hidden||!$('order').hidden)$('raffleWinNotice').hidden=true;
}
async function markSeen(id){try{await request('seen',{id});noticeRows=noticeRows.map(x=>x.id===id?{...x,seen:true}:x);$('raffleWinNotice').hidden=true;renderNotices()}catch{}}
let noticeToken='';
async function refreshNotices(){if(admin||noticeBusy||document.hidden)return;const token=getLocal('taiCustomerToken');if(token!==noticeToken){noticeToken=token||'';noticeRows=[];noticeShown=null;$('raffleWinNotice').hidden=true;renderNotices()}if(!token||!$('gate').hidden)return;noticeBusy=true;try{const d=await request('my_notices');if(getLocal('taiCustomerToken')===token){noticeRows=d.notices||[];renderNotices()}}catch{}finally{noticeBusy=false}}
if(admin){
 const dashboard=$('dashboard');let wasVisible=false;
 const obs=new MutationObserver(()=>{const show=!dashboard.hidden;if(show===wasVisible)return;wasVisible=show;if(show){start();connectRealtime();searchAccounts()}else{disconnectRealtime();stop();state=null;dirty=false;newMode=false;uncertainMutation=null}});
 obs.observe(dashboard,{attributes:true,attributeFilter:['hidden']});if(!dashboard.hidden){wasVisible=true;start();connectRealtime();searchAccounts()}
 $('raffleName').addEventListener('input',()=>{dirty=true;clearAdminFeedback();if(frame)cancelAnimationFrame(frame);paint()});
 $('rafflePrize').addEventListener('change',()=>{dirty=true;clearAdminFeedback();paint()});
 $('raffleForm').addEventListener('submit',e=>{
  e.preventDefault();if(!editable())return;
  const title=$('raffleName').value.trim();
  if(!title){$('raffleError').textContent='Informe um título para o sorteio.';$('raffleName').focus();return}
  const prize_code=$('rafflePrize').value;if(!prize_code){$('raffleError').textContent='Escolha a tiragem que será sorteada.';$('rafflePrize').focus();return}
  if(selectedAccounts.length<2){$('raffleError').textContent='Adicione pelo menos duas contas antes de salvar.';return}
  mutate(newMode?'new':'save',{...payload(),title,prize_code,account_ids:selectedAccounts.map(a=>a.id)})
 });
 $('raffleDraw').addEventListener('click',()=>{if(!dirty&&phase(current())==='waiting'&&confirm('Iniciar o sorteio? O resultado será registrado e não poderá ser alterado.'))mutate('draw',payload())});
 $('raffleNew').addEventListener('click',()=>{if(!loaded||pending||phase(current())!=='done')return;newMode=true;dirty=true;uncertainMutation=null;clearAdminFeedback();$('raffleName').value='';$('rafflePrize').value='';$('raffleDate').value='';selectedAccounts=[];renderSelected();paint();$('raffleName').focus()});
 $('raffleReuseAccounts').addEventListener('click',()=>{if(!editable()||!newMode)return;selectedAccounts=(current()?.accounts||[]).slice();dirty=true;clearAdminFeedback();renderSelected();paint()});
 $('raffleCancelDraft').addEventListener('click',()=>{if(pending||!newMode)return;if(dirty&&!confirm('Descartar o novo sorteio ainda não salvo?'))return;newMode=false;dirty=false;uncertainMutation=null;clearAdminFeedback();renderedRevision='';updateLists();paint()});
 $('raffleSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(searchTimer);searchAccounts()}});
 $('raffleSearch').addEventListener('input',()=>{clearTimeout(searchTimer);searchGeneration++;searchTimer=setTimeout(()=>searchAccounts(),250)});$('raffleMore').addEventListener('click',()=>searchAccounts(true));
 $('raffleSchedule').addEventListener('click',()=>{const v=$('raffleDate').value;if(!v){$('raffleError').textContent='Escolha data e hora.';return}const d=new Date(v+'-03:00');if(!Number.isFinite(d.getTime())||d.getTime()<=now()){$('raffleError').textContent='Escolha um horário futuro.';return}if(confirm('Agendar para '+displayDate(d)+' (Brasília)? O prêmio e a lista serão bloqueados.'))mutate('schedule',{...payload(),scheduled_at:d.toISOString()})});
 $('raffleAdminRefresh').addEventListener('click',()=>{if(pending)return;if(uncertainMutation){refresh();return}if(dirty&&!confirm('Descartar alterações não salvas?'))return;dirty=false;newMode=false;clearAdminFeedback();renderedRevision='';refresh()});
}else{
 const open=()=>{$('raffleStartNotice').hidden=true;if(!root.open){root.showModal();start()}refreshNotices()};$('raffleStartOpen').addEventListener('click',open);$('raffleStartDismiss').addEventListener('click',()=>{$('raffleStartNotice').hidden=true});$('raffleFab').addEventListener('click',open);$('raffleWinOpen').addEventListener('click',()=>{$('raffleWinNotice').hidden=true;const x=noticeRows.find(n=>n.id===noticeShown);if(x?.claim_enabled&&!x.order_id)openPrize(x.id);else open()});$('raffleWinDismiss').addEventListener('click',()=>{if(noticeShown)markSeen(noticeShown)});setInterval(refreshNotices,10000);refreshNotices();window.addEventListener('tai:session-ready',refreshNotices);window.addEventListener('tai:prize-redeemed',e=>{const {roundId,orderId}=e.detail;noticeRows=noticeRows.map(x=>x.id===roundId?{...x,seen:true,order_id:orderId}:x);renderNotices();refreshNotices()});
 $('raffleClose').addEventListener('click',()=>root.close());root.addEventListener('close',()=>{stop();pollBackground()});
 root.addEventListener('click',e=>{if(e.target===root)root.close()});
 $('raffleRefresh').addEventListener('click',refresh);
 const syncFab=()=>{$('raffleFab').hidden=!$('gate').hidden||!$('order').hidden;if($('raffleFab').hidden){$('raffleWinNotice').hidden=true;$('raffleStartNotice').hidden=true}else{refreshNotices();checkStart(backgroundRound)}};
 const obs=new MutationObserver(syncFab);obs.observe($('gate'),{attributes:true,attributeFilter:['hidden']});obs.observe($('order'),{attributes:true,attributeFilter:['hidden']});syncFab();connectRealtime();pollBackground();setInterval(pollBackground,8000);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(frame)cancelAnimationFrame(frame);frame=0}else readLive()});
