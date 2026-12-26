// Original catalog artwork is drawn from the spread layouts supplied by Tai.
export const METHODS=Object.freeze({
 diabo:{name:'Templo do Diabo',desc:'Fidelidade, dúvidas e segredos.',intro:'Uma tiragem voltada a investigar dúvidas, comportamentos e possíveis dificuldades em uma relação.',topics:['Já traiu?','Já pensou em trair?','Já falou mal de você?','Pensa em terminar?','Sente algo por outra pessoa?','Existe outra pessoa?'],positions:[[50,18],[33,48],[67,48],[18,80],[50,80],[82,80]]},
 taca:{name:'Taça do Amor',desc:'Entenda a dinâmica da relação.',intro:'Uma visão ampla do relacionamento, seus pontos positivos e possíveis caminhos.',topics:['Como está o relacionamento?','Como você está nessa situação?','Como a outra pessoa está?','O que favorece o relacionamento?','O que não favorece?','Futuro próximo da relação','Conselho final'],positions:[[16,16],[33,29],[50,42],[50,62],[50,82],[67,29],[84,16]]},
 mandala:{name:'Mandala do Amor',desc:'Sentimentos, desafios e potencial.',intro:'Uma leitura da dinâmica entre duas pessoas, dos sentimentos, do vínculo e dos potenciais caminhos da relação.',topics:['Caminho na relação','O que está oculto?','Principal desafio','O que existe entre vocês?','Potencial da relação','Você na relação','Seu sentimento','O que une vocês dois?','Sentimento da pessoa','A pessoa na relação'],positions:[[15,36],[32,23],[50,16],[68,23],[85,36],[15,64],[32,77],[50,84],[68,77],[85,64]]},
 afrodite:{name:'Templo de Afrodite',desc:'Conexão, desejos e futuro amoroso.',intro:'Uma análise da conexão amorosa, incluindo pensamentos, sentimentos, desejos e os possíveis caminhos da relação.',topics:['Seus pensamentos e intenções','Seus sentimentos e emoções','Sua atração física','Pensamentos e intenções da pessoa','Sentimentos e emoções da pessoa','Atração física da pessoa','Futuro da relação','Futuro da relação','Futuro da relação','Problema da relação'],positions:[[18,18],[18,50],[18,82],[82,18],[82,50],[82,82],[38,18],[50,16],[62,18],[50,52]]}
});
export const GENERAL={name:'Tiragem Geral',desc:'Passado, presente e futuro.',topics:['Passado','Presente','Futuro']};
export const isMethod=type=>Object.hasOwn(METHODS,type);
export const normalType=type=>type==='general'||isMethod(type)?type:'classic';
export const readingPrice=(type,count)=>type==='general'?2000:isMethod(type)?4500:500+500*count;
export const readingName=(type,count)=>type==='general'?GENERAL.name:isMethod(type)?METHODS[type].name:count+(count===1?' pergunta':' perguntas');
export function spread(type,mini=false){
 const m=METHODS[type],box=document.createElement('div');box.className='method-spread'+(mini?' mini-spread':'');box.setAttribute('aria-hidden','true');
 m.positions.forEach(([x,y],i)=>{const p=document.createElement('span');p.className='spread-position';p.style.setProperty('--x',x+'%');p.style.setProperty('--y',y+'%');
 if(!mini){const number=document.createElement('small');number.textContent=i+1;p.append(number)}
 const card=document.createElement('i');card.className='spread-card';const sym=document.createElement('span');sym.textContent=['☾','✧','☉'][i%3];card.append(sym);p.append(card);box.append(p)});
 return box;
}
