(() => {
  document.documentElement.classList.add('js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const compare = document.getElementById('compare');
  const range = document.getElementById('c-range');
  const after = document.getElementById('c-after');

  // Comparador antes/después
  const setPos = v => compare.style.setProperty('--pos', v + '%');
  range.addEventListener('input', () => setPos(range.value));

  // Arrastre directo sobre la imagen (además del input, para punteros finos)
  let dragging = false;
  const fromEvent = e => {
    const r = compare.getBoundingClientRect();
    const v = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
    range.value = v; setPos(v);
  };
  compare.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { dragging = true; fromEvent(e); } });
  window.addEventListener('pointermove', e => { if (dragging) fromEvent(e); });
  window.addEventListener('pointerup', () => { dragging = false; });

  // Precarga de variantes y cambio de tapizado
  const swatches = [...document.querySelectorAll('.swatches button')];
  swatches.forEach(b => { const i = new Image(); i.src = `/landing/img/${b.dataset.img}.webp`; });
  swatches.forEach(b => b.addEventListener('click', () => {
    if (b.getAttribute('aria-checked') === 'true') return;
    swatches.forEach(o => o.setAttribute('aria-checked', String(o === b)));
    after.classList.add('fading');
    const src = `/landing/img/${b.dataset.img}.webp`;
    const img = new Image();
    img.onload = () => { after.src = src; after.alt = b.dataset.alt; after.classList.remove('fading'); };
    img.src = src;
  }));
  // Flechas para el grupo de radios
  document.querySelector('.swatches').addEventListener('keydown', e => {
    const i = swatches.findIndex(b => b === document.activeElement);
    if (i < 0 || !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const n = swatches[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + swatches.length) % swatches.length];
    n.focus(); n.click();
  });

  // Borde del menú al hacer scroll
  const nav = document.querySelector('.nav');
  const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 8);
  onScroll(); window.addEventListener('scroll', onScroll, { passive: true });


  // W5: aparición de bloques y contadores
  const counters = el => el.querySelectorAll('.count').forEach(c => {
    const to = +c.dataset.to; if (reduce || !to) return;
    const t0 = performance.now(), dur = 1200;
    const step = t => { const k = Math.min(1, (t - t0) / dur); c.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    c.textContent = '0'; requestAnimationFrame(step);
  });
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in'); counters(e.target); io.unobserve(e.target);
  }), { rootMargin: '0px 0px -10% 0px' });
  document.querySelectorAll('.reveal').forEach(el => reduce ? el.classList.add('in') : io.observe(el));

  // W1 y W2: scroll scrubbing
  const scrubs = [...document.querySelectorAll('[data-scrub]')].map(sec => ({
    sec,
    layers: [...sec.querySelectorAll('.layer')],
    items: [...sec.querySelectorAll('.steps-mini li')],
    bar: sec.querySelector('.scrub-bar'),
    clock: sec.querySelector('.clock'),
    prices: [...sec.querySelectorAll('.steps-mini li[data-price]')].map(li => +li.dataset.price),
    total: sec.querySelector('.scrub-total b'),
    hours: sec.dataset.clock ? sec.dataset.clock.split(',').map(Number) : null,
    last: -1
  }));
  const fmt = h => { const m = Math.round((h % 1) * 60 / 15) * 15; const hh = Math.floor(h) + (m === 60 ? 1 : 0); return String(hh).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  let ticking = false;
  const update = () => {
    ticking = false;
    const vh = innerHeight;
    scrubs.forEach(s => {
      const r = s.sec.getBoundingClientRect();
      if (r.bottom < -vh || r.top > 2 * vh) return;
      const p = Math.max(0, Math.min(1, -r.top / (r.height - vh)));
      const n = s.layers.length;
      // Se detiene un poco en cada imagen: mezcla solo en el 45 % central de cada tramo
      const raw = p * (n - 1), seg = Math.min(n - 2, Math.floor(raw)), f = raw - seg;
      const k = reduce ? (f < .5 ? 0 : 1) : Math.max(0, Math.min(1, (f - .275) / .45));
      const pos = seg + k;
      s.layers.forEach((l, i) => { l.style.opacity = i === 0 ? 1 : Math.max(0, Math.min(1, pos - (i - 1))); });
      const act = Math.round(pos);
      if (act !== s.last) { s.items.forEach((li, i) => li.classList.toggle('on', i === act)); s.last = act; }
      if (s.bar) s.bar.style.setProperty('--p', p.toFixed(3));
      if (s.total && s.prices.length === n) { const v = s.prices[seg] + (s.prices[seg + 1] - s.prices[seg]) * k; s.total.textContent = (Math.round(v / 10) * 10).toLocaleString('es-ES') + ' €'; }
      if (s.clock && s.hours) { const h = s.hours[seg] + (s.hours[seg + 1] - s.hours[seg]) * k; s.clock.textContent = fmt(h); }
    });
  };
  const onScrub = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  if (scrubs.length) { addEventListener('scroll', onScrub, { passive: true }); addEventListener('resize', onScrub); update(); }
  // Las capas se cargan al acercarse a la sección
  const pre = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.querySelectorAll('img[loading=lazy]').forEach(i => i.loading = 'eager'); pre.unobserve(e.target); } }), { rootMargin: '150% 0px' });
  scrubs.forEach(s => pre.observe(s.sec));


  // Idea 1: del render al visor. El salón ocupa la pantalla y, con el scroll, encaja en el visor
  const r2v = document.querySelector('[data-r2v]');
  if (r2v && !reduce) {
    const frame = r2v.querySelector('.r2v-frame'), ren = r2v.querySelector('.r2v-render');
    const t1 = r2v.querySelector('.r2v-t1'), t2 = r2v.querySelector('.r2v-t2');
    const small = matchMedia('(max-width:700px)');
    // Parte de la captura que ocupa la imagen: en ordenador el resto es el panel; en el móvil, toda
    const RW = () => small.matches ? 1 : 1167 / 1600, RAD = () => small.matches ? 26 : 14;
    const cl = v => Math.max(0, Math.min(1, v)), ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    let tick = false;
    const draw = () => {
      tick = false;
      const r = r2v.getBoundingClientRect(), vh = innerHeight, vw = document.documentElement.clientWidth;
      if (r.bottom < 0 || r.top > vh) return;
      const p = cl(-r.top / (r.height - vh)), e = ease(cl((p - .08) / .62));
      const f = frame.getBoundingClientRect(), st = r2v.firstElementChild.getBoundingClientRect();
      const L = f.left - st.left, T = f.top - st.top, W = f.width * RW(), H = f.height;
      ren.style.left = L * e + 'px'; ren.style.top = T * e + 'px';
      ren.style.width = vw + (W - vw) * e + 'px'; ren.style.height = vh + (H - vh) * e + 'px';
      const rad = RAD() * e; ren.style.borderRadius = small.matches ? rad + 'px' : `${rad}px 0 0 ${rad}px`;
      ren.style.setProperty('--scrim', 1 - cl(p / .2));
      ren.style.opacity = 1 - cl((p - .76) / .14);
      frame.style.opacity = cl((p - .3) / .35);
      t1.style.opacity = 1 - cl(p / .18);
      t2.style.opacity = cl((p - .55) / .2);
      t2.style.top = Math.max(80, T - t2.offsetHeight - 24) + 'px';
    };
    const req = () => { if (!tick) { tick = true; requestAnimationFrame(draw); } };
    addEventListener('scroll', req, { passive: true }); addEventListener('resize', req); draw();
  }

  // C1: las pantallas de los mockups son la demo real
  const devices = document.getElementById('devices');
  if (devices) {
    const screens = [...devices.querySelectorAll('.live')];
    const fit = () => screens.forEach(s => {
      const f = s.querySelector('iframe'), w = +s.dataset.w, h = +s.dataset.h, k = s.clientWidth / w;
      f.style.width = w + 'px'; f.style.height = h + 'px'; f.style.transform = `scale(${k})`;
    });
    fit(); addEventListener('resize', fit);
    // Sin la ayuda inicial dentro de los mockups (no toca la de la demo)
    const hideCoach = f => { try { const d = f.contentDocument; if (d && !d.getElementById('lp-nocoach')) { const st = d.createElement('style'); st.id = 'lp-nocoach'; st.textContent = '#coach{display:none!important}'; d.head.appendChild(st); } } catch (e) {} };
    // Se cargan solo al acercarse
    const lo = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      screens.forEach(s => { const f = s.querySelector('iframe'); f.addEventListener('load', () => { s.classList.add('loaded'); hideCoach(f); }, { once: true }); f.src = f.dataset.src; });
      lo.disconnect();
    }), { rootMargin: '600px 0px' });
    lo.observe(devices);
    // Pulsar para usar; pulsar fuera para seguir haciendo scroll
    // Idea 2: la demo del portátil se maneja sola hasta que el visitante la toca
    const auto = devices.querySelector('[data-auto]');
    let stopAuto = () => {};
    if (auto && !reduce) {
      const f = auto.querySelector('iframe'), cur = auto.querySelector('.cursor');
      const KEY = 'iv-sel-olivo';
      let saved = null; try { saved = localStorage.getItem(KEY); } catch (e) {}
      let alive = true, visible = false, touched = false, wake = null;
      const sleep = ms => new Promise(res => setTimeout(res, ms));
      const ready = async () => { while (alive && !visible) await new Promise(res => (wake = res)); return alive; };
      const doc = () => { try { return f.contentDocument; } catch (e) { return null; } };
      const k = () => auto.clientWidth / 1440;
      const move = (x, y) => { cur.style.transform = `translate(${x}px,${y}px)`; };
      const go = async sel => {
        if (!(await ready())) return false;
        const d = doc(), el = d && d.querySelector(sel);
        if (!el) return false;
        const b = el.getBoundingClientRect();
        if (b.width === 0) return false;
        move((b.left + b.width * .5) * k(), (b.top + b.height * .55) * k());
        await sleep(1100); if (!alive) return false;
        cur.classList.remove('tap'); void cur.offsetWidth; cur.classList.add('tap');
        el.click();
        await sleep(1500);
        return alive;
      };
      const reset = () => { const d = doc(); if (!d) return; const t = d.querySelector('[data-ct=looks]'); t && t.click(); const b = d.querySelector('[data-apply=lb]'); b && b.click(); };
      const loop = async () => {
        await sleep(1200);
        while (alive) {
          if (!(await ready())) break;
          reset(); cur.classList.add('on'); move(auto.clientWidth * .55, auto.clientHeight * .5);
          await sleep(1400);
          const ok = await go('[data-apply=ln]') && await go('.btn.pri[data-ct=opts]') && await go('[data-zt=s_sofa]') &&
            await go('[data-o=s_sofa_3]') && await go('.btn.pri[data-ct=budget]');
          await sleep(ok ? 2600 : 800);
          if (!ok && alive) { cur.classList.remove('on'); await sleep(4000); }
        }
      };
      new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible && wake) { wake(); wake = null; } }, { threshold: .55 }).observe(auto);
      f.addEventListener('load', () => { if (doc()) loop(); }, { once: true });
      stopAuto = () => {
        if (!alive) return;
        alive = false; touched = true; cur.classList.remove('on'); if (wake) { wake(); wake = null; }
        reset(); // quien la usa empieza desde la propuesta base
      };
      // Si el visitante no la llegó a usar, deja su selección de la demo como estaba
      addEventListener('pagehide', () => { if (touched) return; try { saved == null ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, saved); } catch (e) {} });
    }
    const deactivate = () => screens.forEach(s => { s.classList.remove('active'); s.querySelector('iframe').tabIndex = -1; });
    screens.forEach(s => s.querySelector('.use').addEventListener('click', ev => {
      ev.stopPropagation();
      if (innerWidth < 700) { location.href = '/demoestudio/demo1'; return; }
      if (s === auto) stopAuto();
      deactivate(); s.classList.add('active');
      const f = s.querySelector('iframe'); f.tabIndex = 0; f.focus();
    }));
    document.addEventListener('click', ev => { if (!devices.contains(ev.target)) deactivate(); });
    addEventListener('keydown', ev => { if (ev.key === 'Escape') deactivate(); });
  }

  document.getElementById('year').textContent = new Date().getFullYear();
})();
