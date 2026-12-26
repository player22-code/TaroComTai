import { $,api,ready,money,date,node,busy } from './common.js?v=17';
import {config} from './config.js';
import {METHODS,GENERAL,isMethod,normalType,readingPrice,readingName,spread} from './methods.js?v=31';
import {customerPhotoGallery} from './answer-photos.js?v=1';
import {initMotion,afterPage,navigate,revealReading} from './motion.js?v=19';
const MAX_READINGS=20,prices=Object.freeze(Object.fromEntries(Array.from({length:MAX_READINGS},(_,i)=>[i+1,1000+i*500])));let selected=1,readingType='classic',classicCount=1,catalogTab='classic',detailType=null,availability=null,availabilityError=false,methodTask=null,activePage='home',historyFilter='all',pendingQuestions=[],token=localStorage.getItem('taiCustomerToken')||'',user=null,profile=null,rows=[],draftCount=0;
const authError=$('authError'),appError=$('appError');
const store={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v);return true}catch{return false}},del(k){try{localStorage.removeItem(k)}catch{}}};
let authNext='home',historyReady=false,loadTask=null,toastTimer=0;
const intentKey='tai17Intent',resumeKey=()=>profile?'tai17Resume:'+profile.id:'',draftKey=()=>profile&&payment?.id?'tai17Draft:'+profile.id+':'+payment.id:'';
function readJSON(k){if(!k)return null;try{return JSON.parse(store.get(k)||'null')}catch{return null}}
function intent(next){authNext=next;store.set(intentKey,JSON.stringify({page:next,count:selected,reading_type:readingType,at:Date.now()}))}
function restoreIntent(){const x=readJSON(intentKey);store.del(intentKey);if(x&&Date.now()-x.at<86400000&&['order','profile','history'].includes(x.page)){if(Number.isInteger(x.count)&&prices[x.count])applySelection(x.reading_type,x.count);return x.page}return authNext}
const currentPrice=()=>readingPrice(readingType,selected);
const currentName=()=>readingName(readingType,selected);
const special=()=>readingType!=='classic';
const matchPayment=(b,count=selected,type=readingType)=>!!b&&b.count===count&&normalType(b.reading_type)===type&&b.amount===readingPrice(type,count);
function applySelection(type,count){
 readingType=normalType(type);
 selected=readingType==='classic'?Math.max(1,Math.min(MAX_READINGS,Number.isInteger(count)?count:1)):1;
 if(readingType==='classic')classicCount=selected;
 catalogTab=isMethod(readingType)?'methods':'classic';detailType=isMethod(readingType)?readingType:null;
}
function syncPlan(){
 document.querySelectorAll('.plan[data-kind]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.kind===readingType&&Number(x.dataset.count)===selected)));
 const detail=!!detailType,classic=catalogTab==='classic'&&!detail;
 $('catalogTitle').hidden=detail;$('catalogTabs').hidden=detail;
 $('classicTab').setAttribute('aria-selected',String(catalogTab==='classic'));
 $('methodTab').setAttribute('aria-selected',String(catalogTab==='methods'));
 $('plans').hidden=!classic;$('quantityPicker').hidden=!classic||readingType!=='classic';
 $('methodList').hidden=classic||detail;$('methodDetail').hidden=!detail;
 $('catalogAction').hidden=!classic&&!detail;
 $('readingCount').textContent=String(classicCount);
 $('readingCountUnit').textContent=classicCount===1?'pergunta':'perguntas';
 $('readingMinus').disabled=classicCount<=1;$('readingPlus').disabled=classicCount>=MAX_READINGS;
 $('quantityPicker').classList.toggle('custom-quantity',classicCount>3);
 $('quantityHint').textContent=classicCount===MAX_READINGS?'Limite de 20 perguntas por pedido.':classicCount>3?money((classicCount-3)*500)+' em perguntas adicionais':'A partir da 4ª pergunta, + '+money(500)+' cada.';
 $('planTotal').textContent=money(currentPrice());
 $('planTotalLabel').textContent='Total · '+(special()?'1 tiragem':currentName());
 const enabled=!detail||availability?.[detailType]===true;
 $('choosePlan').disabled=!enabled;
 $('choosePlan').textContent=detail?(enabled?'Escolher este método →':availabilityError?'Disponibilidade indisponível':availability?'Em breve':'Consultando disponibilidade…'):'Continuar · '+money(currentPrice())+' →';
 if(detail)renderMethodDetail();
}
function setReadingCount(value){if(!Number.isInteger(value))return;applySelection('classic',value);syncPlan()}
function showCatalog(tab){catalogTab=tab;detailType=null;if(tab==='classic')applySelection('classic',classicCount);else{readingType='classic';selected=classicCount}
 syncPlan();if(tab==='methods')refreshMethods();const panel=$(tab==='classic'?'plans':'methodList');panel.classList.remove('method-transition');void panel.offsetWidth;panel.classList.add('method-transition');}
function methodStatus(type){return availability?.[type]===true?'Disponível':availabilityError?'Disponibilidade não confirmada':availability?'Em breve':'Consultando disponibilidade…'}
function renderMethodList(){
 const target=$('methodList');target.replaceChildren();
 for(const [id,m] of Object.entries(METHODS)){const b=node('button',null,'method-choice');b.type='button';b.dataset.method=id;
  const info=node('span',null,'method-copy'),price=node('span',null,'method-price'),status=node('small',methodStatus(id),'method-availability');
  status.dataset.enabled=String(availability?.[id]===true);price.append(node('span',m.topics.length+' cartas ·','method-count'),node('b',money(4500)));
  info.append(node('strong',m.name),node('small',m.desc),price,status);b.append(spread(id,true),info,node('span','›','method-chevron'));
  b.addEventListener('click',()=>{applySelection(id,1);syncPlan();refreshMethods();window.scrollTo({top:0,behavior:'instant'});$('methodDetail').querySelector('h2')?.focus({preventScroll:true})});target.append(b);
 }
 if(availabilityError){const retry=node('button','Tentar carregar disponibilidade','text-button');retry.type='button';retry.addEventListener('click',refreshMethods);target.append(retry)}
}
function renderMethodDetail(){
 const id=detailType,m=METHODS[id],target=$('methodDetail');if(!m)return;
 if(target.dataset.type!==id){target.dataset.type=id;target.replaceChildren();const h=node('h2',m.name);h.tabIndex=-1;
  const meta=node('div',null,'method-meta');meta.append(node('span',m.topics.length+' cartas · Método especial'),node('strong',money(4500)));
  const topics=node('ol',null,'method-topics');m.topics.forEach(t=>topics.append(node('li',t)));
  const status=node('p',null,'method-availability');status.id='detailMethodStatus';status.setAttribute('role','status');
  target.append(h,node('p',m.intro,'method-intro'),meta,spread(id),node('h3','O que será analisado'),topics,status);
  target.classList.remove('method-transition');void target.offsetWidth;target.classList.add('method-transition');
 }
 const status=$('detailMethodStatus');status.textContent=availability?.[id]===true?'Disponível para compra.':availabilityError?'Não foi possível confirmar a disponibilidade. Volte aos métodos e tente novamente.':availability?'Em breve · A Tai liberará este método quando estiver preparada.':'Consultando disponibilidade…';status.dataset.enabled=String(availability?.[id]===true);
}
async function refreshMethods(){
 if(methodTask)return methodTask;methodTask=(async()=>{try{const d=await api('methods_read');availability=d.methods||{};availabilityError=false}catch{availability=null;availabilityError=true}finally{renderMethodList();if(activePage==='plansPage')syncPlan();methodTask=null}})();return methodTask
}

function guestMode(){profile=null;user=null;rows=[];historyReady=false;$('gate').hidden=true;$('app').hidden=false;$('bottomNav').hidden=false;$('guestLogin').hidden=false;$('recent').replaceChildren(node('p','Entre para acompanhar suas consultas e respostas.','note'));go('home')}
function toast(msg){clearTimeout(toastTimer);$('toastText').textContent=msg;$('siteToast').hidden=false;toastTimer=setTimeout(()=>$('siteToast').hidden=true,9000)}
function skeleton(target){if(target.children.length&&target.querySelector('.reading'))return;target.setAttribute('aria-busy','true');target.replaceChildren(...[1,2].map(()=>{const a=node('div',null,'skeleton-row');a.setAttribute('aria-hidden','true');a.append(node('i'),node('div'));return a}))}
function draftValues(){const x=readJSON(draftKey());return x&&Date.now()-x.at<604800000&&Array.isArray(x.values)?x.values:[]}
function saveDraft(){const k=draftKey();if(!k)return;const values=Array.from($('questions').querySelectorAll('textarea'),t=>t.value);const ok=store.set(k,JSON.stringify({at:Date.now(),values}));$('draftStatus').textContent=ok?'Rascunho salvo neste dispositivo.':'Não foi possível salvar o rascunho neste dispositivo.'}
function saveResume(b){const k=resumeKey();if(k&&b?.id&&!b.used)store.set(k,JSON.stringify({id:b.id,count:b.count,reading_type:normalType(b.reading_type),at:Date.now()}))}
function clearPrivateDrafts(){if(!profile)return;try{const prefix='tai17Draft:'+profile.id+':';for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k?.startsWith(prefix))localStorage.removeItem(k)}}catch{}}

function authView(view){$('gate').hidden=false;$('app').hidden=true;$('bottomNav').hidden=true;stopPaymentPoll();window.scrollTo(0,0);for(const id of ['phoneForm','profileForm','emailForm','forgotForm','resetForm','linkForm'])$(id).hidden=id!==view;$('registerSuccess').hidden=true;authError.textContent=''}

function setupPlans(){
 const options=[['classic',1,'1 pergunta','Uma resposta objetiva, com conselho.'],['classic',2,'2 perguntas','Duas questões à sua escolha.'],['general',1,GENERAL.name,GENERAL.desc]];
 for(const [kind,count,title,desc] of options){const b=node('button',null,'plan');b.type='button';b.dataset.kind=kind;b.dataset.count=count;const c=node('span',null,'cards');c.setAttribute('aria-hidden','true');const n=kind==='general'?3:count;
  for(let k=0;k<n;k++){const card=node('i',null,'tarot-card');card.append(node('span',['☉','☾','✧'][k]));c.append(card)}
  const info=node('span',null,'plan-info');info.append(node('strong',title),node('small',desc),node('em',money(readingPrice(kind,count))));b.append(c,info,node('span',null,'radio-mark'));
  b.addEventListener('click',()=>{applySelection(kind,count);syncPlan();if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&b.animate)b.querySelectorAll('.tarot-card').forEach((card,k)=>{const angle=[-10,5,13][k];card.animate([{transform:'translateY(3px) rotate(0deg) scale(.96)'},{transform:'translateY(-4px) rotate('+angle+'deg) scale(1.05)'},{transform:'translateY(0) rotate('+angle+'deg) scale(1)'}],{duration:320,delay:k*30,easing:'cubic-bezier(.22,.75,.2,1)'})})});$('plans').append(b)
 }
 renderMethodList();
 $('classicTab').addEventListener('click',()=>showCatalog('classic'));$('methodTab').addEventListener('click',()=>showCatalog('methods'));
}

function menuOpen(open){$('siteMenu').hidden=!open;$('menuShade').hidden=!open;$('menuToggle').setAttribute('aria-expanded',String(open));}
function go(id){if(!profile&&!['home','plansPage'].includes(id)){intent(id);authView('phoneForm');return;}const allowed=['home','plansPage','order','history','profile'];if(!allowed.includes(id))return;$('gate').hidden=true;$('app').hidden=false;$('bottomNav').hidden=false;activePage=id;allowed.forEach(x=>$(x).hidden=x!==id);menuOpen(false);$('menuToggle').hidden=true;$('pageBack').hidden=id==='home';document.querySelectorAll('.nav button[data-go],.bottom-nav button[data-go]').forEach(b=>{if(b.dataset.go===(id==='order'?'plansPage':id))b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});if(id==='plansPage'){syncPlan();if(catalogTab==='methods')refreshMethods();}if(id==='order'){enterPayment()}else{stopPaymentPoll()}if(id==='history')$('readingDot').hidden=true;if(profile&&(id==='history'||id==='home'))load().catch(e=>appError.textContent=e.message);window.scrollTo({top:0,left:0,behavior:'instant'});afterPage(id)}
function route(id,shared=false){if(!profile&&!['home','plansPage'].includes(id)){go(id);return;}navigate(id,activePage,()=>go(id),{shared})}
function setOrderStep(confirming){$('orderQuestions').hidden=confirming;$('orderConfirm').hidden=!confirming;$('stepQuestions').classList.toggle('current',!payment?.paid);$('stepConfirm').classList.toggle('current',!!payment?.paid);$('orderError').textContent='';const panel=$(confirming?'orderConfirm':'orderQuestions');if(panel.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)panel.animate([{opacity:.55,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:180,easing:'ease-out'});}
function prepare(){
 $('chosen').textContent=currentName()+' · '+money(currentPrice());
 $('intakeTitle').textContent=special()?'Contexto para a leitura':'Faça suas perguntas';
 $('intakeDescription').textContent=special()?'Se desejar, conte brevemente sobre sua situação para orientar a Tai. O método já inclui os temas da leitura.':'Digite abaixo sua(s) pergunta(s) de forma clara e objetiva.';
 $('classicTip').hidden=special();$('reviewQuestions').textContent=special()?'Revisar leitura →':'Revisar perguntas →';$('sendOrder').textContent=special()?'Enviar minha leitura →':'Enviar minhas perguntas →';
 const dk=draftKey();if(draftCount===selected&&$('questions').dataset.draft===dk)return;
 const saved=draftValues();$('questions').dataset.draft=dk;$('questions').replaceChildren();
 if(special()){const data=readingType==='general'?GENERAL:METHODS[readingType];$('questions').append(node('p','Temas: '+data.topics.join(' · '),'method-intake'))}
 for(let i=1;i<=selected;i++){const field=node('div',null,'question-field'),t=node('textarea');t.id='q'+i;t.name='q'+i;t.required=!special();t.maxLength=2000;t.placeholder=special()?'Conte o que deseja compreender (opcional).':'Ex.: Essa relação tem futuro?';const l=node('label',special()?'Contexto (opcional)':'Pergunta '+i);l.htmlFor=t.id;t.value=typeof saved[i-1]==='string'?saved[i-1].slice(0,2000):'';const count=node('small',t.value.length+'/2000','char-count');t.addEventListener('input',()=>{count.textContent=t.value.length+'/2000';saveDraft()});field.append(l,t,count);$('questions').append(field)}draftCount=selected
}

function reading(r){
 const d=node('details',null,'reading'),s=node('summary'),info=node('div'),status=node('span',r.answers?'Respondida':'Em análise','status'+(r.answers?' done':'')),targets=[];
 info.append(node('strong',readingName(normalType(r.reading_type),r.question_count)),node('small',date(r.created_at)+' · '+(r.raffle_round_id?'Prêmio do sorteio · Gratuita':money(r.price_cents))));s.append(node('span','☉','mini tarot-card'),info,status,node('span','›'));d.append(s);
 r.questions.forEach((q,i)=>{d.append(node('p',(normalType(r.reading_type)==='classic'?'Pergunta '+(i+1):'Contexto da leitura')+'\n'+q,'question'));if(r.answers){const gallery=node('div',null,'answer-photo-gallery');gallery.hidden=true;targets.push(gallery);d.append(node('h3','Resposta do tarô','answer-heading'),node('p',r.answers[i],'answer'),gallery)}});
 if(!r.answers)d.append(node('p','Sua leitura ainda está aguardando resposta.','note'));else customerPhotoGallery(r,d,targets,()=>token);
 d.addEventListener('toggle',()=>revealReading(d));return d;
}
function render(target,list){const opened=new Set([...target.querySelectorAll('details[open]')].map(d=>d.dataset.readingId));target.removeAttribute('aria-busy');target.replaceChildren();if(!list.length)target.append(node('p','Nenhuma leitura por enquanto. Escolha seu primeiro pacote!','empty'));else list.forEach(r=>{const d=reading(r);d.dataset.readingId=r.id;d.open=opened.has(r.id);target.append(d)})}
function renderHistory(){render($('all'),rows.filter(r=>historyFilter==='all'||(historyFilter==='done'?!!r.answers:!r.answers)))}
async function load(){if(!profile||!user)return;if(loadTask)return loadTask;const uid=user.id;const first=!historyReady;if(first){skeleton($('recent'));skeleton($('all'))}loadTask=(async()=>{try{const data=await api('list',{},token);if(user?.id!==uid)return;const next=data.rows||[];const changed=first||JSON.stringify(next)!==JSON.stringify(rows);const fresh=historyReady&&next.some(r=>r.answers&&rows.some(old=>old.id===r.id&&!old.answers));rows=next;historyReady=true;if(changed){render($('recent'),rows.slice(0,3));renderHistory()}if(fresh){$('readingDot').hidden=activePage==='history';toast('Sua leitura foi respondida!')}}catch(e){for(const id of ['recent','all']){const el=$(id);el.removeAttribute('aria-busy');if(el.querySelector('.skeleton-row'))el.replaceChildren(node('p','Não foi possível carregar. Tente atualizar.','note'))}throw e}finally{loadTask=null}})();return loadTask}
async function start(){if(!token){guestMode();window.dispatchEvent(new Event('tai:session-ready'));return}try{profile=await api('me',{},token);user=profile}catch(e){if(e.message.includes('Sessão expirada')){localStorage.removeItem('taiCustomerToken');token='';user=null;profile=null;guestMode();window.dispatchEvent(new Event('tai:session-ready'));return}throw e}$('profileInfo').textContent=profile.name+(profile.email?' · '+profile.email:'');$('linkRequest').hidden=!!profile.email;$('guestLogin').hidden=true;$('gate').hidden=true;$('app').hidden=false;$('bottomNav').hidden=false;const next=restoreIntent();go('home');if(returnInfo){await restorePayment()}else if(next!=='home'){go(next)}else{const saved=readJSON(resumeKey());if(saved&&prices[saved.count]){try{const b=await paymentApi('status',{id:saved.id});if(!b.used&&(!b.retired||b.paid)){applySelection(b.reading_type,b.count);syncPlan();go('order')}else store.del(resumeKey())}catch{}}}window.dispatchEvent(new Event('tai:session-ready'))}
function saveSession(data){token=data.token;localStorage.setItem('taiCustomerToken',token)}

/* Expand the real CTA into the next screen, then reveal its live controls. */
let readingMorph=false;
async function openReadingFromButton(){
  if(readingMorph||activePage!=='home')return;
  if(document.startViewTransition){route('plansPage',true);return;}
  const button=$('hire'), destination=$('plansPage'), app=$('app'), main=document.querySelector('main');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduced||!button.animate||!main){go('plansPage');return;}
  const rect=button.getBoundingClientRect(), shell=main.getBoundingClientRect();
  if(rect.width<1||rect.height<1){go('plansPage');return;}
  readingMorph=true;
  const state=document.documentElement;
  const overlay=document.createElement('div');
  overlay.className='reading-morph';overlay.setAttribute('aria-hidden','true');
  const caption=document.createElement('span');caption.className='reading-morph-label';caption.textContent=button.textContent.trim();
  overlay.append(caption);document.body.append(overlay);
  const left=Math.max(0,shell.left), right=Math.min(innerWidth,shell.right);
  const width=Math.max(1,right-left), height=window.visualViewport?.height||innerHeight;
  const edge='inset(0% round 12px)';
  const full='inset(0% round 0px)';
  const shape=(x,y,w,h,clip)=>({left:x+'px',top:y+'px',width:w+'px',height:h+'px',clipPath:clip});
  const from=shape(rect.left,rect.top,rect.width,rect.height,edge);
  const to=shape(left,0,width,height,full);
  Object.assign(overlay.style,from);
  state.classList.add('reading-morph-active');
  button.classList.add('morph-source');
  // Keep the old screen in place until the expanding surface fully covers it.
  try{
    const labelAnim=caption.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-8px)'}],{duration:210,easing:'ease-out',fill:'forwards'});
    const panelAnim=overlay.animate([from,{...shape(left+(rect.left-left)*.18,Math.max(0,rect.top*.20),width-(width-rect.width)*.15,Math.max(rect.height,height*.72),edge),offset:.60},to],{duration:270,easing:'cubic-bezier(.22,.78,.19,1)',fill:'forwards'});
    await panelAnim.finished;
    if(activePage!=='home')return;
    destination.classList.add('morph-destination');
    go('plansPage');
    // The real destination is already rendered below the expanding surface.
    // Fade only the surface and reveal each plan in a short stagger.
    const children=[...destination.querySelectorAll('.page-title,.plan,.tip,#choosePlan')];
    const reveals=children.map((el,i)=>el.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],{duration:240,delay:Math.min(i*24,120),easing:'cubic-bezier(.2,.65,.25,1)',fill:'both'}));
    await overlay.animate([{opacity:1},{opacity:0}],{duration:180,easing:'ease-out',fill:'forwards'}).finished;
    await Promise.allSettled(reveals.map(a=>a.finished));reveals.forEach(a=>a.cancel());
    destination.querySelector('h2')?.focus({preventScroll:true});
  }catch(e){
    if(activePage==='home')go('plansPage');
  }finally{
    overlay.remove();button.classList.remove('morph-source');destination.classList.remove('morph-destination');
    state.classList.remove('reading-morph-active');readingMorph=false;
  }
}


let payment=null,paymentBusy=false,paymentTimer=0,paymentRead=0,paymentReadSerial=0,paymentRevision=0;
const returned=new URLSearchParams(location.search);
let returnInfo=returned.get('checkout')==='return'&&returned.get('order_nsu')?{id:returned.get('order_nsu'),transaction:returned.get('transaction_nsu'),slug:returned.get('slug')}:null;
async function paymentApi(action,payload={}){
 const r=await fetch(config.url+'/functions/v1/tai-payment',{method:'POST',headers:{'Content-Type':'application/json',apikey:config.key},body:JSON.stringify({action,payload,token})});
 const data=await r.json();if(!r.ok||data.error)throw Error(data.error||'Não foi possível consultar o pagamento.');return data;
}
function paymentView(b){
 const wasPaid=!!(payment?.paid&&!payment?.used);payment=b||null;if(b&&(!b.retired||b.paid))saveResume(b);
 const approved=!!(b?.paid&&!b?.used);
 $('paymentPanel').hidden=approved;$('orderQuestions').hidden=!approved;$('orderConfirm').hidden=true;$('stepQuestions').classList.toggle('current',!approved);$('stepConfirm').classList.toggle('current',approved);
 $('paymentPlan').textContent=currentName()+' · '+money(currentPrice());$('paidBanner').querySelector('small').textContent=special()?'Agora você pode enviar o contexto da sua leitura.':'Agora você pode enviar suas perguntas.';
 $('paymentStatus').textContent=b?.used?'Este pagamento já foi utilizado.':b?.url?'Aguardando confirmação do pagamento.':(special()?'Confirme o pagamento para enviar o contexto da leitura.':'Confirme o pagamento para liberar suas perguntas.');
 $('checkPayment').hidden=!b?.id||approved;
 if(approved){clearInterval(paymentTimer);paymentTimer=0;prepare();if(!wasPaid){$('paidBanner').classList.remove('paid-pop');requestAnimationFrame(()=>$('paidBanner').classList.add('paid-pop'))}}
}
function stopPaymentPoll(){clearInterval(paymentTimer);paymentTimer=0;}
function pollPayment(){
 stopPaymentPoll();if(activePage!=='order'||payment?.paid||!payment?.id)return;
 paymentTimer=setInterval(()=>{if(!document.hidden&&activePage==='order'&&!paymentBusy)refreshPayment().catch(()=>{});},5000);
}
async function refreshPayment(){
 if(paymentBusy||paymentRead||activePage!=='order'||!profile||$('app').hidden)return;
 const count=selected,type=readingType,read=++paymentReadSerial,revision=paymentRevision;paymentRead=read;
 try{
  let b=returnInfo?.id?await paymentApi('status',{id:returnInfo.id}):payment?.paid&&!payment.used?await paymentApi('status',{id:payment.id}):(await paymentApi('list',{catalog:true})).rows.find(x=>matchPayment(x,count,type)&&!x.used&&(!x.retired||x.paid));
  if(returnInfo&&b?.id===returnInfo.id&&returnInfo.transaction&&returnInfo.slug&&!b.paid&&!b.used){
   b=await paymentApi('check',returnInfo);
  }
  if(revision!==paymentRevision||paymentBusy||activePage!=='order'||selected!==count||readingType!==type||$('app').hidden||(b&&!matchPayment(b,count,type)))return;
  if(b?.paid&&!b.used){
   if(returnInfo?.id===b.id){returnInfo=null;history.replaceState(null,'',location.pathname);}
   if(!payment?.paid)paymentView(b);
  }else if(b?.used){paymentView(null);}
  else if(b&&!b.retired){paymentView(b);}else if(!returnInfo){paymentView(null);}
  if(!paymentTimer)pollPayment();
 }finally{if(paymentRead===read)paymentRead=0;}
}
async function enterPayment(){
 stopPaymentPoll();paymentRevision++;paymentRead=0;payment=null;paymentView(null);
 try{await refreshPayment();}catch(e){$('paymentStatus').textContent=e.message;}
}
async function restorePayment(){
 if(!returnInfo||!profile)return;
 try{
  const b=await paymentApi('status',{id:returnInfo.id});
  if(b.used){returnInfo=null;history.replaceState(null,'',location.pathname);go('history');return;}
  applySelection(b.reading_type,b.count);
  syncPlan();
  go('order');
 }catch(e){appError.textContent='Não foi possível localizar o pagamento nesta conta. '+e.message;}
}

window.addEventListener('tai:prize-login',()=>{authNext='home';store.del(intentKey);authView('phoneForm')});
window.addEventListener('tai:prize-history',e=>{if(!profile)return;historyFilter='all';document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter==='all')));const previousLoad=loadTask;route('history');if(previousLoad)previousLoad.finally(()=>load().catch(()=>{})).catch(()=>{});else load().catch(()=>{});if(e.detail?.complete)toast('Tiragem gratuita enviada! A Tai recebeu seu pedido.')});
setupPlans();syncPlan();$('readingMinus').addEventListener('click',()=>setReadingCount(selected-1));$('readingPlus').addEventListener('click',()=>setReadingCount(selected+1));initMotion();$('authBack').addEventListener('click',()=>{window.dispatchEvent(new Event('tai:prize-cancel-login'));if(emailToken)emailToken='';authNext='home';store.del(intentKey);if(profile)go('home');else guestMode()});$('toastClose').addEventListener('click',()=>$('siteToast').hidden=true);$('toastOpen').addEventListener('click',()=>{$('siteToast').hidden=true;route('history')});
document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>route(b.dataset.go)));$('hire').addEventListener('click',openReadingFromButton);$('choosePlan').addEventListener('click',()=>{if(detailType&&availability?.[detailType]!==true)return;route('order')});$('refresh').addEventListener('click',()=>busy($('refresh'),load,appError));$('menuToggle').addEventListener('click',()=>menuOpen($('siteMenu').hidden));$('menuShade').addEventListener('click',()=>menuOpen(false));$('closeMenu').addEventListener('click',()=>menuOpen(false));$('pageBack').addEventListener('click',()=>{if(activePage==='order'&&!$('orderConfirm').hidden)setOrderStep(false);else if(activePage==='plansPage'&&detailType){showCatalog('methods');window.scrollTo(0,0)}else route(activePage==='order'?'plansPage':'home')});document.addEventListener('keydown',e=>{if(e.key==='Escape')menuOpen(false)});document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{historyFilter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderHistory()}));$('profilePassword').addEventListener('click',()=>{authView('forgotForm');$('forgotEmail').value=profile?.email||''});
$('showRegister').addEventListener('click',()=>authView('emailForm'));
$('showForgot').addEventListener('click',()=>authView('forgotForm'));
let emailToken='';const fragment=new URLSearchParams(location.hash.slice(1));const emailPurpose=['register','reset','link'].find(k=>/^[a-f0-9]{64}$/.test(fragment.get(k)||''));if(emailPurpose){emailToken=fragment.get(emailPurpose);history.replaceState(null,'',location.pathname+location.search);}
function backLogin(message=''){emailToken='';if(token&&profile){$('gate').hidden=true;$('app').hidden=false;go('profile')}else{authView('phoneForm');authError.textContent=message;}}
document.querySelectorAll('.backLogin').forEach(b=>b.addEventListener('click',()=>backLogin()));
$('emailForm').addEventListener('submit',e=>{e.preventDefault();authError.textContent='';$('registerSuccess').hidden=true;busy(e.submitter,async()=>{await api('email_register_start',{email:$('regEmail').value.trim()});$('registerSuccess').hidden=false},authError)});
$('forgotForm').addEventListener('submit',e=>{e.preventDefault();authError.textContent='';busy(e.submitter,async()=>{await api('email_reset_start',{email:$('forgotEmail').value.trim()});authError.textContent='Se houver uma conta com esse e-mail, enviaremos um link. Confira também o spam.'},authError)});
$('resetForm').addEventListener('submit',e=>{e.preventDefault();authError.textContent='';busy(e.submitter,async()=>{const password=$('resetPassword').value;if(password!==$('resetConfirm').value)throw new Error('As senhas não coincidem.');await api('email_reset_finish',{emailToken,password});localStorage.removeItem('taiCustomerToken');token='';profile=null;user=null;$('resetPassword').value=$('resetConfirm').value='';backLogin('Senha redefinida! Entre com seu e-mail e a nova senha.')},authError)});
$('linkForm').addEventListener('submit',e=>{e.preventDefault();authError.textContent='';busy(e.submitter,async()=>{await api('email_link_finish',{emailToken});emailToken='';if(token){await start();go('profile');$('linkStatus').textContent='E-mail confirmado!'}else backLogin('E-mail confirmado. Entre na sua conta.')},authError)});
$('linkRequest').addEventListener('submit',e=>{e.preventDefault();const status=$('linkStatus');status.textContent='';busy(e.submitter,async()=>{await api('email_link_start',{email:$('linkEmail').value.trim()},token);status.textContent='Confira o link de confirmação enviado ao e-mail.'},status)});
$('showLogin').addEventListener('click',()=>authView('phoneForm'));
$('phoneForm').addEventListener('submit',e=>{e.preventDefault();authError.textContent='';busy(e.submitter,async()=>{saveSession(await api('login',{email:$('loginEmail').value.trim(),password:$('loginPassword').value}));$('loginPassword').value='';await start()},authError)});
$('profileForm').addEventListener('submit',e=>{e.preventDefault();authError.textContent='';busy(e.submitter,async()=>{if(!emailToken)throw new Error('Confirme seu e-mail antes de criar a conta.');await api('email_register_finish',{emailToken,name:$('name').value.trim(),password:$('regPassword').value});$('regPassword').value='';backLogin('Conta criada! Entre com seu e-mail e sua senha.')},authError)});
$('orderForm').addEventListener('submit',e=>{e.preventDefault();if(!payment?.paid||payment.used){paymentView(payment);return;}$('orderError').textContent='';pendingQuestions=Array.from({length:selected},(_,i)=>$('q'+(i+1)).value.trim()||(special()?'Sem contexto adicional.':''));if(pendingQuestions.some(q=>!q)){$('orderError').textContent='Preencha todas as perguntas.';return}const review=$('review');review.replaceChildren(node('h3',currentName()+' · '+money(currentPrice())));pendingQuestions.forEach((q,i)=>{review.append(node('h3',special()?'Contexto da leitura':'Pergunta '+(i+1)),node('p',q,'question'))});setOrderStep(true);window.scrollTo(0,0)});
async function openPaymentMethod(method){
 if(paymentBusy||activePage!=='order'||!profile||$('app').hidden)return;
 const count=selected,type=readingType,revision=++paymentRevision,methodName=method==='pix'?'Pix':'cartão de crédito';
 paymentBusy=true;paymentRead=0;
 const buttons=[$('payPix'),$('payCredit'),$('checkPayment')];
 buttons.forEach(b=>b.disabled=true);$('paymentMethods').setAttribute('aria-busy','true');
 $('paymentStatus').textContent='Preparando pagamento…';
 try{
  const b=await paymentApi('create',{count,reading_type:type});
  if(revision!==paymentRevision||activePage!=='order'||count!==selected||type!==readingType||$('app').hidden)return;
  if(!matchPayment(b,count,type))throw Error('O valor ou a quantidade do pedido mudou. Volte aos planos e tente novamente.');
  paymentView(b);
  if(!b.paid&&!b.used&&b.url){
   $('paymentStatus').textContent='Na próxima tela, escolha '+methodName+'.';
   location.assign(b.url);
  }else if(!b.paid)throw Error('Não foi possível abrir a cobrança.');
 }catch(e){if(revision===paymentRevision&&activePage==='order')$('paymentStatus').textContent=e.message||'Não foi possível abrir o pagamento.'}
 finally{paymentBusy=false;buttons.forEach(b=>b.disabled=false);$('paymentMethods').removeAttribute('aria-busy');if(activePage==='order'&&!paymentTimer)pollPayment()}
}
$('payPix').addEventListener('click',()=>openPaymentMethod('pix'));
$('payCredit').addEventListener('click',()=>openPaymentMethod('credit'));
$('checkPayment').addEventListener('click',()=>busy($('checkPayment'),async()=>{await refreshPayment();if(!payment?.paid)$('paymentStatus').textContent='Ainda aguardando a confirmação. Se já pagou, aguarde e verifique novamente.';},$('paymentStatus')));
window.addEventListener('focus',()=>{if(activePage==='plansPage'&&catalogTab==='methods')refreshMethods();if(activePage==='order'&&!$('app').hidden)refreshPayment().catch(e=>$('paymentStatus').textContent=e.message);});
$('editQuestions').addEventListener('click',()=>{setOrderStep(false);window.scrollTo(0,0)});
$('sendOrder').addEventListener('click',()=>busy($('sendOrder'),async()=>{if(!payment?.paid||payment.used)throw Error('Confirme o pagamento primeiro.');const submittedId=payment.id,submittedDraft=draftKey(),submittedResume=resumeKey();await paymentApi('submit',{id:submittedId,questions:pendingQuestions});store.del(submittedDraft);const resume=readJSON(submittedResume);if(resume?.id===submittedId)store.del(submittedResume);if(payment?.id!==submittedId||activePage!=='order'){load().catch(()=>{});return;}payment=null;pendingQuestions=[];draftCount=0;$('questions').replaceChildren();historyFilter='all';document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter==='all')));route('history');toast('Leitura enviada! Acompanhe sua resposta.')},$('orderError')));
async function signOut(button){await busy(button,async()=>{if(!confirm('Deseja sair da sua conta?'))return;try{await api('logout',{},token)}finally{clearPrivateDrafts();store.del(intentKey);localStorage.removeItem('taiCustomerToken');token='';user=null;profile=null;location.replace(location.pathname)}},appError)}
for(const id of ['logout','headerLogout']){const button=$(id);if(button)button.addEventListener('click',()=>signOut(button));}
if(!ready){guestMode();$('setup').hidden=false;$('phoneForm').querySelector('button').disabled=true}else{if(emailPurpose)authView(({register:'profileForm',reset:'resetForm',link:'linkForm'})[emailPurpose]);else start().catch(e=>{guestMode();appError.textContent=e.message;});window.addEventListener('focus',()=>{if(profile)load().catch(e=>appError.textContent=e.message)});setInterval(()=>{if(profile&&!document.hidden)load().catch(e=>appError.textContent=e.message)},30000)}
