// ===== رمز QR لكل غرفة/موقع وأصل: يُلصق في المكان، ومسحه يفتح «بلاغ على هذا الموقع/الأصل» مباشرة (R-16) =====
import qrcode from '../vendor/qrcode-1.4.4.js';
import { sb, q } from './api.js';
import { $, $$, esc, ico, toast, err } from './ui.js';

const base = () => location.origin + location.pathname.replace(/[^/]*$/, '');
export const qrUrl = (kind, id) => `${base()}#/qr?${kind === 'asset' ? 'a' : 'l'}=${id}`;
export function qrSvg(text, cell = 4) { const qr = qrcode(0, 'M'); qr.addData(text); qr.make(); return qr.createSvgTag({ cellSize: cell, margin: 2, scalable: true }); }

// ملصقات للطباعة: items = [{ kind:'loc'|'asset', id, code, name, sub }]
export function printLabels(items, title = 'ملصقات QR') {
  if (!items.length) return toast('لا عناصر للطباعة', 'bad');
  const w = window.open('', '_blank'); if (!w) return toast('اسمح بالنوافذ المنبثقة للطباعة', 'bad');
  const lab = it => `<div class="lb"><div class="q">${qrSvg(qrUrl(it.kind, it.id))}</div><div class="t"><img src="${base()}assets/logo.png" alt=""><b dir="ltr">${esc(it.code)}</b><span>${esc(it.name || '')}</span><small>${esc(it.sub || '')}</small><em>امسح الرمز للإبلاغ عن عطل أو طلب خدمة</em></div></div>`;
  w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(title)}</title><link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;800&display=swap" rel="stylesheet">
  <style>@page{size:A4;margin:10mm}*{box-sizing:border-box}body{font-family:Tajawal,sans-serif;margin:0;color:#123B5C}.bar{padding:10px;text-align:center;font-size:13px;color:#555}.bar button{font:inherit;padding:8px 16px;border-radius:8px;border:0;background:#123B5C;color:#fff;cursor:pointer}
  .g{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm}.lb{border:1.2px solid #123B5C;border-radius:3mm;padding:3mm;display:flex;gap:3mm;align-items:center;break-inside:avoid;height:38mm}
  .q{width:30mm;flex:none}.q svg{width:100%;height:auto;display:block}.t{display:flex;flex-direction:column;min-width:0;gap:.5mm}.t img{height:6mm;width:auto;align-self:flex-start}.t b{font-size:13pt;font-weight:800}.t span{font-size:9pt;font-weight:700;line-height:1.25}.t small{font-size:7.5pt;color:#555}.t em{font-style:normal;font-size:7pt;color:#27A8DF;font-weight:700;margin-top:1mm}
  @media print{.bar{display:none}}</style></head><body><div class="bar">${items.length} ملصقاً — اطبعها على ورق ملصقات A4 أو عادي <button onclick="print()">طباعة</button></div><div class="g">${items.map(lab).join('')}</div></body></html>`);
  w.document.close();
}

// صفحة المسح #/qr?l=ID أو ?a=ID
export async function mountQR(root, params) {
  const M = await import('./ops.js'); await M.loadOps(); const { newItem, openItem, isOpen } = M, O = M.O;
  const lid = +params.get('l') || 0, aid = +params.get('a') || 0;
  let loc = null, ast = null;
  try {
    if (aid) { const { data } = await sb.rpc('qr_asset', { p_id: aid }); ast = data || null; }
    const L = lid || ast?.location_id; if (L) loc = await q(sb.from('fac_locations').select('*').eq('id', L).maybeSingle()).catch(() => null);
  } catch (e) { }
  if (!loc && !ast) { root.innerHTML = '<div class="empty-boq">الرمز غير صالح أو لا تملك صلاحية عرضه.</div>'; return; }
  const fid = ast?.facility_id || loc?.facility_id, fac = (await q(sb.from('facilities').select('id,name').eq('id', fid).maybeSingle()).catch(() => null))?.name || '';
  const open = (O.items || []).filter(i => (ast && i.asset_id === ast.id) || (!ast && loc && i.location_id === loc.id)).filter(isOpen);
  const where = [loc?.building, loc?.floor].filter(Boolean).join(' · ');
  root.innerHTML = `<div class="qr-pg"><div class="qr-card"><span class="qr-ic">${ico(ast ? 'tag' : 'pin')}</span>
      <div><small>${ast ? 'أصل' : 'موقع'} · ${esc(fac)}</small><h1>${esc(ast ? ast.name : loc.name || loc.code)}</h1><p class="muted"><b dir="ltr">${esc(ast ? ast.code : loc.code)}</b>${loc && ast ? ' · ' + esc(loc.code + ' ' + (loc.name || '')) : ''}${where ? ' · ' + esc(where) : ''}</p>
      ${loc && loc.status !== 'operational' ? `<p class="badge warn">الموقع حالياً: ${esc(loc.status_note || loc.status)}</p>` : ''}${ast && ast.status && ast.status !== 'in_service' ? `<p class="badge warn">الأصل حالياً: ${esc(ast.status === 'down' ? 'متعطل' : ast.status)}</p>` : ''}</div></div>
    <button class="btn primary qr-go" id="qrNew">${ico('wrench')} ${ast ? 'بلاغ عن هذا الأصل' : 'بلاغ أو طلب على هذا الموقع'}</button>
    ${open.length ? `<div class="pcard"><h3 class="sub-h">بلاغات مفتوحة هنا (${open.length})</h3>${open.slice(0, 8).map(i => `<button type="button" class="qr-it" data-oi="${i.id}"><b dir="ltr">${esc(i.ref || '')}</b> ${esc(i.title || '')}</button>`).join('')}<p class="muted small">تأكد أن العطل غير مُبلّغ عنه قبل رفع بلاغ جديد.</p></div>` : '<p class="muted small center">لا بلاغات مفتوحة على هذا ' + (ast ? 'الأصل' : 'الموقع') + '.</p>'}</div>`;
  $$('[data-oi]', root).forEach(b => b.onclick = () => openItem(+b.dataset.oi));
  $('#qrNew', root).onclick = () => newItem({ facility_id: fid, location_id: loc?.id || null, location: loc ? [loc.code, loc.name].filter(Boolean).join(' — ') : '', asset_id: ast?.id || null, asset: ast?.code || '' }, () => { location.hash = '#/ops/mine'; });
}
