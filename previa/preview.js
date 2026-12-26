const $=id=>document.getElementById(id);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const pages=['home','plans','history','checkout'];
let active='home',count=1,kind='classic',filter='all',loadingTimer=0,loadId=0,morphBusy=false,paidDemo=false;
const price=()=>kind==='general'?20:5+5*count;
const money=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n);
const title=()=>kind==='general'?'Tiragem Geral':count+(count===1?' pergunta':' perguntas');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function go(id,{scroll=true}={}){
 if(!pages.includes(id))return;
 active=id;for(const page of pages)$(page).hidden=page!==id;
 const index=id==='home'?0:id==='history'?2:1;
 $('navIndicator').style.transform='translateX('+index*100+'%)';
 document.querySelectorAll('[data-page]').forEach((b,i)=>i===index?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
 if(scroll)window.scrollTo({top:0,behavior:'instant'});
 if(id==='history')loadHistory();
 if(id==='checkout'){$('checkoutName').textContent=title();$('checkoutTotal').textContent=money(price());$('success').hidden=true;$('simulate').hidden=false;$('simulate').disabled=false;$('simulate').textContent='Simular confirmação';paidDemo=false}
}
async function morphToPlans(){
 if(morphBusy||active!=='home')return;
 if(reduced.matches||!HTMLElement.prototype.animate){go('plans');return;}
 morphBusy=true;
 const btn=$('hire'),view=$('view'),r=btn.getBoundingClientRect(),shell=document.querySelector('.preview-shell').getBoundingClientRect();
 if(r.width<1||r.height<1){go('plans');morphBusy=false;return}
 const cover=document.createElement('div');cover.className='morph-mask';Object.assign(cover.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});document.body.append(cover);btn.style.opacity='0';btn.disabled=true;
 try{
  const top=Math.max(0,view.getBoundingClientRect().top),height=Math.max(340,innerHeight-top-60);
  await cover.animate([{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',background:'#e0bd7d',borderRadius:'12px'},{left:shell.left+'px',top:top+'px',width:shell.width+'px',height:height+'px',background:'#271b35',borderRadius:'16px'}],{duration:330,easing:'cubic-bezier(.22,.8,.24,1)',fill:'forwards'}).finished;
  go('plans');
  await cover.animate([{opacity:1},{opacity:0}],{duration:210,easing:'ease-out',fill:'forwards'}).finished;
 }catch{go('plans')}finally{cover.remove();btn.style.opacity='';btn.disabled=false;morphBusy=false}
}
function animatedValue(el,val,direction=1){
 const value=String(val),old=el.dataset.value??el.textContent.trim();
 if(value===old){el.dataset.value=value;return;}
 const serial=(Number(el.dataset.serial)||0)+1;el.dataset.serial=String(serial);el.dataset.value=value;
 el.classList.toggle('down',direction<0);el.setAttribute('aria-label',value);
 if(reduced.matches){el.textContent=value;return}
 const last=document.createElement('span'),next=document.createElement('span');last.textContent=old;last.className='roll-out';last.setAttribute('aria-hidden','true');next.textContent=value;next.className='roll-in';next.setAttribute('aria-hidden','true');el.replaceChildren(last,next);
 setTimeout(()=>{if(Number(el.dataset.serial)===serial){const span=document.createElement('span');span.textContent=value;el.replaceChildren(span)}},260)
}
function sync(direction=1){
 document.querySelectorAll('.plan').forEach(b=>{const selected=b.dataset.kind===kind&&(kind==='general'||Number(b.dataset.count)===count);b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected))});
 $('quantity').hidden=kind!=='classic';$('minus').disabled=count<=1;$('plus').disabled=count>=20;
 animatedValue($('count'),count,direction);$('countLabel').textContent=count===1?'pergunta':'perguntas';animatedValue($('total'),money(price()),direction)
}
$('hire').addEventListener('click',morphToPlans);
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>{if(!morphBusy&&b.dataset.page!==active)go(b.dataset.page)}));
document.querySelectorAll('[data-demo]').forEach(b=>b.addEventListener('click',()=>b.dataset.demo==='raffle'?openRaffle():b.dataset.demo==='plans'?morphToPlans():go('history')));
document.querySelectorAll('.plan').forEach(b=>b.addEventListener('click',()=>{const old=count;kind=b.dataset.kind;count=Number(b.dataset.count);sync(count>=old?1:-1)}));
$('minus').addEventListener('click',()=>{if(count>1){count--;kind='classic';sync(-1)}});
$('plus').addEventListener('click',()=>{if(count<20){count++;kind='classic';sync(1)}});
$('continue').addEventListener('click',()=>go('checkout'));$('backPlans').addEventListener('click',()=>go('plans'));
$('simulate').addEventListener('click',async()=>{if(paidDemo)return;paidDemo=true;$('simulate').disabled=true;$('simulate').textContent='Simulando…';await delay(700);if(active!=='checkout')return;$('simulate').hidden=true;$('success').hidden=false});
const samples=[{title:'Tiragem Geral',desc:'Hoje · 14:20',done:true},{title:'1 pergunta',desc:'Ontem · 18:05',done:false}];
function el(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=text;return x}
function skeleton(){const row=el('div','skeleton');row.setAttribute('aria-hidden','true');row.append(el('i','shimmer'));const bars=el('div','bars');for(let i=0;i<3;i++)bars.append(el('i','shimmer'));row.append(bars);return row}
function reading(sample){
 const row=el('article','reading'),head=el('button','reading-head');head.type='button';head.setAttribute('aria-expanded','false');const card=el('i','card-mark');card.append(el('span',null,'✧'));const copy=el('span','reading-copy');copy.append(el('strong',null,sample.title),el('small',null,sample.desc),el('em',sample.done?'done':'',sample.done?'Respondida':'Em análise'));head.append(card,copy,el('span','chevron','›'));row.append(head);
 const wrap=el('div','answer-wrap'),content=el('div','answer-content'),inner=el('div','answer-inner');content.inert=true;wrap.append(content);content.append(inner);row.append(wrap);
 if(sample.done){inner.append(el('h3',null,'Resposta da Tai'),el('p',null,'Um momento de reflexão e abertura. Observe o que você pode transformar com calma, no seu próprio ritmo.'));const cards=el('div','answer-cards');for(const sym of ['☾','✧','☉']){const x=el('i','card-mark');x.append(el('span',null,sym));cards.append(x)}inner.append(cards)}else inner.append(el('p',null,'Sua leitura ainda está aguardando resposta.'));
 head.addEventListener('click',()=>{const open=row.classList.toggle('open');content.inert=!open;head.setAttribute('aria-expanded',String(open))});return row
}
function renderHistory(){const rows=samples.filter(x=>filter==='all'||(filter==='done'?x.done:!x.done));$('readings').replaceChildren(...rows.map(reading));$('readings').setAttribute('aria-busy','false');$('refresh').disabled=false}
function loadHistory(){clearTimeout(loadingTimer);const id=++loadId;$('readings').setAttribute('aria-busy','true');$('readings').replaceChildren(skeleton(),skeleton());$('refresh').disabled=true;loadingTimer=setTimeout(()=>{if(id===loadId&&active==='history')renderHistory()},reduced.matches?120:920)}
$('refresh').addEventListener('click',loadHistory);document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b))});clearTimeout(loadingTimer);loadId++;renderHistory()}));
const raffle=$('raffle'),canvas=$('wheel'),ctx=canvas.getContext('2d'),names=['Ana','Lia','Bia','Nina','Eva','Mia'],colors=['#654681','#38274e','#a17b54','#795b9c','#49355e','#976f4b'];let spinning=false,angle=0,frame=0,closing=false;
function drawWheel(a=0){if(!ctx)return;const c=280,r=270,step=Math.PI*2/names.length;ctx.clearRect(0,0,560,560);ctx.save();ctx.translate(c,c);for(let i=0;i<names.length;i++){const start=-Math.PI/2+i*step+a*Math.PI/180,mid=start+step/2;ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,r,start,start+step);ctx.closePath();ctx.fillStyle=colors[i];ctx.fill();ctx.strokeStyle='#bfa269';ctx.lineWidth=2;ctx.stroke();ctx.font='bold 27px system-ui';ctx.fillStyle='#f7ebd7';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(names[i],Math.cos(mid)*r*.64,Math.sin(mid)*r*.64)}ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.lineWidth=6;ctx.strokeStyle='#e0bd7d';ctx.stroke();ctx.restore()}
function resetRaffle(){cancelAnimationFrame(frame);spinning=false;angle=0;drawWheel(0);$('winner').hidden=true;$('spin').disabled=false;$('spin').textContent='Girar a roleta de teste';$('raffleStatus').textContent='Toque para ver a animação.'}
function openRaffle(){if(raffle.open||closing)return;resetRaffle();raffle.showModal()}
async function closeRaffle(){if(!raffle.open||closing)return;closing=true;cancelAnimationFrame(frame);spinning=false;if(!reduced.matches){raffle.classList.add('closing');await delay(230)}raffle.close();raffle.classList.remove('closing');closing=false}
$('raffleFab').addEventListener('click',openRaffle);$('closeRaffle').addEventListener('click',closeRaffle);raffle.addEventListener('cancel',e=>{e.preventDefault();closeRaffle()});raffle.addEventListener('click',e=>{if(e.target===raffle){const b=raffle.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeRaffle()}});
$('spin').addEventListener('click',()=>{if(spinning||closing)return;resetRaffle();spinning=true;$('spin').disabled=true;$('spin').textContent='Girando…';$('raffleStatus').textContent='Sorteio de teste em andamento…';const start=performance.now(),duration=reduced.matches?100:2900,end=1050;
 const tick=t=>{if(!spinning||!raffle.open)return;const p=Math.min(1,(t-start)/duration),ease=1-(1-p)**4;angle=end*ease;drawWheel(angle);if(p<1)frame=requestAnimationFrame(tick);else{spinning=false;$('winner').hidden=false;$('raffleStatus').textContent='Resultado da demonstração';$('spin').textContent='Girar novamente';$('spin').disabled=false}};
 frame=requestAnimationFrame(tick)
});
$('help').addEventListener('click',()=>$('about').showModal());$('closeAbout').addEventListener('click',()=>$('about').close());
sync();drawWheel();go('home',{scroll:false});
