(() => {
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

  document.getElementById('year').textContent = new Date().getFullYear();
})();
