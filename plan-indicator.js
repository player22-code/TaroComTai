// A single decorative surface moves between the real, accessible plan buttons.
export function initPlanIndicator(){
 const group=document.getElementById('plans');if(!group||group.querySelector('.plan-indicator'))return;
 const indicator=document.createElement('span');indicator.className='plan-indicator';indicator.setAttribute('aria-hidden','true');indicator.hidden=true;group.append(indicator);group.classList.add('has-indicator','js');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');let animation=null,placed=false,target=null;
 function update(animate=true){
  const selected=group.querySelector('.plan[aria-pressed="true"]');
  if(!selected||!selected.getClientRects().length){animation?.cancel();animation=null;indicator.hidden=true;placed=false;target=null;return}
  const parent=group.getBoundingClientRect(),button=selected.getBoundingClientRect();
  const next={x:button.left-parent.left,y:button.top-parent.top,w:button.width,h:button.height};
  if(target&&Object.keys(next).every(k=>Math.abs(next[k]-target[k])<.1)&&!reduced.matches)return;
  const previous=placed?indicator.getBoundingClientRect():null;
  animation?.cancel();animation=null;indicator.hidden=false;
  indicator.style.width=next.w+'px';indicator.style.height=next.h+'px';
  const end=`translate(${next.x}px,${next.y}px) scale(1,1)`;indicator.style.transform=end;
  if(previous&&animate&&!reduced.matches&&indicator.animate){
   const start=`translate(${previous.left-parent.left}px,${previous.top-parent.top}px) scale(${previous.width/next.w},${previous.height/next.h})`;
   const current=indicator.animate([{transform:start},{transform:end}],{duration:360,easing:'cubic-bezier(.22,.75,.2,1)'});animation=current;
   current.finished.then(()=>{if(animation===current)animation=null}).catch(()=>{});
  }
  placed=true;target=next;
 }
 new MutationObserver(()=>update()).observe(group,{subtree:true,attributes:true,attributeFilter:['aria-pressed']});
 const resize=new ResizeObserver(()=>update(false));resize.observe(group);group.querySelectorAll('.plan').forEach(p=>resize.observe(p));
 reduced.addEventListener('change',()=>update(false));update(false);
}
