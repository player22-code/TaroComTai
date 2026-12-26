import {config} from './config.js';
import {METHODS,GENERAL} from './methods.js?v=31';
const $=id=>document.getElementById(id), dialog=$('prizeClaimDialog');
const validId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id);
const query=new URL(location.href).searchParams.get('prize');
const token=()=>localStorage.getItem('taiCustomerToken')||'';
let pendingId=validId(query)?query:null, current=null, loading=false, sending=false, serial=0, requestAccount='';
function putLink(id){
 const u=new URL(location.href);
 if(id)u.searchParams.set('prize',id);else u.searchParams.delete('prize');
 history.replaceState(null,'',u.pathname+u.search+u.hash);
}
const make=(tag,content,cls)=>{const el=document.createElement(tag);if(content!=null)el.textContent=content;if(cls)el.className=cls;return el};
async function api(action,payload,auth=token()){
 const r=await fetch(config.url+'/functions/v1/tai-raffle',{method:'POST',headers:{'Content-Type':'application/json',apikey:config.key},body:JSON.stringify({action,payload,token:auth}),signal:AbortSignal.timeout(25000)});
 let d;try{d=await r.json()}catch{throw Error('Não foi possível carregar o prêmio. Tente novamente.')}
 if(!r.ok||d.error)throw Error(d.error||'Não foi possível concluir. Tente novamente.');return d;
}
function reset(){
 current=null;$('prizeClaimTitle').textContent='Sua tiragem de presente';$('prizeClaimSubtitle').textContent='';$('prizeClaimForm').hidden=true;$('prizeClaimStatus').textContent='';$('prizeClaimQuestions').replaceChildren();$('prizeClaimRetry').hidden=true;$('prizeClaimHistory').hidden=true;
}
function configure(d){
 if(!['classic','general',...Object.keys(METHODS)].includes(d.reading_type)||![1,2].includes(d.count)||(d.reading_type!=='classic'&&d.count!==1))throw Error('Não foi possível identificar a tiragem. Tente novamente.');
 current=d;
 $('prizeClaimTitle').textContent=d.prize;
 $('prizeClaimSubtitle').textContent='Sorteio: '+d.title;
 if(d.order_id){$('prizeClaimStatus').textContent='Você já enviou esta tiragem. Acompanhe a resposta da Tai em Minhas Leituras.';$('prizeClaimHistory').hidden=false;return;}
 const classic=d.reading_type==='classic',data=d.reading_type==='general'?GENERAL:METHODS[d.reading_type],target=$('prizeClaimQuestions');
 if(!classic)target.append(make('p','Temas: '+data.topics.join(' · '),'note'));
 for(let i=0;i<d.count;i++){
  const label=make('label',classic?'Pergunta '+(i+1):'Contexto da leitura (opcional)'),field=make('textarea');field.id='prizeQuestion'+i;label.htmlFor=field.id;field.required=classic;field.maxLength=2000;field.rows=4;field.placeholder=classic?'Digite sua pergunta':'Conte brevemente o que deseja compreender';
  target.append(label,field);
 }
 $('prizeClaimStatus').textContent='';$('prizeClaimForm').hidden=false;
}
async function openClaim(id){
 if(!validId(id)||sending||loading&&pendingId===id)return;
 pendingId=id;putLink(id);
 if(!token()){window.dispatchEvent(new Event('tai:prize-login'));return;}
 const stamp=++serial,auth=token();requestAccount=auth;loading=true;reset();
 $('raffleDialog')?.open&&$('raffleDialog').close();
 if(!dialog.open)dialog.showModal();
 $('prizeClaimStatus').textContent='Conferindo seu prêmio…';
 try{const d=await api('claim_info',{id},auth);if(stamp!==serial||token()!==auth||!dialog.open)return;configure(d)}
 catch(e){if(stamp===serial&&dialog.open){$('prizeClaimStatus').textContent=e.name==='TimeoutError'?'A conexão demorou. Tente novamente.':e.message;$('prizeClaimRetry').hidden=false}}
 finally{if(stamp===serial)loading=false}
}
function closeClaim(){
 if(sending)return;
 pendingId=null;serial++;loading=false;current=null;requestAccount='';putLink(null);
 if(dialog.open)dialog.close();
}
function goHistory(complete=false){
 closeClaim();
 window.dispatchEvent(new CustomEvent('tai:prize-history',{detail:{complete}}));
}
$('prizeClaimClose').addEventListener('click',closeClaim);
dialog.addEventListener('cancel',e=>{e.preventDefault();closeClaim()});
$('prizeClaimRetry').addEventListener('click',()=>openClaim(pendingId));
$('prizeClaimHistory').addEventListener('click',()=>goHistory(false));
$('prizeClaimForm').addEventListener('submit',async e=>{
 e.preventDefault();if(sending||!current||current.order_id||token()!==requestAccount)return;
 const d=current,questions=[...$('prizeClaimQuestions').querySelectorAll('textarea')].map(x=>x.value.trim()||(d.reading_type==='classic'?'':'Sem contexto adicional.'));
 if(questions.length!==d.count||questions.some(x=>!x||x.length>2000)){$('prizeClaimStatus').textContent='Preencha todas as perguntas da tiragem.';return;}
 sending=true;$('prizeClaimSend').disabled=true;$('prizeClaimClose').disabled=true;$('prizeClaimSend').textContent='Enviando…';$('prizeClaimStatus').textContent='';
 try{
  const result=await api('claim_submit',{id:d.id,questions},requestAccount);
  if(token()!==requestAccount){sending=false;closeClaim();return;}
  sending=false;window.dispatchEvent(new CustomEvent('tai:prize-redeemed',{detail:{roundId:d.id,orderId:result.id}}));goHistory(true);
 }catch(e){$('prizeClaimStatus').textContent=e.name==='TimeoutError'?'A conexão demorou. Você pode tentar novamente sem duplicar o pedido.':e.message}
 finally{sending=false;$('prizeClaimSend').disabled=false;$('prizeClaimClose').disabled=false;$('prizeClaimSend').textContent='Enviar minha tiragem gratuita →'}
});
window.addEventListener('tai:claim-prize',e=>openClaim(e.detail?.id));
window.addEventListener('tai:session-ready',()=>{if(pendingId){if(token())openClaim(pendingId);else if(dialog.open){serial++;loading=false;current=null;requestAccount='';dialog.close();window.dispatchEvent(new Event('tai:prize-login'))}}});
window.addEventListener('tai:prize-cancel-login',()=>{if(!dialog.open){pendingId=null;putLink(null)}});
if(pendingId)openClaim(pendingId);
