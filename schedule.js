import {$,api,ready} from './common.js';

const zone='America/Sao_Paulo';
const brDate=new Intl.DateTimeFormat('pt-BR',{timeZone:zone,weekday:'long',day:'2-digit',month:'long'});
const brTime=new Intl.DateTimeFormat('pt-BR',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const partsFormat=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const publicCards=[...document.querySelectorAll('[data-table-schedule]')];
const admin=$('tableScheduleAdmin');
let current=null, serverOffset=0, loading=false, saving=false;

function brParts(value){
 const p=Object.fromEntries(partsFormat.formatToParts(value).map(x=>[x.type,x.value]));
 return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};
}
function validRecord(data){
 if(!data||typeof data.revision!=='string'||!/^\d+$/.test(data.revision)||!Number.isFinite(Date.parse(data.server_time)))throw Error('Não foi possível consultar a agenda.');
 if(data.starts_at!==null&&!Number.isFinite(Date.parse(data.starts_at)))throw Error('Horário inválido.');
 return data;
}
function accept(data){
 current=validRecord(data);
 serverOffset=Date.parse(data.server_time)-Date.now();
 render();
}
function describe(){
 if(!current)return {state:'unknown',title:'Horário em breve',detail:'Ainda não foi possível consultar a previsão.'};
 if(current.starts_at===null)return {state:'closed',title:'Mesa fechada no momento',detail:'O próximo horário será anunciado aqui.'};
 const date=new Date(current.starts_at);
 const formatted=brDate.format(date)+' às '+brTime.format(date);
 if(date.getTime()>Date.now()+serverOffset)return {state:'scheduled',title:'Mesa fechada · abertura agendada',detail:'Próxima abertura: '+formatted+' (horário de Brasília)'};
 return {state:'open',title:'Mesa aberta',detail:'Início das tiragens: '+formatted+' (horário de Brasília)'};
}
function render(){
 const info=describe();
 for(const card of publicCards){
  card.dataset.state=info.state;
  card.querySelector('[data-schedule-title]').textContent=info.title;
  card.querySelector('[data-schedule-detail]').textContent=info.detail;
  card.hidden=false;
 }
 if(admin){
  $('tableScheduleStatus').dataset.state=info.state;
  $('tableScheduleTitle').textContent=info.title;
  $('tableScheduleDetail').textContent=info.detail;
 }
}
async function refresh(resetFields=false){
 if(loading||saving||!ready)return;
 loading=true;
 try{
  accept(await api('schedule_read'));
  if(admin&&resetFields){
   const parts=brParts(current.starts_at?new Date(current.starts_at):new Date(Date.now()+serverOffset));
   $('tableScheduleDate').min=brParts(new Date(Date.now()+serverOffset)).date;
   $('tableScheduleDate').value=parts.date;
   $('tableScheduleTime').value=current.starts_at?parts.time:'';
   $('tableScheduleFields').disabled=false;
  }
  if(admin&&resetFields)$('tableScheduleError').textContent='';
 }catch(e){
  if(!current)render();
  if(admin&&resetFields)$('tableScheduleError').textContent=e?.message||'Não foi possível carregar a agenda.';
 }finally{loading=false;}
}
if(publicCards.length){
 refresh();
 setInterval(()=>{if(!document.hidden){render();refresh()}},60000);
 setInterval(()=>{if(!document.hidden&&current)render()},10000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(current)render();refresh()}});
}
if(admin){
 const form=$('tableScheduleForm'), fields=$('tableScheduleFields'), feedback=$('tableScheduleFeedback'), error=$('tableScheduleError');
 async function save(mode){
  if(saving||loading||!current)return;
  const token=sessionStorage.getItem('taiOwnerToken')||'';
  if(!token){error.textContent='Entre no painel novamente.';return;}
  if(mode==='schedule'&&!form.reportValidity())return;
  const payload={mode,revision:current.revision};
  if(mode==='schedule')payload.local_datetime=$('tableScheduleDate').value+'T'+$('tableScheduleTime').value;
  error.textContent='';feedback.textContent='';saving=true;fields.disabled=true;form.setAttribute('aria-busy','true');
  try{
   accept(await api('schedule_save',payload,token));
   const parts=brParts(current.starts_at?new Date(current.starts_at):new Date(Date.now()+serverOffset));
   $('tableScheduleDate').min=brParts(new Date(Date.now()+serverOffset)).date;
   $('tableScheduleDate').value=parts.date;
   $('tableScheduleTime').value=current.starts_at?parts.time:'';
   feedback.textContent=mode==='schedule'?'Horário publicado no site dos clientes.':mode==='open'?'Mesa aberta. Os clientes já podem ver o status.':'Mesa encerrada. Os clientes podem continuar comprando.';
  }catch(e){error.textContent=e?.message||'Não foi possível salvar. Tente novamente.';}
  finally{saving=false;fields.disabled=false;form.removeAttribute('aria-busy');}
 }
 form.addEventListener('submit',e=>{e.preventDefault();save('schedule')});
 $('tableScheduleOpen').addEventListener('click',()=>save('open'));
 $('tableScheduleClose').addEventListener('click',()=>save('close'));
 $('tableScheduleRefresh').addEventListener('click',()=>{feedback.textContent='';refresh(true)});
 const dashboard=$('dashboard');
 const check=()=>{if(!dashboard.hidden)refresh(true)};
 new MutationObserver(check).observe(dashboard,{attributes:true,attributeFilter:['hidden']});
 check();
 setInterval(()=>{if(!dashboard.hidden&&!document.hidden&&current)render()},10000);
}
