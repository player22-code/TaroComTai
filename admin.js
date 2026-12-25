import {$,api,ready,money,date,node,busy} from './common.js';
import {answerPhotoEditor} from './answer-photos.js?v=1';
const err=$('error'),notice=$('notice');let rows=[],token=sessionStorage.getItem('taiOwnerToken')||'';
async function enter(){if(!token)return false;try{await load();$('gate').hidden=true;$('dashboard').hidden=false;return true}catch(e){if(e.message.includes('Sessão expirada')||e.message.includes('Acesso não permitido')){sessionStorage.removeItem('taiOwnerToken');token='';$('gate').hidden=false;$('dashboard').hidden=true;return false}throw e}}
async function load(){rows=(await api('admin_list',{},token)).rows;render()}
const drafts=new Map();
function draftFor(r){
 const stamp=r.answered_at??null;let d=drafts.get(r.id);
 if(!d||d.stamp!==stamp){d={stamp,answers:r.questions.map((_,i)=>r.answers?.[i]||''),photos:answerPhotoEditor(r,()=>token)};drafts.set(r.id,d)}
 return d;
}
function render(){
 const target=$('orders'),opened=new Set([...target.querySelectorAll('details[open]')].map(d=>d.dataset.orderId));target.replaceChildren();
 const pending=rows.filter(r=>!r.answers).length;$('stats').textContent=rows.length+' pedidos · '+pending+' aguardando resposta';$('pendingCount').textContent=pending;$('doneCount').textContent=rows.length-pending;$('totalCount').textContent=rows.length;
 const mode=$('filter').value,list=rows.filter(r=>mode==='all'||(mode==='pending'?!r.answers:!!r.answers));if(!list.length)target.append(node('p','Nenhum pedido nesta categoria.','empty'));
 list.forEach(r=>{
  const d=node('details',null,'reading'),s=node('summary'),info=node('div');d.dataset.orderId=r.id;
  info.append(node('strong',r.name||'Cliente'),node('small',r.question_count+' pergunta(s) · '+money(r.price_cents)+' · '+date(r.created_at)));s.append(node('span','✧','mini'),info,node('span',r.answers?'Respondida':'Pendente','status'+(r.answers?' done':'')));d.append(s,node('p','E-mail: '+(r.email||'Não confirmado')));
  const f=node('form'),inputs=[],draft=draftFor(r);
  r.questions.forEach((q,i)=>{
   f.append(node('p','Pergunta '+(i+1)+'\n'+q,'question'));
   const label=node('label','Resposta '+(i+1)),t=node('textarea');t.id='answer-'+r.id+'-'+i;label.htmlFor=t.id;t.required=true;t.maxLength=8000;t.value=draft.answers[i];t.addEventListener('input',()=>draft.answers[i]=t.value);inputs.push(t);f.append(label,t,draft.photos.editors[i]);
  });
  const b=node('button',r.answers?'Atualizar respostas':'Enviar respostas','primary'),message=node('p',null,'alert');message.setAttribute('role','status');b.type='submit';f.append(b,message);
  d.addEventListener('toggle',()=>{if(d.open)draft.photos.load().catch(()=>{})});
  f.addEventListener('submit',e=>{e.preventDefault();notice.textContent='';message.textContent='';busy(b,async()=>{
   const answers=inputs.map(t=>t.value.trim());if(answers.some(t=>!t))throw Error('Responda todas as perguntas.');
   await draft.photos.save(answers);drafts.delete(r.id);notice.textContent='Respostas e fotos enviadas ao cliente.';await load();
  },message)});
  d.append(f);target.append(d);if(opened.has(r.id)){d.open=true;draft.photos.load().catch(()=>{})}
 });
}
$('login').addEventListener('submit',e=>{e.preventDefault();err.textContent='';busy(e.submitter,async()=>{token=(await api('admin_login',{password:$('password').value})).token;sessionStorage.setItem('taiOwnerToken',token);$('password').value='';if(!await enter()){sessionStorage.removeItem('taiOwnerToken');token='';throw new Error('Esta conta não tem autorização administrativa.')}},err)});
$('filter').addEventListener('change',render);$('refresh').addEventListener('click',()=>busy($('refresh'),load,notice));$('logout').addEventListener('click',()=>busy($('logout'),async()=>{try{await api('logout',{},token)}finally{sessionStorage.removeItem('taiOwnerToken');location.reload()}},notice));
if(!ready){err.textContent='O banco de dados ainda não está conectado.';$('login').querySelector('button').disabled=true}else enter().catch(e=>err.textContent=e.message);
