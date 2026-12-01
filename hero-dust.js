(() => {
  const canvas = document.getElementById('heroDust');
  const hero = canvas.parentElement;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0, height = 0, grains = [];
  let centerX = 0, centerY = 0, pointer = null;
  let visible = false, frame = 0, lastPaint = 0, time = 0;

  function resize() {
    width = hero.clientWidth;
    height = hero.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#555555';
    centerX = width / 2;
    centerY = height / 2;

    // Persistent grain positions. A deterministic scatter also keeps resizes stable.
    let seed = 41723;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const spacing = Math.max(16, height * .034, Math.sqrt(width * height / 2600));
    grains = [];
    for (let y = -spacing; y < height + spacing; y += spacing) {
      for (let x = -spacing; x < width + spacing; x += spacing) {
        grains.push({
          x: x + random() * spacing, y: y + random() * spacing,
          weight: random(),
        });
      }
    }
    sync();
  }

  function paint(dt) {
    time += dt;
    const t = time;
    const homeX = width / 2, homeY = height / 2;
    const drift = pointer ? .038 : .105;
    const targetX = homeX + (pointer ? .875 * (pointer.x - homeX) : 0)
      + drift * height * (Math.sin(t * .48) + .35 * Math.sin(t * .81));
    const targetY = homeY + (pointer ? .875 * (pointer.y - homeY) : 0)
      + drift * height * (.8 * Math.sin(t * .37 + .7) + .3 * Math.sin(t * .75));
    const follow = 1 - Math.exp(-dt / (pointer ? .82 : 1.6));
    centerX += (targetX - centerX) * follow;
    centerY += (targetY - centerY) * follow;

    const crest = .39 + .066 * Math.sin(t * .85) + .044 * Math.cos(t * 2.55);
    ctx.clearRect(0, 0, width, height);
    for (const grain of grains) {
      const u = grain.x / height, v = grain.y / height;
      // Neighbours share the same slow currents, with a little fine-scale variation.
      const flowX = .012 * Math.sin(5 * v + 2 * u + t * .64) + .003 * Math.sin(19 * u - t * .8);
      const flowY = .012 * Math.cos(4 * u - 3 * v + t * .56) + .003 * Math.cos(21 * v + t * .73);
      const dx = (grain.x - centerX) / height + flowX, dy = (grain.y - centerY) / height + flowY;
      const distance = Math.hypot(dx, dy);
      const offset = distance - crest;
      const band = offset / (offset < 0 ? .15 : .09);
      const envelope = Math.exp(-band * band);
      const core = Math.exp(-((offset / .031) ** 2));
      const outward = height * .039 * core / Math.max(distance, .001);
      const x = grain.x + flowX * height + dx * outward;
      const y = grain.y + flowY * height + dy * outward;
      const size = .44 + .34 * grain.weight + envelope * (.30 + .50 * grain.weight) + .73 * core;
      ctx.globalAlpha = (.25 + .50 * envelope + .19 * core) * (.71 + .29 * grain.weight);
      ctx.beginPath();
      ctx.arc(x, y, size / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function tick(now) {
    const elapsed = now - lastPaint;
    if (elapsed >= 31) {
      paint(Math.min(elapsed / 1000, .1));
      lastPaint = now;
    }
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(frame);
    if (!visible || document.hidden || !height) return;
    lastPaint = performance.now();
    paint(0);
    if (!reducedMotion.matches) frame = requestAnimationFrame(tick);
  }

  hero.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
    const bounds = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }, { passive: true });
  hero.addEventListener('pointerleave', () => { pointer = null; });
  new ResizeObserver(resize).observe(hero);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) pointer = null;
    sync();
  }).observe(hero);
  document.addEventListener('visibilitychange', sync);
  reducedMotion.addEventListener('change', () => { pointer = null; sync(); });
})();
