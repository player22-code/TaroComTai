import {$,api,ready,money,date,node,busy} from './common.js';
import {METHODS,GENERAL,normalType,readingName} from './methods.js?v=31';
import {answerPhotoEditor} from './answer-photos.js?v=1';
const err=$('error'),notice=$('notice');let rows=[],token=sessionStorage.getItem('taiOwnerToken')||'';
async function enter(){if(!token)return false;try{await load();$('gate').hidden=true;$('dashboard').hidden=false;loadMethods();return true}catch(e){if(e.message.includes('Sessão expirada')||e.message.includes('Acesso não permitido')){sessionStorage.removeItem('taiOwnerToken');token='';$('gate').hidden=false;$('dashboard').hidden=true;return false}throw e}}
let ordersLoading=false;async function load(){if(ordersLoading)return;ordersLoading=true;try{const next=(await api('admin_list',{},token)).rows;const changed=JSON.stringify(next)!==JSON.stringify(rows)||!$('orders').children.length;rows=next;if(changed)render()}finally{ordersLoading=false}}
let methodLoading=false,methodStates=null;
const methodStatus=$('adminMethodsStatus');
function renderMethods(){const target=$('adminMethodList');target.replaceChildren();
 for(const [id,m] of Object.entries(METHODS)){const row=node('div',null,'admin-method-row'),info=node('div'),enabled=methodStates?.[id]===true,b=node('button',enabled?'Desativar':'Ativar');
  b.type='button';b.disabled=!methodStates||methodLoading;b.setAttribute('aria-pressed',String(enabled));b.setAttribute('aria-label',(enabled?'Desativar ':'Ativar ')+m.name);
  info.append(node('strong',m.name),node('small',money(4500)+' · '+(enabled?'Disponível':'Em breve')));row.append(info,b);target.append(row);
  b.addEventListener('click',async()=>{if(methodLoading||!token)return;methodLoading=true;renderMethods();methodStatus.textContent='Salvando…';try{const data=await api('methods_save',{id,enabled:!enabled},token);methodStates=data.methods;methodStatus.textContent=m.name+(enabled?' desativado.':' liberado para venda.')}catch(e){methodStatus.textContent=e.message}finally{methodLoading=false;renderMethods()}})
 }
}
async function loadMethods(){if(methodLoading||!token)return;methodLoading=true;renderMethods();methodStatus.textContent='Carregando métodos…';try{const d=await api('methods_read',{},token);methodStates=d.methods;methodStatus.textContent='Disponibilidade atualizada.'}catch(e){methodStates=null;methodStatus.textContent=e.message}finally{methodLoading=false;renderMethods()}}
$('adminMethodsRefresh').addEventListener('click',loadMethods);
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
  info.append(node('strong',r.name||'Cliente'),node('small',readingName(normalType(r.reading_type),r.question_count)+' · '+(r.raffle_round_id?'Prêmio do sorteio · Gratuita':money(r.price_cents))+' · '+date(r.created_at)));s.append(node('span','✧','mini'),info,node('span',r.answers?'Respondida':'Pendente','status'+(r.answers?' done':'')));d.append(s,node('p','E-mail: '+(r.email||'Não confirmado')));
  const type=normalType(r.reading_type),f=node('form'),inputs=[],draft=draftFor(r);if(type!=='classic'){const method=type==='general'?GENERAL:METHODS[type];d.append(node('p','Método: '+method.name,'chosen'),node('p','Temas da tiragem: '+method.topics.join(' · '),'note'));}
  r.questions.forEach((q,i)=>{
   f.append(node('p',(type==='classic'?'Pergunta '+(i+1):'Contexto da leitura')+'\n'+q,'question'));
   const label=node('label',type==='classic'?'Resposta '+(i+1):'Resposta completa da tiragem'),t=node('textarea');t.id='answer-'+r.id+'-'+i;label.htmlFor=t.id;t.required=true;t.maxLength=8000;t.value=draft.answers[i];t.addEventListener('input',()=>draft.answers[i]=t.value);inputs.push(t);f.append(label,t,draft.photos.editors[i]);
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
$('filter').addEventListener('change',render);$('refresh').addEventListener('click',()=>busy($('refresh'),async()=>{await load();await loadMethods()},notice));$('logout').addEventListener('click',()=>busy($('logout'),async()=>{try{await api('logout',{},token)}finally{sessionStorage.removeItem('taiOwnerToken');location.reload()}},notice));
if(!ready){err.textContent='O banco de dados ainda não está conectado.';$('login').querySelector('button').disabled=true}else enter().catch(e=>err.textContent=e.message);

setInterval(()=>{if(token&&!document.hidden&&!$('dashboard').hidden&&!$('orders').contains(document.activeElement))load().catch(()=>{})},15000);
