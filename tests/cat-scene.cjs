const{chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';fs.mkdirSync('review/cat',{recursive:true});
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});try{
 for(const width of[390,1280]){
  const p=await browser.newPage({viewport:{width,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('https://**/*',r=>r.abort());
  await p.clock.install({time:new Date('2026-11-18T12:00:00Z')});await p.clock.pauseAt(new Date('2026-11-18T12:00:01Z'));await p.goto(base);await p.waitForSelector('.cat-canvas');
  const sample=()=>p.evaluate(()=>{const c=document.querySelector('.cat-canvas'),ctx=c.getContext('2d');return {scene:Array.from(ctx.getImageData(20,30,40,70).data),chest:Array.from(ctx.getImageData(198,195,35,40).data),eyes:Array.from(ctx.getImageData(150,130,95,47).data)}});
  const initial=await sample();await p.clock.runFor(1500);const breathing=await sample();assert.deepEqual(initial.scene,breathing.scene,'Moon and background must remain stationary');assert.notDeepEqual(initial.chest,breathing.chest,'Cat chest must breathe');
  await p.clock.runFor(2010);const blink=await sample();assert.notDeepEqual(breathing.eyes,blink.eyes,'Eyes react during blink');await p.locator('.hero-image').screenshot({path:'review/cat/blink-'+width+'.png'});
  // Verify iris highlights substantially diminish when the eyelids close, not just a moving photo.
  const brightness=a=>{let n=0;for(let i=0;i<a.length;i+=4)if(a[i+2]>60&&a[i]>45)n++;return n};assert.ok(brightness(blink.eyes)<brightness(initial.eyes)*.9,'Closed eyelids must cover violet irises');
  await p.clock.runFor(600);await p.locator('.hero-image').screenshot({path:'review/cat/open-'+width+'.png'});
  await p.click('.cat-motion');assert.equal(await p.locator('.cat-motion').getAttribute('aria-pressed'),'true');const paused=await sample();await p.clock.runFor(1500);assert.ok(JSON.stringify(await sample())===JSON.stringify(paused),'Pause freezes all animation');await p.click('.cat-motion');await p.clock.runFor(500);assert.notDeepEqual((await sample()).chest,paused.chest);
  await p.emulateMedia({reducedMotion:'reduce'});await p.clock.runFor(100);const reduced=await sample();await p.clock.runFor(1200);assert.ok(JSON.stringify(await sample())===JSON.stringify(reduced),'Reduced motion must keep the picture static');assert.equal(await p.locator('.cat-motion').isVisible(),false);
  await p.screenshot({path:'review/cat/page-'+width+'.png'});await p.click('#hire');await p.waitForSelector('#plansPage:visible');assert.deepEqual(errors,[]);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await p.close();console.log('PASS cat '+width+': breathing isolated from background, actual eyelid closure, pause/resume, reduced motion, responsive layout, navigation');
 }
 // If the extra art fails, the original picture and CTA remain usable.
 const p=await browser.newPage();await p.route('**/tai-blink.webp',r=>r.abort());await p.goto(base);await p.waitForFunction(()=>document.querySelector('.hero-image img').complete);assert.equal(await p.locator('.cat-canvas').count(),0);assert.equal(await p.locator('.hero-image img').isVisible(),true);await p.click('#hire');await p.waitForSelector('#plansPage:visible');await p.close();console.log('PASS image fallback');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
