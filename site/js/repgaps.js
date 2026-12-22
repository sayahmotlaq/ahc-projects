// ===== «مطلوب من قسمك لتقرير إنجاز 26»: الأسئلة والأرقام الناقصة الخاصة بالقسم، تُجاب من البطاقة نفسها (في «يومي» وصفحة القسم) =====
import { sb, q, role, session, isAdmin } from './api.js';
import { $, $$, esc, ico, err } from './ui.js';

// تظهر لرئيس القسم في قسمه، ولمدير النظام في أي قسم
export const seesGaps = unit => !!unit && (isAdmin() || (role() === 'head' && session.profile?.unit === unit));

export async function reportGaps(slot, unit) {
  if (!slot) return;
  if (!seesGaps(unit)) { slot.remove(); return; }
  let F = [];
  try { F = await q(sb.from('report_figures').select('*').eq('report', 'holding-2026').eq('unit_code', unit).order('sort')); } catch (e) { slot.remove(); return; }
  const open = F.filter(f => f.status !== 'done');
  if (!open.length) { slot.remove(); return; }
  slot.className = 'pcard gaps rgp';
  slot.innerHTML = `<h2>مطلوب من قسمك لتقرير إنجاز 26 <span class="badge bad" data-n>${open.length}</span><span class="sp"></span><a class="small" href="#/achievements">فتح التقرير ‹</a></h2>
    <p class="muted small" style="margin:-6px 0 10px">اكتب الإجابة واضغط «إرسال»، وتنتقل مباشرة إلى التقرير.</p>
    ${open.map(f => `<div class="rgq" data-id="${f.id}"><b>${esc(f.item)}</b><p>${esc(f.needed)}</p>
      <div class="rga"><textarea rows="2" aria-label="${esc(f.item)}" placeholder="اكتب الإجابة هنا…">${esc(f.value)}</textarea><button class="btn primary sm" type="button">إرسال</button></div></div>`).join('')}`;
  $$('.rgq', slot).forEach(el => {
    const f = open.find(x => x.id == el.dataset.id), ta = $('textarea', el), b = $('button', el);
    b.onclick = async () => {
      const v = ta.value.trim(); if (!v) { ta.focus(); return; }
      b.disabled = true; b.textContent = 'يرسل…';
      try {
        await q(sb.from('report_figures').update({ value: v, status: 'done' }).eq('id', f.id).select().single());
        f.status = 'done'; el.classList.add('ok'); $('.rga', el).innerHTML = `<span class="rgd">${ico('check')} وصلت إجابتك</span><span>${esc(v)}</span>`;
        const left = open.filter(x => x.status !== 'done').length, n = $('[data-n]', slot); n.textContent = left || '✓';
        if (!left) { slot.classList.add('ok'); n.className = 'badge full'; $('p.muted', slot).textContent = 'اكتمل المطلوب من قسمك. شكراً لك.'; }
      } catch (e) { b.disabled = false; b.textContent = 'إرسال'; err(e); }
    };
  });
}
