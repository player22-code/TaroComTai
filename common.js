import {config} from './config.js';
export const $=id=>document.getElementById(id);
export const ready= /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(config.url)&&!!config.key;
export const db=ready? (await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm')).createClient(config.url,config.key):null;
export const money=cents=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export const date=value=>new Date(value).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
export function node(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
export function check(result){if(result.error)throw result.error;return result.data;}
export async function busy(button,task,error){if(button.disabled)return;button.disabled=true;try{await task()}catch(e){error.textContent=e?.message||'Não foi possível concluir. Tente novamente.'}finally{button.disabled=false}}
