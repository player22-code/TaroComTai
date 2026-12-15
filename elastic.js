/* Touch scrolling with a progressive, bounded rubber band on both ends. */
(() => {
 const surface=document.querySelector('.elastic-surface'), main=document.querySelector('main');
 const root=document.scrollingElement||document.documentElement;
 if(!surface||!main)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let gesture=null, pull=0, offset=0, animation=0;
 const cap=()=>Math.min(145,Math.max(85,root.clientHeight*.16));
 const damp=d=>Math.sign(d)*cap()*(1-Math.exp(-Math.abs(d)*.68/cap()));
 const max=()=>Math.max(0,root.scrollHeight-root.clientHeight);
 const pos=()=>Math.min(max(),Math.max(0,root.scrollTop));
 function draw(y){
  offset=y;
  if(Math.abs(y)<.1){surface.classList.remove('is-elastic');surface.style.removeProperty('--elastic-y');}
  else{surface.classList.add('is-elastic');surface.style.setProperty('--elastic-y',y.toFixed(2)+'px');}
 }
 function stop(){if(animation)cancelAnimationFrame(animation);animation=0;}
 function clear(){stop();gesture=null;pull=0;draw(0);}
 function spring(){
  stop();pull=0;
  const initial=offset;
  if(reduced.matches||Math.abs(initial)<.25){draw(0);return;}
  let start=null;
  function frame(now){
   if(start===null)start=now;
   const t=(now-start)/1000,w=14,y=initial*(1+w*t)*Math.exp(-w*t);
   if(t>.7||Math.abs(y)<.2){animation=0;draw(0);return;}
   draw(y);animation=requestAnimationFrame(frame);
  }
  animation=requestAnimationFrame(frame);
 }
 // Consume the portion of a drag that belongs to the rubber band, and scroll
 // normally with the remaining distance. This also works when both edges coincide.
 function step(d){
  if(pull){
   if(Math.sign(d)===Math.sign(pull)){pull+=d;draw(damp(pull));return;}
   const next=pull+d;
   if(next*pull>0){pull=next;draw(damp(pull));return;}
   d=next;pull=0;draw(0);
  }
  const before=pos(), limit=max(), target=before-d, clamped=Math.max(0,Math.min(limit,target));
  if(Math.abs(clamped-before)>.01)root.scrollTop=clamped;
  const excess=clamped-target;
  if(Math.abs(excess)>.01){pull=excess;draw(damp(pull));}
 }
 function momentum(v){
  stop();let last=null, fractional=pos();
  if(Math.abs(v)<.045)return;
  function frame(now){
   if(last===null)last=now;
   const dt=Math.min(32,now-last);last=now;
   v*=Math.exp(-dt/260);
   const next=fractional-v*dt, limit=max();
   fractional=Math.max(0,Math.min(limit,next));root.scrollTop=fractional;
   if(next<0||next>limit||Math.abs(v)<.025){animation=0;return;}
   animation=requestAnimationFrame(frame);
  }
  animation=requestAnimationFrame(frame);
 }
 function blocked(target){
  return reduced.matches||document.documentElement.classList.contains('reading-morph-active')
   ||!!document.querySelector('#siteMenu:not([hidden])')
   ||!!(target instanceof Element&&target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),.nav,.menu-shade'))
   ||(window.visualViewport&&window.visualViewport.scale>1.1&&window.visualViewport.width<root.clientWidth*.9);
 }
 document.addEventListener('touchstart',e=>{
  if(e.touches.length!==1||blocked(e.target)){clear();return;}
  stop();
  // Keep the spring's current displacement if the user catches it mid-return.
  pull=offset?Math.sign(offset)*(-cap()/0.68)*Math.log(Math.max(.001,1-Math.min(.999,Math.abs(offset)/cap()))):0;
  const t=e.touches[0];
  gesture={id:t.identifier,x:t.clientX,y:t.clientY,lastY:t.clientY,lastTime:e.timeStamp,axis:null,v:0,dragged:false};
 },{passive:true});
 document.addEventListener('touchmove',e=>{
  if(!gesture)return;
  if(e.touches.length!==1||blocked(e.target)){gesture=null;spring();return;}
  const t=e.touches[0],g=gesture;
  if(t.identifier!==g.id){gesture=null;spring();return;}
  const dx=t.clientX-g.x,dy=t.clientY-g.y;
  if(!g.axis){
   // Claim a vertical gesture from its first movement, before Android starts
   // a native scroll that would make subsequent touch events non-cancelable.
   if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>3){g.axis='x';spring();return;}
   if(Math.abs(dy)<.5)return;
   g.axis='y';
  }
  if(g.axis!=='y')return;
  if(!e.cancelable){gesture=null;spring();return;}
  e.preventDefault();
  const d=t.clientY-g.lastY,dt=Math.max(1,e.timeStamp-g.lastTime);
  g.lastY=t.clientY;g.lastTime=e.timeStamp;
  g.v=g.v*.55+Math.max(-3,Math.min(3,d/dt))*.45;
  g.dragged=g.dragged||Math.abs(dy)>4;
  step(d);
 },{passive:false});
 document.addEventListener('touchend',e=>{
  if(!gesture)return;
  const g=gesture;gesture=null;
  if(g.axis==='y'&&g.dragged&&e.cancelable)e.preventDefault();
  if(pull||offset){spring();return;}
  if(g.axis==='y'&&g.dragged&&e.timeStamp-g.lastTime<90)momentum(g.v);
 },{passive:false});
 document.addEventListener('touchcancel',()=>{gesture=null;spring();},{passive:true});
 // A browser toolbar can resize the viewport during a drag; never reset for that.
 window.addEventListener('orientationchange',clear);
 window.addEventListener('pagehide',clear);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
 document.addEventListener('click',e=>{
  if(e.target instanceof Element&&e.target.closest('[data-go],#menuToggle,#pageBack,#hire,#choosePlan,#editQuestions,#sendOrder,#logout,#headerLogout'))clear();
 },true);
 window.addEventListener('tai:reset-elastic',clear);
})();
