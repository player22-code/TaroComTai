import { $,api,ready,money,date,node,busy } from './common.js';
import {config} from './config.js';
const prices={1:1000,2:1500,3:2000};let selected=1,activePage='home',historyFilter='all',pendingQuestions=[],token=localStorage.getItem('taiCustomerToken')||'',user=null,profile=null,rows=[],draftCount=0;
const authError=$('authError'),appError=$('appError');
function authView(view){$('gate').hidden=false;$('app').hidden=true;for(const id of ['phoneForm','profileForm','emailForm','forgotForm','resetForm','linkForm'])$(id).hidden=id!==view;authError.textContent=''}

function setupPlans(){const desc=['Objetiva e direta.','Aprofunde sua análise.','Visão mais completa.'];for(let i=1;i<=3;i++){const b=node('button',null,'plan');b.type='button';b.dataset.count=i;b.setAttribute('aria-pressed',String(i===selected));const c=node('span',null,'cards');c.setAttribute('aria-hidden','true');for(let k=0;k<i;k++){const card=node('i',null,'tarot-card');card.append(node('span',['☉','☾','✧'][i-1]));c.append(card)}const info=node('span',null,'plan-info');info.append(node('strong',i+(i===1?' Pergunta':' Perguntas')),node('small',desc[i-1]),node('em',money(prices[i])));b.append(c,info,node('span',null,'radio-mark'));b.addEventListener('click',()=>{selected=i;document.querySelectorAll('.plan').forEach(x=>x.setAttribute('aria-pressed',String(Number(x.dataset.count)===i)))});$('plans').append(b)}}
function menuOpen(open){$('siteMenu').hidden=!open;$('menuShade').hidden=!open;$('menuToggle').setAttribute('aria-expanded',String(open));}
function go(id){if(!profile)return;const allowed=['home','plansPage','order','history','profile'];if(!allowed.includes(id))return;activePage=id;allowed.forEach(x=>$(x).hidden=x!==id);menuOpen(false);$('menuToggle').hidden=id!=='home';$('pageBack').hidden=id==='home';document.querySelectorAll('.nav button[data-go]').forEach(b=>{if(b.dataset.go===id)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});if(id==='order'){enterPayment()}else{stopPaymentPoll()}if(id==='history'||id==='home')load().catch(e=>appError.textContent=e.message);window.scrollTo(0,0)}
function setOrderStep(confirming){$('orderQuestions').hidden=confirming;$('orderConfirm').hidden=!confirming;$('stepQuestions').classList.toggle('current',!confirming);$('stepConfirm').classList.toggle('current',confirming);$('orderError').textContent='';}
function prepare(){$('chosen').textContent=selected+(selected===1?' pergunta':' perguntas')+' · '+money(prices[selected]);if(draftCount===selected)return;$('questions').replaceChildren();for(let i=1;i<=selected;i++){const field=node('div',null,'question-field'),t=node('textarea');t.id='q'+i;t.name='q'+i;t.required=true;t.maxLength=2000;t.placeholder='Ex.: Essa relação tem futuro?';const l=node('label','Pergunta '+i);l.htmlFor=t.id;const count=node('small','0/2000','char-count');t.addEventListener('input',()=>count.textContent=t.value.length+'/2000');field.append(l,t,count);$('questions').append(field)}draftCount=selected}
function reading(r){let d=node('details',null,'reading'),s=node('summary'),info=node('div'),status=node('span',r.answers?'Respondida':'Em análise','status'+(r.answers?' done':''));info.append(node('strong',r.question_count+(r.question_count===1?' pergunta':' perguntas')),node('small',date(r.created_at)+' · '+money(r.price_cents)));s.append(node('span','☉','mini tarot-card'),info,status,node('span','›'));d.append(s);r.questions.forEach((q,i)=>{d.append(node('p','Pergunta '+(i+1)+'\n'+q,'question'));if(r.answers)d.append(node('h3','Resposta do tarô','answer-heading'),node('p',r.answers[i],'answer'))});if(!r.answers)d.append(node('p','Sua leitura ainda está aguardando resposta.','note'));return d}
function render(target,list){target.replaceChildren();if(!list.length)target.append(node('p','Nenhuma leitura por enquanto. Escolha seu primeiro pacote!','empty'));else list.forEach(r=>target.append(reading(r)))}
function renderHistory(){render($('all'),rows.filter(r=>historyFilter==='all'||(historyFilter==='done'?!!r.answers:!r.answers)))}
async function load(){if(!profile||!user)return;const uid=user.id;let data=await api('list',{},token);if(user?.id!==uid)return;rows=data.rows;render($('recent'),rows.slice(0,3));renderHistory()}
async function start(){if(!token){authView('phoneForm');return}try{profile=await api('me',{},token);user=profile}catch(e){if(e.message.includes('Sessão expirada')){localStorage.removeItem('taiCustomerToken');token='';user=null;profile=null;authView('phoneForm');return}throw e}$('profileInfo').textContent=profile.name+(profile.email?' · '+profile.email:'');$('linkRequest').hidden=!!profile.email;$('gate').hidden=true;$('app').hidden=false;go('home');await restorePayment()}
function saveSession(data){token=data.token;localStorage.setItem('taiCustomerToken',token)}

/* Expand the real CTA into the next screen, then reveal its live controls. */
let readingMorph=false;
async function openReadingFromButton(){
  if(readingMorph||!profile||activePage!=='home')return;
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
  const edge='polygon(0% 50%,5% 0%,95% 0%,100% 50%,95% 100%,5% 100%)';
  const full='polygon(0% 50%,0% 0%,100% 0%,100% 50%,100% 100%,0% 100%)';
  const shape=(x,y,w,h,clip)=>({left:x+'px',top:y+'px',width:w+'px',height:h+'px',clipPath:clip});
  const from=shape(rect.left,rect.top,rect.width,rect.height,edge);
  const to=shape(left,0,width,height,full);
  Object.assign(overlay.style,from);
  state.classList.add('reading-morph-active');
  button.classList.add('morph-source');
  // Keep the old screen in place until the expanding surface fully covers it.
  try{
    const labelAnim=caption.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-8px)'}],{duration:210,easing:'ease-out',fill:'forwards'});
    const panelAnim=overlay.animate([from,{...shape(left+(rect.left-left)*.18,Math.max(0,rect.top*.20),width-(width-rect.width)*.15,Math.max(rect.height,height*.72),edge),offset:.60},to],{duration:510,easing:'cubic-bezier(.22,.78,.19,1)',fill:'forwards'});
    await panelAnim.finished;
    if(!profile||activePage!=='home')return;
    destination.classList.add('morph-destination');
    go('plansPage');
    // The real destination is already rendered below the expanding surface.
    // Fade only the surface and reveal each plan in a short stagger.
    const children=[...destination.querySelectorAll('.page-title,.plan,.tip,#choosePlan,.landscape')];
    const reveals=children.map((el,i)=>el.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],{duration:330,delay:Math.min(i*24,120),easing:'cubic-bezier(.2,.65,.25,1)',fill:'both'}));
    await overlay.animate([{opacity:1},{opacity:0}],{duration:300,easing:'ease-out',fill:'forwards'}).finished;
    await Promise.allSettled(reveals.map(a=>a.finished));reveals.forEach(a=>a.cancel());
    destination.querySelector('h2')?.focus({preventScroll:true});
  }catch(e){
    if(profile&&activePage==='home')go('plansPage');
  }finally{
    overlay.remove();button.classList.remove('morph-source');destination.classList.remove('morph-destination');
    state.classList.remove('reading-morph-active');readingMorph=false;
  }
}


let payment=null,paymentBusy=false,paymentTimer=0;
const returned=new URLSearchParams(location.search);
let returnInfo=returned.get('checkout')==='return'&&returned.get('order_nsu')?{id:returned.get('order_nsu'),transaction:returned.get('transaction_nsu'),slug:returned.get('slug')}:null;
async function paymentApi(action,payload={}){
 const r=await fetch(config.url+'/functions/v1/tai-payment',{method:'POST',headers:{'Content-Type':'application/json',apikey:config.key},body:JSON.stringify({action,payload,token})});
 const data=await r.json();if(!r.ok||data.error)throw Error(data.error||'Não foi possível consultar o pagamento.');return data;
}
function paymentView(b){
 payment=b||null;
 const approved=!!(b?.paid&&!b?.used);
 $('paymentPanel').hidden=approved;$('orderQuestions').hidden=!approved;$('orderConfirm').hidden=true;
 $('paymentPlan').textContent=selected+(selected===1?' pergunta':' perguntas')+' · '+money(prices[selected]);
 $('paymentStatus').textContent=b?.used?'Este pagamento já foi utilizado.':b?.url?'Aguardando confirmação do pagamento.':'Confirme o pagamento para liberar suas perguntas.';
 $('payButton').textContent=b?.url&&!b?.paid?'Continuar para o pagamento →':'Pague e faça suas perguntas →';
 if(approved){clearInterval(paymentTimer);paymentTimer=0;prepare();}
}
function stopPaymentPoll(){clearInterval(paymentTimer);paymentTimer=0;}
function pollPayment(){
 stopPaymentPoll();if(activePage!=='order'||payment?.paid||!payment?.id)return;
 paymentTimer=setInterval(()=>{if(!document.hidden&&activePage==='order'&&!paymentBusy)refreshPayment().catch(()=>{});},5000);
}
async function refreshPayment(){
 if(paymentBusy||activePage!=='order')return;
 const count=selected;paymentBusy=true;
 try{
  let b=payment?.id?await paymentApi('status',{id:payment.id}):(await paymentApi('list')).rows.find(x=>x.count===count&&!x.used);
  if(returnInfo&&b?.id===returnInfo.id&&returnInfo.transaction&&returnInfo.slug&&!b.paid&&!b.used){
   b=await paymentApi('check',returnInfo);
  }
  if(activePage!=='order'||selected!==count)return;
  if(b?.paid&&!b.used){
   if(returnInfo?.id===b.id){returnInfo=null;history.replaceState(null,'',location.pathname);}
   if(!payment?.paid)paymentView(b);
  }else if(b?.used){paymentView(null);}
  else if(b){paymentView(b);}
  if(!paymentTimer)pollPayment();
 }finally{paymentBusy=false;}
}
async function enterPayment(){
 stopPaymentPoll();payment=null;paymentView(null);
 try{await refreshPayment();}catch(e){$('paymentStatus').textContent=e.message;}
}
async function restorePayment(){
 if(!returnInfo||!profile)return;
 try{
  const b=await paymentApi('status',{id:returnInfo.id});
  if(b.used){returnInfo=null;history.replaceState(null,'',location.pathname);go('history');return;}
  selected=b.count;
  document.querySelectorAll('.plan').forEach(x=>x.setAttribute('aria-pressed',String(Number(x.dataset.count)===selected)));
  go('order');
 }catch(e){appError.textContent='Não foi possível localizar o pagamento nesta conta. '+e.message;}
}

setupPlans();
document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.go)));$('hire').addEventListener('click',openReadingFromButton);$('choosePlan').addEventListener('click',()=>go('order'));$('refresh').addEventListener('click',()=>load().catch(e=>appError.textContent=e.message));$('menuToggle').addEventListener('click',()=>menuOpen($('siteMenu').hidden));$('menuShade').addEventListener('click',()=>menuOpen(false));$('closeMenu').addEventListener('click',()=>menuOpen(false));$('pageBack').addEventListener('click',()=>{if(activePage==='order'&&!$('orderConfirm').hidden)setOrderStep(false);else go(activePage==='order'?'plansPage':'home')});document.addEventListener('keydown',e=>{if(e.key==='Escape')menuOpen(false)});document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{historyFilter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderHistory()}));$('profilePassword').addEventListener('click',()=>{authView('forgotForm');$('forgotEmail').value=profile?.email||''});
$('showRegister').addEventListener('click',()=>authView('emailForm'));
$('showForgot').addEventListener('click',()=>authView('forgotForm'));
let emailToken='';const fragment=new URLSearchParams(location.hash.slice(1));const emailPurpose=['register','reset','link'].find(k=>/^[a-f0-9]{64}$/.test(fragment.get(k)||''));if(emailPurpose){emailToken=fragment.get(emailPurpose);history.replaceState(null,'',location.pathname+location.search);}
function backLogin(message=''){emailToken='';if(token&&profile){$('gate').hidden=true;$('app').hidden=false;go('profile')}else{authView('phoneForm');authError.textContent=message;}}
document.querySelectorAll('.backLogin').forEach(b=>b.addEventListener('click',()=>backLogin()));
$('emailForm').addEventListener('submit',e=>{e.preventDefault();authError.textContent='';busy(e.submitter,async()=>{await api('email_register_start',{email:$('regEmail').value.trim()});authError.textContent='Se o endereço puder ser cadastrado, você receberá um link. Confira também o spam.'},authError)});
$('forgotForm').addEventListener('submit',e=>{e.preventDefault();authError.textContent='';busy(e.submitter,async()=>{await api('email_reset_start',{email:$('forgotEmail').value.trim()});authError.textContent='Se houver uma conta com esse e-mail, enviaremos um link. Confira também o spam.'},authError)});
$('resetForm').addEventListener('submit',e=>{e.preventDefault();authError.textContent='';busy(e.submitter,async()=>{const password=$('resetPassword').value;if(password!==$('resetConfirm').value)throw new Error('As senhas não coincidem.');await api('email_reset_finish',{emailToken,password});localStorage.removeItem('taiCustomerToken');token='';profile=null;user=null;$('resetPassword').value=$('resetConfirm').value='';backLogin('Senha redefinida! Entre com seu e-mail e a nova senha.')},authError)});
$('linkForm').addEventListener('submit',e=>{e.preventDefault();authError.textContent='';busy(e.submitter,async()=>{await api('email_link_finish',{emailToken});emailToken='';if(token){await start();go('profile');$('linkStatus').textContent='E-mail confirmado!'}else backLogin('E-mail confirmado. Entre na sua conta.')},authError)});
$('linkRequest').addEventListener('submit',e=>{e.preventDefault();const status=$('linkStatus');status.textContent='';busy(e.submitter,async()=>{await api('email_link_start',{email:$('linkEmail').value.trim()},token);status.textContent='Confira o link de confirmação enviado ao e-mail.'},status)});
$('showLogin').addEventListener('click',()=>authView('phoneForm'));
$('phoneForm').addEventListener('submit',e=>{e.preventDefault();authError.textContent='';busy(e.submitter,async()=>{saveSession(await api('login',{email:$('loginEmail').value.trim(),password:$('loginPassword').value}));$('loginPassword').value='';await start()},authError)});
$('profileForm').addEventListener('submit',e=>{e.preventDefault();authError.textContent='';busy(e.submitter,async()=>{if(!emailToken)throw new Error('Confirme seu e-mail antes de criar a conta.');await api('email_register_finish',{emailToken,name:$('name').value.trim(),password:$('regPassword').value});$('regPassword').value='';backLogin('Conta criada! Entre com seu e-mail e sua senha.')},authError)});
$('orderForm').addEventListener('submit',e=>{e.preventDefault();if(!payment?.paid||payment.used){paymentView(payment);return;}$('orderError').textContent='';pendingQuestions=Array.from({length:selected},(_,i)=>$('q'+(i+1)).value.trim());if(pendingQuestions.some(q=>!q)){$('orderError').textContent='Preencha todas as perguntas.';return}const review=$('review');review.replaceChildren(node('h3',selected+(selected===1?' pergunta':' perguntas')+' · '+money(prices[selected])));pendingQuestions.forEach((q,i)=>{review.append(node('h3','Pergunta '+(i+1)),node('p',q,'question'))});setOrderStep(true);window.scrollTo(0,0)});
$('payButton').addEventListener('click',()=>busy($('payButton'),async()=>{
 if(paymentBusy)return;
 paymentBusy=true;const count=selected;
 try{const b=await paymentApi('create',{count});if(activePage!=='order'||count!==selected)return;paymentView(b);if(!b.paid&&!b.used&&b.url){location.assign(b.url);}else if(!b.paid)throw Error('Não foi possível abrir a cobrança.');}finally{paymentBusy=false;}
},$('paymentStatus')));
$('checkPayment').addEventListener('click',()=>busy($('checkPayment'),async()=>{await refreshPayment();if(!payment?.paid)$('paymentStatus').textContent='Ainda aguardando a confirmação. Se já pagou, aguarde e verifique novamente.';},$('paymentStatus')));
window.addEventListener('focus',()=>{if(activePage==='order')refreshPayment().catch(e=>$('paymentStatus').textContent=e.message);});
$('editQuestions').addEventListener('click',()=>{setOrderStep(false);window.scrollTo(0,0)});
$('sendOrder').addEventListener('click',()=>busy($('sendOrder'),async()=>{if(!payment?.paid||payment.used)throw Error('Confirme o pagamento primeiro.');await paymentApi('submit',{id:payment.id,questions:pendingQuestions});payment=null;pendingQuestions=[];draftCount=0;prepare();historyFilter='all';document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter==='all')));go('history')},$('orderError')));
async function signOut(button){await busy(button,async()=>{if(!confirm('Deseja sair da sua conta?'))return;try{await api('logout',{},token)}finally{localStorage.removeItem('taiCustomerToken');token='';user=null;profile=null;location.replace(location.pathname)}},appError)}
for(const id of ['logout','headerLogout']){const button=$(id);if(button)button.addEventListener('click',()=>signOut(button));}
if(!ready){$('setup').hidden=false;$('phoneForm').querySelector('button').disabled=true}else{if(emailPurpose)authView(({register:'profileForm',reset:'resetForm',link:'linkForm'})[emailPurpose]);else start().catch(e=>authError.textContent=e.message);window.addEventListener('focus',()=>{if(profile)load().catch(e=>appError.textContent=e.message)});setInterval(()=>{if(profile&&!document.hidden)load().catch(e=>appError.textContent=e.message)},30000)}
