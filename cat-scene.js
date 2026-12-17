// Only the cat is composited over the original scene. Background and foreground stay still.
export function initCatScene() {
 const scene=document.querySelector('.hero-image'), image=scene?.querySelector('img');
 if(!scene||!image||scene.querySelector('canvas'))return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const closed=new Image();closed.src=new URL('./assets/tai-blink.webp',import.meta.url).href;
 let visible=false,held=false,raf=0,elapsed=0,last=0,ctx,canvas,cat,eyes;
 const make=()=>{const c=document.createElement('canvas');c.width=300;c.height=298;return c};
 function prepare(){
  if(!image.complete||!image.naturalWidth||!closed.complete||!closed.naturalWidth||canvas)return;
  canvas=make();canvas.setAttribute('aria-hidden','true');canvas.className='cat-canvas';ctx=canvas.getContext('2d');
  if(!ctx)return;
  // A feathered subject mask follows the cat silhouette, staying behind the tarot card.
  const mask=make(),m=mask.getContext('2d');m.filter='blur(0.8px)';m.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--color-mask-solid').trim()||'black';
  m.beginPath();m.moveTo(125,140);m.bezierCurveTo(121,120,139,110,143,91);m.lineTo(150,55);m.quadraticCurveTo(155,47,162,58);m.lineTo(189,101);m.quadraticCurveTo(203,91,225,100);m.lineTo(277,86);m.quadraticCurveTo(278,100,263,125);m.quadraticCurveTo(249,141,251,163);m.quadraticCurveTo(250,194,258,217);m.lineTo(286,248);m.lineTo(249,249);m.quadraticCurveTo(225,264,192,275);m.lineTo(182,233);m.lineTo(169,180);m.quadraticCurveTo(134,173,125,154);m.closePath();m.fill();
  cat=make();const c=cat.getContext('2d');c.drawImage(image,0,0,300,298);c.globalCompositeOperation='destination-in';c.drawImage(mask,0,0);
  eyes=make();const e=eyes.getContext('2d');
  // Only the two small eye regions use the edited blink art; no generated face replaces the cat.
  for(const[x,y,rx,ry,dx,dy]of[[168,145,20,16,-4,-4],[225,163,20,13,-2,0]]){
   e.save();e.beginPath();e.ellipse(x,y,rx,ry,.22,0,Math.PI*2);e.clip();e.drawImage(closed,dx,dy,300,298);e.restore();
  }
  // Feather the eye patches so fur boundaries do not flash during a blink.
  const em=make(),ec=em.getContext('2d');ec.fillStyle=m.fillStyle;ec.filter='blur(1px)';
  for(const[x,y,rx,ry]of[[168,145,18,14],[225,163,18,11]]){ec.beginPath();ec.ellipse(x,y,rx,ry,.22,0,Math.PI*2);ec.fill()}
  e.globalCompositeOperation='destination-in';e.drawImage(em,0,0);
  scene.append(canvas);
  const control=document.createElement('button');control.type='button';control.className='cat-motion';control.textContent='Pausar animação';control.setAttribute('aria-pressed','false');
  control.addEventListener('click',()=>{held=!held;control.textContent=held?'Ativar animação':'Pausar animação';control.setAttribute('aria-pressed',String(held));sync()});scene.append(control);
  paint(0);scene.classList.add('cat-ready');sync();
 }
 function blink(t){
  const time=t%18000;
  for(const at of[3400,8500,13200]){
   const d=time-at;if(d<0||d>280)continue;
   if(d<100)return Math.sin(d/100*Math.PI/2);
   if(d<135)return 1;
   return Math.cos((d-135)/145*Math.PI/2);
  }
  return 0;
 }
 function paint(t){
  ctx.clearRect(0,0,300,298);ctx.drawImage(image,0,0,300,298);
  const breath=(1-Math.cos(t/5200*Math.PI*2))/2,shut=blink(t);
  ctx.save();ctx.translate(211,271);ctx.scale(1+breath*.004,1+breath*.006);ctx.translate(-211,-271);ctx.drawImage(cat,0,0);if(shut>0){ctx.globalAlpha=shut;ctx.drawImage(eyes,0,0)}ctx.restore();
 }
 function tick(now){
  raf=0;if(!ctx)return;
  if(reduced.matches){elapsed=0;paint(0);last=0;return}
  if(!visible||held||document.hidden||document.getElementById('home').hidden){last=0;return}
  if(last)elapsed+=Math.min(now-last,80);last=now;paint(elapsed);raf=requestAnimationFrame(tick);
 }
 function sync(){
  if(raf){cancelAnimationFrame(raf);raf=0}last=0;
  if(!ctx)return;
  if(reduced.matches){elapsed=0;paint(0);return}
  if(visible&&!held&&!document.hidden)raf=requestAnimationFrame(tick);
 }
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting&&!document.getElementById('home').hidden;sync()},{threshold:.05}).observe(scene);
 document.addEventListener('visibilitychange',sync);reduced.addEventListener('change',sync);
 window.addEventListener('pagehide',()=>{visible=false;sync()});window.addEventListener('pageshow',()=>{visible=scene.getBoundingClientRect().bottom>0&&!document.getElementById('home').hidden;sync()});
 image.addEventListener('load',prepare,{once:true});closed.addEventListener('load',prepare,{once:true});prepare();
}
