const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const pageOrder=['home','plansPage','order','history','profile'];
let transition=null,frame=0,photoY=0,photoScale=1;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const $=id=>document.getElementById(id);
function animateTitle(el){
 if(!el||reduce.matches||!el.animate)return;
 el.querySelectorAll('.mask-line>*').forEach((line,i)=>{
  const prev=line.getAnimations?.()||[];prev.forEach(a=>a.cancel());
  const a=line.animate([{transform:'translateY(110%)',opacity:.35},{transform:'translateY(0)',opacity:1}],{duration:490,delay:i*85,easing:'cubic-bezier(.2,.75,.22,1)',fill:'both'});
  a.finished.then(()=>a.cancel()).catch(()=>{});
 });
}
function updateNav(id){
 const nav=$('bottomNav');if(!nav)return;
 const p=['home','plansPage','history','profile'].indexOf(id==='order'?'plansPage':id);
 if(p>=0)nav.style.setProperty('--nav-index',String(p));
}
function renderStory(){
 const home=$('home');if(!home||home.hidden||document.hidden||reduce.matches)return;
 const hero=home.querySelector('.hero-image'),img=hero?.querySelector('img');
 if(hero&&img){
  const rect=hero.getBoundingClientRect();
  if(rect.bottom>0&&rect.top<innerHeight){
   const progress=clamp(-rect.top/Math.max(rect.height,1),0,1);
   photoY=progress*26*(parseFloat(getComputedStyle(document.documentElement).fontSize)/16||1);photoScale=1.055+progress*.07;
   img.style.setProperty('--photo-y',photoY.toFixed(1)+'px');
   img.style.setProperty('--photo-scale',photoScale.toFixed(3));
  }
 }
 const deck=home.querySelector('.story-deck'),steps=[...home.querySelectorAll('.story-steps>li')];
 if(!deck||!steps.length)return;
 const section=home.querySelector('.how-it-works'),rect=section.getBoundingClientRect();
 if(rect.bottom<0||rect.top>innerHeight)return;
 const anchor=Math.min(innerHeight*.58,innerHeight-100);
 let index=0,near=Infinity;
 steps.forEach((el,i)=>{const r=el.getBoundingClientRect(),dist=Math.abs(r.top+r.height*.5-anchor);if(dist<near){index=i;near=dist}});
 if(deck.dataset.step===String(index+1)&&steps[index].classList.contains('story-current'))return;
 deck.dataset.step=String(index+1);steps.forEach((x,i)=>x.classList.toggle('story-current',i===index));
 const symbols=['☾','✧','✦','☉'];deck.querySelector('.story-symbol').textContent=symbols[index];$('storyNumber').textContent=String(index+1).padStart(2,'0');
 home.querySelectorAll('.story-progress i').forEach((x,i)=>x.classList.toggle('story-active',i<=index));
 if(deck.animate)deck.querySelector('.story-card-front').animate([{opacity:.65,transform:'translateY(4px) rotateY(-12deg)'},{opacity:1,transform:'translateY(0) rotateY(0)'}],{duration:290,easing:'ease-out'});
}
function schedule(){if(frame||reduce.matches)return;frame=requestAnimationFrame(()=>{frame=0;renderStory()})}
export function initMotion(){
 const story=$('seeHow');story?.addEventListener('click',()=>$('howTitle')?.scrollIntoView({behavior:reduce.matches?'auto':'smooth',block:'start'}));
 window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule,{passive:true});
 document.addEventListener('visibilitychange',schedule);
 const onPref=()=>{if(reduce.matches){document.getAnimations?.().filter(a=>a.effect?.target?.closest?.('.customer')).forEach(a=>a.cancel());document.querySelector('.hero-image img')?.style.removeProperty('--photo-y');document.querySelector('.hero-image img')?.style.removeProperty('--photo-scale')}else schedule()};
 reduce.addEventListener?.('change',onPref);
 if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>{for(const e of entries){if(e.isIntersecting){animateTitle(e.target);observer.unobserve(e.target)}}},{threshold:.25});const target=$('howTitle');if(target)observer.observe(target)}
 schedule();
}
export function afterPage(id){updateNav(id);if(id==='home'){animateTitle($('home')?.querySelector('h1'));schedule()}else if(id==='plansPage'){animateTitle($('plansPage')?.querySelector('h2'))}}
export function navigate(id,from,change,{shared=false}={}){
 if(id===from||reduce.matches||!document.startViewTransition){change();return}
 if(transition){transition.skipTransition?.();transition=null}
 const old=$ (from),next=$(id);
 if(!old||!next||old.hidden){change();return}
 const root=document.documentElement;
 const source=shared?$('hire'):null,dest=shared?$('choosePlan'):null;
 const direction=pageOrder.indexOf(id)>=pageOrder.indexOf(from)?'forward':'back';
 root.dataset.taiDirection=direction;
 if(shared&&source&&dest){source.style.viewTransitionName='tai-action';dest.style.viewTransitionName='tai-action'}
 let changed=false;
 const doChange=()=>{if(!changed){changed=true;change()}};
 try{
  const t=document.startViewTransition(doChange);transition=t;
  t.finished.catch(()=>{}).finally(()=>{if(source)source.style.removeProperty('view-transition-name');if(dest)dest.style.removeProperty('view-transition-name');if(transition===t){transition=null;delete root.dataset.taiDirection}});
 }catch{if(source)source.style.removeProperty('view-transition-name');if(dest)dest.style.removeProperty('view-transition-name');delete root.dataset.taiDirection;doChange()}
}
export function revealReading(details){
 if(!details.open||reduce.matches||!details.animate)return;
 const card=details.querySelector('.mini');if(card?.animate){card.getAnimations?.().forEach(a=>a.cancel());card.animate([{transform:'perspective(220px) rotateY(-95deg) scale(.93)',opacity:.55},{transform:'perspective(220px) rotateY(0) scale(1)',opacity:1}],{duration:400,easing:'cubic-bezier(.22,.75,.2,1)'})}
}
