const{chromium}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});try{
for(const width of[390,1280]){
 const p=await b.newPage({viewport:{width,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('https://**/*',r=>r.abort());await p.goto(base);await p.click('#hire');await p.waitForSelector('.plan-indicator:visible');
 const marker=p.locator('.plan-indicator'),axis=width<960?'y':'x';
 const aligned=async count=>{await p.waitForFunction(()=>!document.querySelector('.plan-indicator').getAnimations().length);const a=await marker.boundingBox(),c=await p.locator('[data-count="'+count+'"]').boundingBox();for(const k of['x','y','width','height'])assert.ok(Math.abs(a[k]-c[k])<1,`Indicator aligns ${k} at ${width}`)};
 await aligned(1);const start=await marker.boundingBox(),dest=await p.locator('[data-count="3"]').boundingBox();await p.evaluate(()=>document.querySelector('[data-count="3"]').click());await p.waitForTimeout(90);const middle=await marker.boundingBox();assert.ok(middle[axis]>start[axis]+1&&middle[axis]<dest[axis]-1,'Selection must slide through intermediate positions');await aligned(3);assert.match(await p.locator('#planTotal').textContent(),/20,00/);
 // Reverse while moving; the next transition must begin at its current visible position.
 await p.evaluate(()=>document.querySelector('[data-count="1"]').click());await p.waitForTimeout(60);const interrupted=await marker.boundingBox();await p.evaluate(()=>document.querySelector('[data-count="3"]').click());const reversed=await marker.boundingBox();assert.ok(Math.abs(interrupted[axis]-reversed[axis])<35,'Rapid taps must not snap to the last destination');await aligned(3);
 await p.locator('[data-count="2"]').focus();await p.keyboard.press('Space');await aligned(2);assert.match(await p.locator('#planTotal').textContent(),/15,00/);
 await p.setViewportSize({width:width===390?1280:390,height:900});await p.waitForTimeout(100);await aligned(2);
 await p.emulateMedia({reducedMotion:'reduce'});await p.evaluate(()=>document.querySelector('[data-count="1"]').click());await aligned(1);assert.equal(await marker.evaluate(e=>e.getAnimations().length),0);assert.match(await p.locator('#planTotal').textContent(),/10,00/);
 assert.deepEqual(errors,[]);console.log('PASS selection '+width+': actual intermediate positions, interrupted reversal, final alignment, keyboard, resize, reduced motion and prices');await p.close();
}}finally{await b.close()}})().catch(e=>{console.error(e.message);process.exit(1)});
