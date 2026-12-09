// ===== جولة تعريفية خطوة بخطوة: تظلل العنصر الحقيقي في الواجهة وتشرحه، وتنتقل بين الصفحات عند الحاجة =====
// الخطوة: { route?: '#/inbox', sel?: '.x', alt?: '.y' (للجوال أو عند غياب الأول), title, text }
import { esc } from './ui.js';

const vis = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden'; };
const find = st => { for (const s of [st.sel, st.alt].filter(Boolean)) { const el = [...document.querySelectorAll(s)].find(vis); if (el) return el; } return null; };
const wait = async (st, ms = 4000) => { const t0 = Date.now(); for (;;) { const el = find(st); if (el || !(st.sel || st.alt) || Date.now() - t0 > ms) return el; await new Promise(r => setTimeout(r, 120)); } };

export function runTour(steps, { key = '', onEnd } = {}) {
  if (document.querySelector('.tr-wrap')) return;
  let i = 0, el = null, alive = true;
  const wrap = document.createElement('div'); wrap.className = 'tr-wrap'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true');
  wrap.innerHTML = `<div class="tr-block"></div><div class="tr-spot"></div><div class="tr-card"><div class="tr-h"><span class="tr-n"></span><button type="button" class="tr-x" aria-label="إغلاق الجولة">✕</button></div><h3></h3><p></p><div class="tr-dots"></div><div class="tr-b"><button type="button" class="btn sm" data-p>السابق</button><span class="sp"></span><button type="button" class="btn sm ghost" data-s>تخطَّ الجولة</button><button type="button" class="btn sm primary" data-n>التالي</button></div></div>`;
  document.body.appendChild(wrap);
  const spot = wrap.querySelector('.tr-spot'), card = wrap.querySelector('.tr-card');
  const place = () => {
    if (!alive) return; const mob = innerWidth <= 700;
    if (!el) { spot.style.cssText = 'opacity:0'; card.className = 'tr-card center'; card.style.cssText = ''; return; }
    const r = el.getBoundingClientRect(), pad = 6;
    spot.style.cssText = `top:${r.top - pad}px;left:${r.left - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px;opacity:1`;
    card.className = 'tr-card' + (mob ? ' tr-sheet' : ''); if (mob) { card.style.cssText = r.top > innerHeight * .55 ? 'top:12px;bottom:auto' : ''; return; }
    const cw = Math.min(360, innerWidth - 24), ch = card.offsetHeight || 200;
    let top = r.bottom + 14; if (top + ch > innerHeight - 10) top = Math.max(10, r.top - ch - 14);
    let left = r.left + r.width / 2 - cw / 2; left = Math.max(12, Math.min(left, innerWidth - cw - 12));
    card.style.cssText = `top:${top}px;left:${left}px;width:${cw}px`;
  };
  const show = async () => {
    const st = steps[i]; card.style.visibility = 'hidden';
    if (st.route && location.hash !== st.route) { location.hash = st.route; await new Promise(r => setTimeout(r, 350)); }
    el = await wait(st); if (!alive) return;
    if (el) { el.scrollIntoView({ block: 'center', behavior: 'instant' in document.documentElement.style ? 'instant' : 'auto' }); await new Promise(r => setTimeout(r, 60)); }
    card.querySelector('.tr-n').textContent = `${i + 1} / ${steps.length}`;
    card.querySelector('h3').textContent = st.title; card.querySelector('p').innerHTML = esc(st.text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
    card.querySelector('.tr-dots').innerHTML = steps.map((_, k) => `<i class="${k === i ? 'on' : k < i ? 'd' : ''}"></i>`).join('');
    card.querySelector('[data-p]').hidden = i === 0; card.querySelector('[data-n]').textContent = i === steps.length - 1 ? 'ابدأ العمل ✓' : 'التالي';
    card.querySelector('[data-s]').hidden = i === steps.length - 1;
    place(); card.style.visibility = ''; card.querySelector('[data-n]').focus({ preventScroll: true });
  };
  const end = done => { alive = false; removeEventListener('resize', place); removeEventListener('scroll', place, true); removeEventListener('keydown', key2); wrap.remove();
    if (key) { try { localStorage.setItem(key, done ? 'done' : 'skipped'); } catch (e) { } } onEnd && onEnd(done); };
  const key2 = e => { if (e.key === 'Escape') end(false); else if (e.key === 'ArrowLeft') next(); else if (e.key === 'ArrowRight' && i) { i--; show(); } };
  const next = () => { if (i < steps.length - 1) { i++; show(); } else end(true); };
  card.querySelector('[data-n]').onclick = next;
  card.querySelector('[data-p]').onclick = () => { if (i) { i--; show(); } };
  card.querySelector('[data-s]').onclick = () => end(false);
  card.querySelector('.tr-x').onclick = () => end(false);
  addEventListener('resize', place); addEventListener('scroll', place, true); addEventListener('keydown', key2);
  show();
}
export const tourDone = key => { try { return !!localStorage.getItem(key); } catch (e) { return true; } };
