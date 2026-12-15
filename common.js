import {config} from './config.js';
export const $=id=>document.getElementById(id);
export const ready= /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(config.url)&&!!config.key;
export const money=cents=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export const date=value=>new Date(value).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
export function node(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
export function check(result){if(result.error)throw result.error;return result.data;}
export async function busy(button,task,error){if(button.disabled)return;button.disabled=true;button.setAttribute('aria-busy','true');try{await task()}catch(e){error.textContent=e?.message||'Não foi possível concluir. Tente novamente.'}finally{button.disabled=false;button.removeAttribute('aria-busy')}}
export async function api(action,payload={},token=''){const r=await fetch(config.url+'/functions/v1/tai-api',{method:'POST',headers:{'Content-Type':'application/json',apikey:config.key},body:JSON.stringify({action,payload,token})});const data=await r.json();if(!r.ok||data.error)throw new Error(data.error||'Serviço indisponível.');return data;}
