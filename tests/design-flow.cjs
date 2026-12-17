// Visual and interaction regression with intercepted APIs. Never creates real accounts or payments.
const{chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const root=process.env.TEST_URL||'http://127.0.0.1:3000';fs.mkdirSync('review',{recursive:true});
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});try{
for(const width of [320,390,768,1280,1920]){
 const p=await browser.newPage({viewport:{width,height:width>=960?900:844},reducedMotion:'reduce'}),errors=[],missing=[],calls=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.url().startsWith(root)&&r.status()>=400)missing.push(r.url())});
 let paid=false,paymentFailure=true, rows=[{id:'reading-sample-1',question_count:1,price_cents:1000,questions:['Pergunta de exemplo'],answers:['Resposta de exemplo para conferir a apresentação.'],created_at:'2026-11-18T12:00:00Z'},{id:'reading-sample-2',question_count:2,price_cents:1500,questions:['Exemplo um','Exemplo dois'],answers:null,created_at:'2026-11-17T12:00:00Z'}];
 await p.route('https://**/*',async r=>{
  if(!r.request().url().includes('/functions/v1/'))return r.abort();
  const req=r.request().postDataJSON();calls.push(req);let data={},status=200;
  if(r.request().url().includes('tai-payment')){
   if(req.action==='list')data={rows:[]};
   if(req.action==='create'){
    if(paymentFailure){paymentFailure=false;data={error:'Falha simulada no pagamento. Tente novamente.'};status=500}
    else{paid=true;data={id:'payment-sample',paid:true,used:false,count:3}}
   }
   if(req.action==='submit'){assert.equal(paid,true);assert.equal(req.payload.questions.length,3);rows.push({id:'reading-new',questions:req.payload.questions,answers:null,question_count:3,price_cents:2000,created_at:'2026-11-18T13:00:00Z'});data={ok:true}}
   if(req.action==='status')data={id:'payment-sample',paid,used:false,count:3};
  }else{
   if(req.action==='login')data={token:'sample-session'};
   if(req.action==='me')data={id:'sample-user',name:'Cliente de exemplo',email:'cliente@example.com'};
   if(req.action==='list')data={rows};
  }
  return r.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 });
 await p.goto(root);await p.waitForFunction(()=>document.querySelectorAll('.plan').length===3);
 const noOverflow=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'No horizontal overflow at '+width);
 await noOverflow();assert.ok(await p.locator('.hero-image img').evaluate(i=>i.complete&&i.naturalWidth>0));
 const cta=await p.locator('#hire').boundingBox();assert.ok(cta.y+cta.height<844,'Main action fits the first screen');
 if([390,1280].includes(width))await p.screenshot({path:'review/home-'+width+'.png',fullPage:true});
 await p.click('#hire');assert.equal(await p.locator('#plansPage').isVisible(),true);
 for(const[count,price]of[[1,'10,00'],[2,'15,00'],[3,'20,00']]){await p.click('[data-count="'+count+'"]');assert.equal(await p.locator('[data-count="'+count+'"]').getAttribute('aria-pressed'),'true');assert.ok((await p.locator('#planTotal').textContent()).includes(price))}
 await noOverflow();if([390,1280].includes(width))await p.screenshot({path:'review/plans-'+width+'.png',fullPage:true});
 await p.click('#choosePlan');assert.equal(await p.locator('#phoneForm').isVisible(),true);
 await p.click('#showForgot');assert.equal(await p.locator('#forgotForm').isVisible(),true);await p.click('#forgotForm .backLogin');await p.click('#showRegister');assert.equal(await p.locator('#emailForm').isVisible(),true);await p.click('#emailForm .backLogin');
 await p.fill('#loginEmail','cliente@example.com');await p.fill('#loginPassword','sample-password');
 if([390,1280].includes(width))await p.screenshot({path:'review/login-'+width+'.png',fullPage:true});
 await p.click('#phoneForm .primary');await p.waitForSelector('#paymentPanel:visible');
 await p.click('#payButton');await p.waitForFunction(()=>document.querySelector('#paymentStatus').textContent.includes('Falha simulada'));assert.equal(await p.locator('#payButton').isEnabled(),true);
 await p.click('#payButton');await p.waitForSelector('#orderQuestions:visible');assert.equal(await p.locator('#questions textarea').count(),3);
 for(let i=1;i<=3;i++)await p.fill('#q'+i,'Pergunta de exemplo '+i);
 assert.ok(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('tai17Draft:'))));
 await noOverflow();if([390,1280].includes(width))await p.screenshot({path:'review/questions-'+width+'.png',fullPage:true});
 await p.click('#orderForm .primary');assert.equal(await p.locator('#orderConfirm').isVisible(),true);await p.click('#editQuestions');assert.equal(await p.locator('#q1').inputValue(),'Pergunta de exemplo 1');await p.click('#orderForm .primary');await p.click('#sendOrder');await p.waitForSelector('#history:visible');await p.waitForFunction(()=>document.querySelectorAll('#all details').length===3);
 await p.click('[data-filter="done"]');assert.equal(await p.locator('#all details').count(),1);await p.click('#all summary');assert.ok(await p.locator('#all .answer').isVisible());await p.click('[data-filter="pending"]');assert.equal(await p.locator('#all details').count(),2);await p.click('[data-filter="all"]');
 if([390,1280].includes(width))await p.screenshot({path:'review/history-'+width+'.png',fullPage:true});
 await p.click('#bottomNav [data-go="profile"]');assert.equal(await p.locator('#profile').isVisible(),true);await noOverflow();await p.click('#profilePassword');assert.equal(await p.locator('#forgotForm').isVisible(),true);await p.click('#authBack');assert.equal(await p.locator('#home').isVisible(),true);
 // No View Transitions API: the original action must still open plans immediately.
 await p.evaluate(()=>Object.defineProperty(document,'startViewTransition',{value:undefined,configurable:true}));await p.click('#hire');assert.equal(await p.locator('#plansPage').isVisible(),true);
 assert.equal(calls.filter(x=>x.action==='submit').length,1);assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);
 console.log('PASS '+width+': hero, all plan totals, auth screens, retry after simulated payment failure, paid questions, draft, review/edit/send, history filters, profile, no View Transitions, no overflow or broken assets');await p.close();
}
// Keyboard and no-JavaScript rendering are independent accessibility checks.
const k=await browser.newPage({viewport:{width:1280,height:800}});await k.goto(root);await k.keyboard.press('Tab');assert.ok(await k.evaluate(()=>document.activeElement.matches(':focus-visible')));await k.close();
const c=await browser.newContext({javaScriptEnabled:false});const nojs=await c.newPage();await nojs.goto(root);assert.equal(await nojs.locator('h1').isVisible(),true);assert.equal(await nojs.locator('.noscript-note').isVisible(),true);await c.close();console.log('PASS keyboard focus and no-JavaScript content');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
