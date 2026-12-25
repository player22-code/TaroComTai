import {api,node} from './common.js';
const MAX_PHOTOS=3,MAX_BYTES=307200;
const uuid=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/i.test(v);
function imageSrc(data){if(typeof data!=='string'||data.length>409600||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw Error('Foto inválida.');return 'data:image/jpeg;base64,'+data}
function lightbox(src){
 let dialog=document.querySelector('#answerPhotoViewer');
 if(!dialog){dialog=node('dialog',null,'answer-photo-viewer');dialog.id='answerPhotoViewer';dialog.setAttribute('aria-label','Foto da leitura');const close=node('button','Fechar ×','secondary');close.type='button';close.addEventListener('click',()=>dialog.close());const img=node('img');img.alt='Foto enviada pela Tai';dialog.append(close,img);dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});dialog.addEventListener('close',()=>{img.removeAttribute('src')});document.body.append(dialog)}
 dialog.querySelector('img').src=src;if(!dialog.open)dialog.showModal();
}
function photoThumb(item,orderId,getToken,remove){
 const box=node('div',null,'answer-photo-tile'),view=node('button',null,'answer-photo-view');view.type='button';view.setAttribute('aria-label','Ampliar foto da leitura');const pic=node('img');pic.alt='Foto da leitura';pic.loading='lazy';const status=node('span','Carregando…','answer-photo-placeholder');view.append(pic,status);box.append(view);let src=item.src||'';
 const show=s=>{src=s;pic.src=s;pic.hidden=false;status.hidden=true};
 if(src)show(src);else{
  pic.hidden=true;let waiting=false;
  const fetchPhoto=async()=>{if(waiting)return;waiting=true;status.hidden=false;status.textContent='Carregando…';try{const d=await api('photo_get',{order_id:orderId,id:item.id},getToken());if(d.mime!=='image/jpeg')throw Error('Formato inválido');item.src=imageSrc(d.data);show(item.src)}catch{status.textContent='Tocar para tentar novamente';view.setAttribute('aria-label','Tentar carregar foto novamente')}finally{waiting=false}};
  fetchPhoto();view.addEventListener('click',()=>{if(!src)fetchPhoto()});
 }
 view.addEventListener('click',()=>{if(src)lightbox(src)});
 if(remove){const b=node('button','×','answer-photo-remove');b.type='button';b.setAttribute('aria-label','Remover foto');b.addEventListener('click',remove);box.append(b)}
 return box;
}
async function decodeImage(file){
 if(typeof createImageBitmap==='function'){try{return await createImageBitmap(file,{imageOrientation:'from-image'})}catch{}}
 const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();return img}finally{URL.revokeObjectURL(url)}
}
function readData(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Não foi possível ler a foto.'));reader.readAsDataURL(blob)})}
async function compress(file){
 if(!file||!file.size||file.size>20*1024*1024)throw Error('Selecione uma imagem de até 20 MB.');
 if(file.type&&!file.type.startsWith('image/'))throw Error('Selecione apenas imagens.');
 let img;try{
  img=await decodeImage(file);const w=img.width,h=img.height;if(!w||!h)throw Error('Imagem inválida.');
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Não foi possível preparar a foto.');
  for(const maxSide of [1600,1250,1000,800,600]){
    const scale=Math.min(1,maxSide/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
    for(const quality of [.84,.72,.60,.48]){
     const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
     if(blob&&blob.type==='image/jpeg'&&blob.size<=MAX_BYTES){const data=await readData(blob);return {data,src:imageSrc(data)}}
    }
  }
  throw Error('Não foi possível reduzir a imagem. Escolha outra foto.');
 }catch(e){throw Error(e?.message||'Não foi possível abrir a foto.')}finally{if(img&&typeof img.close==='function')img.close()}
}
export function answerPhotoEditor(order,getToken){
 const groups=order.questions.map(()=>[]),editors=[],grid=[],status=[],inputs=[],counters=[],removeNodes=[],retries=[];
 let loaded=false,loading=null,processing=0,locked=false;
 const metaError=()=>{for(let i=0;i<status.length;i++){status[i].textContent='Não foi possível carregar as fotos. Tente atualizar.';retries[i].hidden=false}};
 const refresh=idx=>{
  const items=groups[idx];grid[idx].replaceChildren();removeNodes[idx]=[];
  for(const item of items){const tile=photoThumb(item,order.id,getToken,()=>{if(locked||processing)return;const i=items.indexOf(item);if(i>=0)items.splice(i,1);status[idx].textContent='';refresh(idx)});grid[idx].append(tile);const b=tile.querySelector('.answer-photo-remove');if(b){b.disabled=locked||processing>0;removeNodes[idx].push(b)}}
  counters[idx].textContent=items.length+' de '+MAX_PHOTOS+' fotos';
  inputs[idx].disabled=!loaded||locked||processing>0||items.length>=MAX_PHOTOS;
 };
 const applyControls=()=>{for(let i=0;i<inputs.length;i++){inputs[i].disabled=!loaded||locked||processing>0||groups[i].length>=MAX_PHOTOS;for(const b of removeNodes[i]||[])b.disabled=locked||processing>0}};
 const load=async()=>{
  if(loaded)return;if(loading)return loading;
  loading=(async()=>{try{
   const data=await api('photo_list',{order_id:order.id},getToken());if(!Array.isArray(data.photos))throw Error('Fotos indisponíveis.');
   for(const p of data.photos){if(!uuid(p.id)||!Number.isInteger(p.question)||p.question<1||p.question>groups.length||groups[p.question-1].length>=MAX_PHOTOS)throw Error('Dados de fotos inválidos.');groups[p.question-1].push({id:p.id})}
   loaded=true;for(let i=0;i<groups.length;i++){status[i].textContent='';retries[i].hidden=true;refresh(i)}
  }catch(e){groups.forEach(g=>g.splice(0));metaError();throw e}finally{loading=null;applyControls()}})();
  return loading;
 };
 for(let i=0;i<groups.length;i++){
  const root=node('div',null,'answer-photo-editor');const top=node('div',null,'answer-photo-editor-top'),label=node('strong','Fotos da resposta'),count=node('span','0 de 3 fotos');top.append(label,count);
  const list=node('div',null,'answer-photo-grid');const picker=node('label',null,'answer-photo-picker');const input=node('input');input.type='file';input.accept='image/*';input.multiple=true;input.disabled=true;input.setAttribute('aria-label','Adicionar fotos à resposta '+(i+1));picker.append(node('span','＋ Adicionar fotos'),input);
  const feedback=node('p','Carregando fotos…','answer-photo-feedback');feedback.setAttribute('role','status');const retry=node('button','Atualizar fotos','text-button answer-photo-retry');retry.type='button';retry.hidden=true;retry.addEventListener('click',()=>{if(!loaded)load().catch(()=>{})});
  root.append(top,list,picker,feedback,retry);grid.push(list);status.push(feedback);inputs.push(input);counters.push(count);editors.push(root);removeNodes.push([]);retries.push(retry);
  input.addEventListener('change',async()=>{
   if(locked||processing||!loaded)return;const selected=[...input.files];input.value='';
   const free=MAX_PHOTOS-groups[i].length;if(!selected.length)return;
   if(selected.length>free){feedback.textContent='Você pode adicionar até '+free+' foto(s) nesta pergunta.';return}
   processing++;applyControls();feedback.textContent='Preparando fotos…';
   try{const items=[];for(const file of selected)items.push(await compress(file));groups[i].push(...items);feedback.textContent='Fotos prontas. Serão enviadas junto da resposta.';refresh(i)}catch(e){feedback.textContent=e.message||'Não foi possível preparar as fotos.'}
   finally{processing--;applyControls()}
  });
 }
 async function save(answers){
  if(processing)throw Error('Aguarde o preparo das fotos.');
  if(locked)throw Error('A resposta já está sendo enviada.');
  await load();locked=true;applyControls();
  const batch=crypto.randomUUID(),token=getToken(),base={order_id:order.id,batch};let staged=false;
  try{
   const ids=groups.map(()=>[]);
   for(let i=0;i<groups.length;i++){for(const item of groups[i]){
    if(item.id){ids[i].push(item.id);continue}
    status[i].textContent='Enviando fotos…';staged=true;const d=await api('photo_stage',{...base,question:i+1,data:item.data},token);if(!uuid(d.id))throw Error('Não foi possível anexar a foto.');ids[i].push(d.id);
   }}
   const d=await api('photo_save',{...base,expected_answered_at:order.answered_at??null,answers,photos:ids},token);if(!d.ok)throw Error('Não foi possível publicar a resposta.');
   for(const s of status)s.textContent='';return d;
  }catch(e){if(staged)try{await api('photo_discard',base,token)}catch{};for(const s of status)s.textContent='';throw e}
  finally{locked=false;applyControls()}
 }
 return {editors,load,save};
}

export function customerPhotoGallery(order,details,targets,getToken){
 let loading=false,loaded=false;
 const load=async()=>{
  if(!details.open||loading||loaded||!order.answers)return;loading=true;
  try{
   const d=await api('photo_list',{order_id:order.id},getToken());if(!Array.isArray(d.photos))throw Error('Fotos indisponíveis');
   for(const target of targets){target.replaceChildren();target.hidden=true}
   for(const p of d.photos){
    if(!uuid(p.id)||!Number.isInteger(p.question)||p.question<1||p.question>targets.length)continue;
    const target=targets[p.question-1];if(target.hidden){target.hidden=false;target.append(node('h4','Fotos da leitura','answer-photo-caption'),node('div',null,'answer-photo-grid'))}
    target.querySelector('.answer-photo-grid').append(photoThumb({id:p.id},order.id,getToken));
   }
   loaded=true;
  }catch{
   const target=targets[0];if(target){target.hidden=false;target.replaceChildren();const retry=node('button','Não foi possível carregar as fotos. Tentar novamente','text-button');retry.type='button';retry.addEventListener('click',load);target.append(retry)}
  }finally{loading=false}
 };
 details.addEventListener('toggle',load);if(details.open)load();
}
