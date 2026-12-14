/* Native scroll + a bounded rubber-band at the document edges. */
(() => {
  const surface = document.querySelector('.elastic-surface');
  const main = document.querySelector('main');
  const root = document.scrollingElement || document.documentElement;
  if (!surface || !main) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let finger = null, pull = 0, offset = 0, spring = 0;
  const maxPull = () => Math.min(100, Math.max(48, innerHeight * .105));
  const resistance = (distance, cap) => Math.sign(distance) * cap * (1 - Math.exp(-Math.abs(distance) * .45 / cap));
  const edges = () => {
    const top = Math.max(0, root.scrollTop);
    const bottom = Math.max(0, root.scrollHeight - root.clientHeight);
    return {top: top <= 2, bottom: top >= bottom - 2};
  };
  function draw(value) {
    offset = value;
    if (Math.abs(value) < .05) {
      surface.style.removeProperty('--elastic-y');
      surface.classList.remove('is-elastic');
    } else {
      surface.classList.add('is-elastic');
      surface.style.setProperty('--elastic-y', value.toFixed(2) + 'px');
    }
  }
  function stopSpring() { if (spring) cancelAnimationFrame(spring); spring = 0; }
  function clear() { stopSpring(); finger = null; pull = 0; draw(0); }
  function release() {
    finger = null; pull = 0; stopSpring();
    if (reduced.matches || Math.abs(offset) < .5) { draw(0); return; }
    const start = offset;
    let t0 = null;
    // Critically damped spring: no sudden stop, no repeated wobble.
    function tick(now) {
      if (t0 === null) t0 = now;
      const t = (now - t0) / 1000;
      const w = 18;
      const y = start * (1 + w * t) * Math.exp(-w * t);
      if (Math.abs(y) < .2 || t > .65) { spring = 0; draw(0); return; }
      draw(y); spring = requestAnimationFrame(tick);
    }
    spring = requestAnimationFrame(tick);
  }
  function blocked(target) {
    return reduced.matches || !!document.querySelector('#siteMenu:not([hidden])')
      || !!(target instanceof Element && target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),.nav,.menu-shade'))
      || (window.visualViewport && Math.abs(window.visualViewport.scale - 1) > .02);
  }
  document.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || blocked(e.target)) { clear(); return; }
    stopSpring(); draw(0); pull = 0;
    const t = e.touches[0];
    finger = {id:t.identifier,x:t.clientX,y:t.clientY,last:t.clientY,axis:null};
  }, {passive:true});
  document.addEventListener('touchmove', e => {
    if (!finger) return;
    if (e.touches.length !== 1 || blocked(e.target)) { release(); return; }
    const t = e.touches[0];
    if (t.identifier !== finger.id) { release(); return; }
    const dy = t.clientY - finger.last;
    finger.last = t.clientY;
    if (!finger.axis) {
      const dx = Math.abs(t.clientX - finger.x), dist = Math.abs(t.clientY - finger.y);
      if (Math.max(dx,dist) < 5) return;
      finger.axis = dist > dx * 1.15 ? 'y' : 'x';
    }
    if (finger.axis !== 'y') return;
    const edge = edges();
    if (pull) {
      // Reverse the pull before returning control to normal scrolling.
      const next = pull + dy;
      if (next * pull <= 0 || (pull > 0 && !edge.top) || (pull < 0 && !edge.bottom)) {
        pull = 0; draw(0); return;
      }
      pull = next;
    } else if ((edge.top && dy > 0) || (edge.bottom && dy < 0)) {
      pull = dy;
    } else { return; }
    if (e.cancelable) e.preventDefault();
    // Still provide the visual effect if the browser already owns a native scroll.
    draw(resistance(pull, maxPull()));
  }, {passive:false});
  document.addEventListener('touchend', release, {passive:true});
  document.addEventListener('touchcancel', release, {passive:true});
  window.addEventListener('scroll', () => {
    if (!pull) return;
    const edge = edges();
    if ((pull > 0 && !edge.top) || (pull < 0 && !edge.bottom)) {pull = 0;draw(0);}
  }, {passive:true});
  window.addEventListener('resize', clear, {passive:true});
  window.addEventListener('pagehide', clear);
  document.addEventListener('visibilitychange', () => {if(document.hidden) clear();});
  document.addEventListener('click', e => {
    if (e.target instanceof Element && e.target.closest('[data-go],#menuToggle,#pageBack,#hire,#choosePlan,#editQuestions,#sendOrder')) clear();
  }, true);
})();
