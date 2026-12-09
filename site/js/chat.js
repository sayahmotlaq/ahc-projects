// ===== «المحادثة»: شات واحد للقسم + خاص، وسم المشروع (#)، المنشن (@)، عدسات (الكل، يخصني، قرارات، بلا رد)،
// تحويل الرسالة لعمل (مهمة، سلة، تحدٍّ، قرار)، وسجل قرارات لكل مشروع. لحظي عبر Supabase Realtime =====
import { sb, q, session, role, isAdmin, today } from './api.js';
import { $, $$, esc, ico, toast, err, modal, field, inp, sel, formData, confirm, dateAr, afterModal } from './ui.js';

export const CHAT_ROLES = ['admin', 'engineer', 'clerk', 'finance'];
export const canChat = () => CHAT_ROLES.includes(role());
const ME = () => session.user.id;
const dmRoom = (a, b) => 'dm:' + [a, b].sort().join(':');
const other = r => r.split(':').slice(1).find(x => x !== ME());
let CH = null, onHash = null;
export function stopChat() { if (CH) { try { sb.removeChannel(CH); } catch (e) { } CH = null; } if (onHash) { removeEventListener('hashchange', onHash); onHash = null; } }

// عدّاد غير المقروء (الشريط العلوي)
// شارة غير المقروء لحظياً في كل الصفحات
let BADGE = null;
export function startChatBadge() { if (!canChat() || BADGE) return; chatUnread();
  BADGE = sb.channel('chat-badge-' + ME()).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, p => { if (p.new?.author !== ME() && !location.hash.startsWith('#/chat')) chatUnread(); }).subscribe(); }
export async function chatUnread() {
  if (!canChat()) return 0;
  try {
    const [{ data: R }, { data: M }] = await Promise.all([sb.from('chat_reads').select('room,last_id'), sb.from('chat_messages').select('id,room,author,project_id').neq('author', ME()).eq('deleted', false).order('id', { ascending: false }).limit(300)]);
    const last = Object.fromEntries((R || []).map(r => [r.room, r.last_id])); let n = 0;
    (M || []).forEach(m => { if (m.id > Math.max(last[m.room] || 0, m.room === 'team' && m.project_id ? last['team#' + m.project_id] || 0 : 0)) n++; });
    const { setCounts } = await import('./app.js'); setCounts({ chat: n > 99 ? '99+' : n }); return n;
  } catch (e) { return 0; }
}
const markRead = async (room, id) => { if (!id) return; try { await sb.from('chat_reads').upsert({ user_id: ME(), room, last_id: id }); } catch (e) { } chatUnread(); };
// قراءة مشروع داخل محادثة القسم تُحفظ بمفتاح team#<المشروع>
const markReadMany = async rows => { if (!rows.length) return; try { await sb.from('chat_reads').upsert(rows.map(([room, id]) => ({ user_id: ME(), room, last_id: id }))); } catch (e) { } chatUnread(); };

// تواريخ من الكلام: بكرة/غداً، بعد بكرة، أيام الأسبوع، الأسبوع الجاي
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
function dueFrom(t) {
  const d = new Date(today() + 'T12:00:00'), add = n => { d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  t = String(t || '').replace(/[إأآ]/g, 'ا');
  if (/بعد بكر[هة]/.test(t)) return add(2);
  if (/بكر[هة]|غدا|غداً/.test(t)) return add(1);
  if (/الاسبوع (الجاي|القادم)/.test(t)) return add(7);
  for (let k = 0; k < 7; k++) if (t.includes(DAYS[k].replace(/[إأآ]/g, 'ا'))) { let diff = (k - d.getDay() + 7) % 7; if (!diff) diff = 7; return add(diff); }
  return '';
}

export async function mountChat(root, params) {
  stopChat();
  if (!canChat()) { root.innerHTML = '<div class="empty-boq">المحادثة لفريق الإدارة.</div>'; return; }
  const [{ data: pr }, { data: pj }] = await Promise.all([sb.from('profiles').select('id,full_name,role').in('role', CHAT_ROLES).order('full_name'), sb.from('projects').select('id,name,engineer_id,stage').eq('archived', false).order('name')]);
  const PEOPLE = (pr || []).filter(p => p.full_name), N = Object.fromEntries(PEOPLE.map(p => [p.id, p.full_name])), PJ = pj || [], PN = Object.fromEntries(PJ.map(p => [p.id, p.name]));
  const MINE = new Set(PJ.filter(p => p.engineer_id === ME()).map(p => p.id));
  let room = params.get('r') || 'team', lens = params.get('l') || 'all', prj = params.get('p') || '', msgs = [], dms = [], reads = {}, urls = {}, bar = [];
  if (prj && prj !== 'mine' && !PN[prj]) prj = '';
  if (prj === 'mine' && !MINE.size) prj = '';
  const S = { text: '', mentions: new Map(), project: prj && prj !== 'mine' ? prj : '', files: [], reply: null, pop: null };
  const inView = r => !prj || (prj === 'mine' ? MINE.has(r.project_id) : r.project_id === prj);
  const short = s => { s = String(s || '').replace(/^(مشروع|تطوير|إنشاء|توريد وتركيب)\s+/, ''); return s.length > 26 ? s.slice(0, 25) + '…' : s; };
  const focusMsg = +params.get('m') || 0;
  if (focusMsg) { try { const m = await q(sb.from('chat_messages').select('room').eq('id', focusMsg).maybeSingle()); if (m) room = m.room; } catch (e) { } }

  const loadRooms = async () => {
    const [{ data: R }, { data: D }] = await Promise.all([sb.from('chat_reads').select('room,last_id'), sb.from('chat_messages').select('id,room,author,body,created_at').like('room', 'dm:%').order('id', { ascending: false }).limit(400)]);
    reads = Object.fromEntries((R || []).map(r => [r.room, r.last_id]));
    const by = {}; (D || []).forEach(m => { if (!by[m.room]) by[m.room] = { room: m.room, last: m, unread: 0 }; if (m.author !== ME() && m.id > (reads[m.room] || 0)) by[m.room].unread++; });
    dms = Object.values(by).sort((a, b) => b.last.id - a.last.id);
  };
  const load = async () => {
    let qq = sb.from('chat_messages').select('*').eq('room', room).eq('deleted', false).order('id', { ascending: false }).limit(200);
    if (room === 'team' && lens === 'dec') qq = qq.eq('is_decision', true);
    if (room === 'team' && prj === 'mine') qq = qq.in('project_id', MINE.size ? [...MINE] : ['00000000-0000-0000-0000-000000000000']);
    else if (room === 'team' && prj) qq = qq.eq('project_id', prj);
    msgs = (await q(qq)).reverse();
    const imgs = msgs.flatMap(m => (m.files || []).filter(f => /^image\//.test(f.mime || '')).map(f => f.path)).filter(p => !urls[p]);
    if (imgs.length) { const { data } = await sb.storage.from('project-files').createSignedUrls(imgs, 3600); (data || []).forEach((d, k) => urls[imgs[k]] = d.signedUrl); }
  };
  // شريط المشاريع: ما نُوقش آخر 14 يوماً، الأحدث أولاً، وغير المقروء لكل مشروع
  const loadBar = async () => {
    const since = new Date(Date.now() - 14 * 864e5).toISOString();
    const { data } = await sb.from('chat_messages').select('id,project_id,author').eq('room', 'team').eq('deleted', false).not('project_id', 'is', null).gte('created_at', since).order('id', { ascending: false }).limit(1500);
    const by = {}; (data || []).forEach(m => { const b = by[m.project_id] || (by[m.project_id] = { id: m.project_id, last: m.id, un: 0 }); if (m.author !== ME() && m.id > Math.max(reads.team || 0, reads['team#' + m.project_id] || 0)) b.un++; });
    bar = Object.values(by).filter(b => PN[b.id]).sort((a, b) => b.last - a.last);
  };
  const barHtml = () => {
    const ids = bar.map(b => b.id); if (prj && prj !== 'mine' && !ids.includes(prj)) ids.unshift(prj);
    const un = id => bar.find(b => b.id === id)?.un || 0, unMine = bar.filter(b => MINE.has(b.id)).reduce((s, b) => s + b.un, 0);
    const chip = (v, label, n, cls = '') => `<button type="button" data-prj="${v}" class="${cls} ${prj === v ? 'on' : ''}" title="${esc(v && v !== 'mine' ? PN[v] || '' : label)}">${label}${n ? `<em>${n > 99 ? '99+' : n}</em>` : ''}</button>`;
    return `<nav class="ch-pbar" id="chPbar" aria-label="تصفية بالمشروع">${chip('', 'الكل', 0)}${MINE.size ? chip('mine', ico('folder') + ' مشاريعي', unMine, 'mine') : ''}
      ${ids.map(id => chip(id, '#' + esc(short(PN[id])), un(id), MINE.has(id) ? 'pc my' : 'pc')).join('')}<button type="button" data-prj="+" class="add">＋ مشروع</button></nav>`;
  };
  const drawBar = () => { const b = $('#chPbar', root); if (!b) return; b.outerHTML = barHtml(); bindBar(); $('#chPbar .on', root)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
  // تعليم المقروء حسب ما يظهر: «الكل» يقرأ الغرفة، والتصفية تقرأ مشاريعها فقط
  const seen = async (list = msgs) => {
    const last = list.at(-1)?.id; if (!last || (room === 'team' && lens === 'dec')) return;
    if (room !== 'team' || !prj) { reads[room] = Math.max(reads[room] || 0, last); await markRead(room, last); }
    else { const mx = {}; list.forEach(m => { if (m.project_id) mx[m.project_id] = Math.max(mx[m.project_id] || 0, m.id); });
      const rows = Object.entries(mx).filter(([pid, id]) => id > (reads['team#' + pid] || 0)).map(([pid, id]) => { reads['team#' + pid] = id; return ['team#' + pid, id]; }); await markReadMany(rows); }
    if (room === 'team') { await loadBar(); drawBar(); }
  };
  const setPrj = async v => {
    const old = prj; prj = v; if (old && old !== 'mine' && S.project === old) S.project = ''; if (v && v !== 'mine') S.project = v;
    S.text = $('#chT', root)?.value ?? S.text;
    await afterModal(); history.replaceState(null, '', '#/chat' + (v ? '?p=' + v : '')); await load(); draw(); seen();
  };
  const pickProject = async () => {
    const norm = s => String(s).replace(/[إأآ]/g, 'ا'), L = [...PJ].sort((a, b) => (MINE.has(b.id) - MINE.has(a.id)) || a.name.localeCompare(b.name, 'ar'));
    const row = p => `<button data-pp="${p.id}">${MINE.has(p.id) ? ico('folder') : '#'} ${esc(p.name)}</button>`;
    return modal(`<input type="search" id="ppQ" placeholder="ابحث باسم المشروع…" style="width:100%;margin-bottom:8px"><div class="ch-menu" id="ppL">${L.map(row).join('')}</div>`,
      { title: 'اختر مشروعاً', onOpen: (w, c) => { const bindL = () => $$('[data-pp]', w).forEach(b => b.onclick = () => c(b.dataset.pp)); bindL();
        $('#ppQ', w).oninput = e => { const qv = norm(e.target.value.trim()); $('#ppL', w).innerHTML = L.filter(p => norm(p.name).includes(qv)).map(row).join('') || '<p class="muted small">لا نتائج</p>'; bindL(); }; setTimeout(() => $('#ppQ', w)?.focus(), 50); } });
  };
  const bindBar = () => $$('[data-prj]', root).forEach(b => b.onclick = async () => { let v = b.dataset.prj; if (v === '+') { v = await pickProject(); if (!v) return; } if (v === prj) v = ''; await setPrj(v); });
  const replied = id => msgs.some(x => x.reply_to === id);
  const visible = () => msgs.filter(m => lens === 'all' || lens === 'dec' ? true
    : lens === 'me' ? (m.mentions || []).includes(ME()) || msgs.find(x => x.id === m.reply_to)?.author === ME()
    : lens === 'open' ? /[؟?]/.test(m.body) && !replied(m.id) && m.author !== ME() || (/[؟?]/.test(m.body) && !replied(m.id) && (m.mentions || []).length) : true);
  const bodyHtml = m => { let h = esc(m.body); PEOPLE.forEach(p => { if ((m.mentions || []).includes(p.id)) h = h.split('@' + esc(p.full_name)).join(`<span class="ch-at${p.id === ME() ? ' me' : ''}">@${esc(p.full_name)}</span>`); }); return h.replace(/\n/g, '<br>'); };
  const LK = { task: ['check', 'مهمة'], inbox: ['inbox', 'في السلة'], challenge: ['alert', 'تحدٍّ'] };
  const msgHtml = (m, prev) => {
    const same = prev && prev.author === m.author && (new Date(m.created_at) - new Date(prev.created_at)) < 5 * 6e4 && !m.reply_to, mine = m.author === ME(), rp = m.reply_to && msgs.find(x => x.id === m.reply_to);
    const files = (m.files || []).map(f => /^image\//.test(f.mime || '') && urls[f.path] ? `<a href="${esc(urls[f.path])}" target="_blank" rel="noopener"><img src="${esc(urls[f.path])}" alt=""></a>` : `<button type="button" class="ib-f" data-open="${esc(f.path)}">${ico('clip')}<span>${esc(f.name)}</span></button>`).join('');
    return `<div class="ch-m ${mine ? 'mine' : ''} ${same ? 'same' : ''} ${m.is_decision ? 'dec' : ''} ${m.id === focusMsg ? 'focus' : ''}" data-mid="${m.id}" id="m${m.id}">
      ${same ? '' : `<div class="ch-av">${esc((N[m.author] || '؟').trim()[0])}</div>`}
      <div class="ch-bd">${same ? '' : `<div class="ch-hd"><b>${esc(N[m.author] || '')}</b><small>${new Date(m.created_at).toLocaleTimeString('ar-SA-u-nu-latn', { hour: '2-digit', minute: '2-digit' })}${m.edited_at ? ' · معدّلة' : ''}</small></div>`}
        ${rp ? `<div class="ch-rq" data-jump="${rp.id}"><b>${esc(N[rp.author] || '')}</b> ${esc(rp.body.slice(0, 90))}</div>` : ''}
        ${m.project_id ? `<a class="ch-pj" href="#/project/${m.project_id}/chat">#${esc(PN[m.project_id] || 'مشروع')}</a>` : ''}
        <div class="ch-tx">${bodyHtml(m)}</div>${files ? `<div class="ib-th">${files}</div>` : ''}
        ${m.is_decision ? `<div class="ch-dec">${ico('flag')} قرار${m.decided_by ? ' · اعتمده ' + esc(N[m.decided_by] || '') : ''}</div>` : ''}
        ${(m.links || []).length ? `<div class="ch-lk">${m.links.map(l => `<a href="${esc(l.link || '#')}">${ico((LK[l.type] || ['link'])[0])} ${esc(l.label || (LK[l.type] || ['', ''])[1])}</a>`).join('')}</div>` : ''}
      </div><button type="button" class="ch-more" data-menu="${m.id}" aria-label="خيارات">⋯</button></div>`;
  };
  const listHtml = () => { const V = visible(); let out = '', day = '', prev = null;
    V.forEach(m => { const d = m.created_at.slice(0, 10); if (d !== day) { day = d; prev = null; out += `<div class="ch-day"><span>${d === today() ? 'اليوم' : dateAr(d)}</span></div>`; } out += msgHtml(m, prev); prev = m; });
    return out || `<div class="ch-empty">${lens === 'me' ? 'لا شيء يخصك هنا 👌' : lens === 'dec' ? 'لا قرارات مسجلة بعد. علّم أي رسالة «قرار» من خياراتها.' : lens === 'open' ? 'لا أسئلة بلا رد 👌' : prj === 'mine' ? 'لا رسائل عن مشاريعك بعد.' : prj ? 'لا رسائل عن هذا المشروع بعد — اكتب هنا وتُوسم رسالتك عليه تلقائياً.' : 'ابدأ المحادثة… اكتب @ للإشارة لزميل و# لوسم المشروع.'}</div>`; };
  const title = () => room === 'team' ? 'محادثة القسم' : (N[other(room)] || 'محادثة خاصة');
  const roomsHtml = () => `<a href="#" data-room="team" class="ch-r ${room === 'team' ? 'on' : ''}"><i>${ico('users')}</i><span><b>محادثة القسم</b><small>كل الفريق</small></span></a>
    <div class="ch-rh">خاص <button type="button" id="chNewDm" title="محادثة خاصة جديدة">＋</button></div>
    ${dms.map(d => { const o = other(d.room); return `<a href="#" data-room="${d.room}" class="ch-r ${room === d.room ? 'on' : ''}"><i class="ch-av sm">${esc((N[o] || '؟').trim()[0])}</i><span><b>${esc(N[o] || '—')}</b><small>${esc(d.last.body.slice(0, 40))}</small></span>${d.unread && room !== d.room ? `<em>${d.unread}</em>` : ''}</a>`; }).join('') || '<p class="muted small">لا محادثات خاصة بعد.</p>'}`;
  const composer = () => `<div class="ch-cmp">${S.reply ? `<div class="ch-rp">${ico('back')} ردّ على <b>${esc(N[S.reply.author] || '')}</b>: ${esc(S.reply.body.slice(0, 80))}<button type="button" id="chRpX">✕</button></div>` : ''}
      <div class="ch-chips">${S.project ? `<span class="ch-pj">#${esc(PN[S.project] || '')}<button type="button" id="chPjX">✕</button></span>` : ''}${S.files.map((f, k) => `<span class="ib-chip">${esc(f.name.slice(0, 24))}<button type="button" data-frm="${k}">✕</button></span>`).join('')}</div>
      <div class="ch-in"><label class="ch-ib" title="صورة أو ملف">${ico('clip')}<input type="file" id="chF" multiple hidden></label><textarea id="chT" rows="1" placeholder="${room === 'team' && S.project ? 'اكتب عن #' + esc(short(PN[S.project]).replace(/…$/, '')) + ' — @ لزميل' : 'اكتب رسالة… @ لزميل، # للمشروع'}">${esc(S.text)}</textarea><button type="button" class="ch-ib" id="chMic" title="تحدّث">${ico('mic')}</button><button type="button" class="ch-send" id="chSend" title="إرسال">${ico('send')}</button></div>
      <div class="ch-pop" id="chPop" hidden></div></div>`;
  const draw = () => {
    root.innerHTML = `<div class="ch ${room === 'team' ? '' : 'dm'}"><aside class="ch-side" id="chSide">${roomsHtml()}</aside>
      <section class="ch-main"><header class="ch-top"><button type="button" class="ch-ib ch-rbtn" id="chRooms">${ico('menu')}</button><h1>${esc(title())}</h1><span class="sp"></span>
        ${room === 'team' ? `<nav class="ch-lens">${[['all', 'الكل'], ['me', 'يخصني'], ['dec', 'قرارات'], ['open', 'بلا رد']].map(([k, v]) => `<button type="button" data-lens="${k}" class="${lens === k ? 'on' : ''}">${v}</button>`).join('')}</nav>
` : ''}</header>${room === 'team' ? barHtml() : ''}
        <div class="ch-list" id="chList">${listHtml()}</div>${composer()}</section></div>`;
    bind(); const L = $('#chList', root);
    if (focusMsg && $('#m' + focusMsg, root)) $('#m' + focusMsg, root).scrollIntoView({ block: 'center' }); else L.scrollTop = L.scrollHeight;
  };
  const redrawList = (stick = true) => { const L = $('#chList', root); if (!L) return; const near = L.scrollHeight - L.scrollTop - L.clientHeight < 120; L.innerHTML = listHtml(); bindList(); if (stick && near) L.scrollTop = L.scrollHeight; };
  const enter = async r => { room = r; lens = 'all'; prj = ''; S.reply = null; S.project = ''; await afterModal(); history.replaceState(null, '', '#/chat' + (r === 'team' ? '' : '?r=' + r)); await load(); draw(); seen(); $('#chSide', root)?.classList.remove('open'); };

  // ---------- الإكمال التلقائي لـ @ و#
  const tokenAt = ta => { const v = ta.value.slice(0, ta.selectionStart), m = v.match(/(^|\s)([@#])([^\s@#]*)$/); return m ? { kind: m[2], q: m[3], start: ta.selectionStart - m[3].length - 1 } : null; };
  const showPop = ta => { const t = tokenAt(ta), P = $('#chPop', root); if (!t) { P.hidden = true; S.pop = null; return; }
    const ql = t.q.replace(/[إأآ]/g, 'ا'), norm = s => String(s).replace(/[إأآ]/g, 'ا');
    const L = t.kind === '@' ? PEOPLE.filter(p => p.id !== ME() && norm(p.full_name).includes(ql)).slice(0, 7).map(p => ({ id: p.id, label: p.full_name }))
      : PJ.filter(p => norm(p.name).includes(ql)).sort((a, b) => (b.engineer_id === ME()) - (a.engineer_id === ME())).slice(0, 7).map(p => ({ id: p.id, label: p.name }));
    if (!L.length) { P.hidden = true; S.pop = null; return; }
    S.pop = { t, L }; P.innerHTML = L.map((x, k) => `<button type="button" data-pk="${k}" class="${k ? '' : 'on'}">${t.kind === '@' ? ico('user') : '#'} ${esc(x.label)}</button>`).join(''); P.hidden = false;
    $$('[data-pk]', P).forEach(b => b.onmousedown = e => { e.preventDefault(); pick(ta, +b.dataset.pk); }); };
  const pick = (ta, k) => { const { t, L } = S.pop, x = L[k], v = ta.value, end = ta.selectionStart;
    if (t.kind === '@') { const ins = '@' + x.label + ' '; ta.value = v.slice(0, t.start) + ins + v.slice(end); S.mentions.set(x.id, x.label); ta.selectionStart = ta.selectionEnd = t.start + ins.length; }
    else { ta.value = v.slice(0, t.start) + v.slice(end); S.project = x.id; ta.selectionStart = ta.selectionEnd = t.start; }
    S.text = ta.value; $('#chPop', root).hidden = true; S.pop = null; if (t.kind === '#') { const c = ta.selectionStart; drawComposer(); const n = $('#chT', root); n.focus(); n.setSelectionRange(c, c); } };
  const drawComposer = () => { const c = $('.ch-cmp', root); if (!c) return; c.outerHTML = composer(); bindComposer(); };

  const send = async () => {
    const ta = $('#chT', root), body = ta.value.trim(); if (!body && !S.files.length) return;
    const mentions = [...S.mentions.entries()].filter(([, n]) => body.includes('@' + n)).map(([id]) => id);
    const btn = $('#chSend', root); btn.disabled = true;
    try {
      const F = []; if (S.files.length) { const { uploadOne } = await import('./docs.js'); for (const f of S.files) { const u = await uploadOne(f, `attach/chat_${ME()}`); F.push({ path: u.path, name: u.file_name, size: u.file_size, mime: /\.jpe?g$/i.test(u.file_name) ? 'image/jpeg' : (f.type || '') }); } }
      const row = await q(sb.from('chat_messages').insert({ room, body, project_id: S.project || null, mentions, files: F, reply_to: S.reply?.id || null }).select('*').single());
      if (!msgs.some(m => m.id === row.id)) msgs.push(row);
      S.text = ''; S.files = []; S.reply = null; S.mentions.clear(); if (room !== 'team') S.project = '';
      if (F.some(f => /^image\//.test(f.mime))) { const ps = F.filter(f => /^image\//.test(f.mime)).map(f => f.path); const { data } = await sb.storage.from('project-files').createSignedUrls(ps, 3600); (data || []).forEach((d, k) => urls[ps[k]] = d.signedUrl); }
      drawComposer(); redrawList(false); const L = $('#chList', root); L.scrollTop = L.scrollHeight; seen([row]); $('#chT', root).focus();
    } catch (e) { btn.disabled = false; err(e); }
  };

  // ---------- تحويل الرسالة لعمل
  const link = (m, payload) => q(sb.rpc('chat_mark', { p_id: m.id, p_kind: 'link', p_payload: payload }));
  const projOpts = (v, req) => `<select name="project_id" ${req ? 'required' : ''}><option value="">${req ? '— اختر المشروع —' : 'بلا مشروع'}</option>${PJ.map(p => `<option value="${p.id}" ${p.id === v ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
  const clean = s => { let t = String(s || ''); PEOPLE.forEach(p => { t = t.split('@' + p.full_name).join(''); }); return t.replace(/\s{2,}/g, ' ').trim(); };
  async function toTask(m) {
    const who = (m.mentions || []).find(x => x !== ME()) || ME(), due = dueFrom(m.body);
    await modal(`<form id="tF" class="pgrid">${field('المهمة', `<textarea name="title" rows="2" required>${esc(clean(m.body).slice(0, 300))}</textarea>`, 'wide')}
      ${field('المكلّف', sel('assignee_id', PEOPLE.map(p => [p.id, p.full_name]), who))}${field('الموعد', inp('due_date', due, 'type="date"'))}
      ${field('المشروع', projOpts(m.project_id, false), 'wide')}${field('الأولوية', sel('priority', [['normal', 'عادية'], ['high', 'عالية'], ['urgent', 'عاجلة'], ['low', 'منخفضة']], 'normal'))}
      <div class="btnrow end wide"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">${ico('check')} أنشئ المهمة</button></div></form>`,
      { title: 'تحويل الرسالة إلى مهمة', onOpen: (w, close) => { $('#tF', w).onsubmit = async e => { e.preventDefault(); const v = formData(e.target);
        try { const t = await q(sb.from('tasks').insert({ title: v.title.trim().slice(0, 300), details: 'من المحادثة — ' + (N[m.author] || '') + ': ' + m.body.slice(0, 1500), assignee_id: v.assignee_id, assignee_name: N[v.assignee_id] || '', due_date: v.due_date || null, project_id: v.project_id || null, priority: v.priority, status: 'open', created_by: ME() }).select('id').single());
          await link(m, { type: 'task', id: t.id, label: 'مهمة لـ' + (N[v.assignee_id] || ''), link: v.project_id ? `#/project/${v.project_id}/tasks` : '#/tasks' }); toast('أُنشئت المهمة'); close(); await reloadKeep(); }
        catch (x) { err(x); } }; } });
  }
  async function toInbox(m) {
    try { const sug = m.project_id ? { project_id: m.project_id, project_name: PN[m.project_id], by: ME() } : null;
      const it = await q(sb.from('inbox_items').insert({ body: m.body, files: m.files || [], source: 'app', ...(sug ? { suggestion: sug } : {}) }).select('id').single());
      await link(m, { type: 'inbox', id: it.id, label: 'في السلة', link: '#/inbox?i=' + it.id }); toast('رُميت في السلة'); await reloadKeep();
      import('./inbox.js').then(x => x.sortItem(it.id)).catch(() => { });
    } catch (x) { err(x); }
  }
  async function toChallenge(m) {
    await modal(`<form id="cF" class="pgrid">${field('التحدي', `<textarea name="title" rows="2" required>${esc(m.body.slice(0, 400))}</textarea>`, 'wide')}${field('المشروع', projOpts(m.project_id, true), 'wide')}
      ${field('التصنيف', sel('category', ['فني', 'تعاقدي', 'مالي', 'تنظيمي', 'إداري', 'أخرى'], 'فني'))}${field('الأثر', sel('severity', ['منخفضة', 'متوسطة', 'عالية', 'حرجة'], 'متوسطة'))}${field('الإجراء المقترح', inp('action', ''), 'wide')}
      <div class="btnrow end wide"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">${ico('check')} سجّل التحدي</button></div></form>`,
      { title: 'تحويل الرسالة إلى تحدٍّ', onOpen: (w, close) => { $('#cF', w).onsubmit = async e => { e.preventDefault(); const v = formData(e.target);
        try { const c = await q(sb.from('challenges').insert({ project_id: v.project_id, title: v.title.trim(), category: v.category, severity: v.severity, likelihood: 'متوسطة', action: v.action.trim(), detected_on: today(), created_by: ME() }).select('id').single());
          await link(m, { type: 'challenge', id: c.id, label: 'تحدٍّ مسجّل', link: `#/project/${v.project_id}/challenges` }); toast('سُجّل التحدي'); close(); await reloadKeep(); } catch (x) { err(x); } }; } });
  }
  const reloadKeep = async () => { const L = $('#chList', root), y = L?.scrollTop; await load(); redrawList(false); if (L) $('#chList', root).scrollTop = y; };
  async function menu(m) {
    const mine = m.author === ME(), canDec = isAdmin() || mine || PJ.find(p => p.id === m.project_id)?.engineer_id === ME();
    const k = await modal(`<div class="ch-menu">
      <button data-a="reply">${ico('back')} ردّ</button><button data-a="task">${ico('check')} ← مهمة</button><button data-a="inbox">${ico('inbox')} ← السلة</button><button data-a="ch">${ico('alert')} ← تحدٍّ</button>
      ${canDec ? `<button data-a="dec">${ico('flag')} ${m.is_decision ? 'إلغاء «قرار»' : 'علّمه «قرار»'}</button>` : ''}<button data-a="copy">${ico('copy')} نسخ النص</button>
      ${mine ? `<button data-a="edit">${ico('edit')} تعديل</button>` : ''}${mine || isAdmin() ? `<button data-a="del" class="bad">حذف</button>` : ''}</div>`,
      { title: 'خيارات الرسالة', onOpen: (w, c) => $$('[data-a]', w).forEach(b => b.onclick = () => c(b.dataset.a)) });
    try {
      if (k === 'reply') { S.reply = m; drawComposer(); $('#chT', root).focus(); }
      else if (k === 'task') toTask(m); else if (k === 'inbox') toInbox(m); else if (k === 'ch') toChallenge(m);
      else if (k === 'dec') { if (!m.is_decision && !m.project_id && !await confirm('الرسالة غير موسومة بمشروع، فيُسجّل القرار عاماً لا في سجل مشروع. متابعة؟', 'سجّل')) return; const r = await q(sb.rpc('chat_mark', { p_id: m.id, p_kind: m.is_decision ? 'undecide' : 'decision' })); if (r?.error) throw new Error(r.error === 'forbidden' ? 'تعليم القرار لصاحب الرسالة أو مدير المشروع أو مدير النظام' : r.error); toast(m.is_decision ? 'أُلغي القرار' : 'سُجّل قراراً'); await reloadKeep(); }
      else if (k === 'copy') { await navigator.clipboard.writeText(m.body); toast('نُسخ'); }
      else if (k === 'edit') { const t = await modal(`<form id="eF"><textarea name="t" rows="4" style="width:100%">${esc(m.body)}</textarea><div class="btnrow end mt10"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">حفظ</button></div></form>`, { title: 'تعديل الرسالة', onOpen: (w, c) => { $('#eF', w).onsubmit = e => { e.preventDefault(); c(e.target.t.value.trim()); }; } }); if (t) { await q(sb.from('chat_messages').update({ body: t }).eq('id', m.id)); await reloadKeep(); } }
      else if (k === 'del') { if (!await confirm('حذف الرسالة؟', 'حذف', true)) return; await q(sb.from('chat_messages').update({ deleted: true }).eq('id', m.id)); msgs = msgs.filter(x => x.id !== m.id); redrawList(false); }
    } catch (x) { err(x); }
  }
  const bindList = () => {
    $$('[data-menu]', root).forEach(b => b.onclick = () => menu(msgs.find(x => x.id === +b.dataset.menu)));
    $$('[data-jump]', root).forEach(b => b.onclick = () => $('#m' + b.dataset.jump, root)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    $$('[data-open]', root).forEach(b => b.onclick = async () => { const { data } = await sb.storage.from('project-files').createSignedUrl(b.dataset.open, 3600); if (data?.signedUrl) window.open(data.signedUrl, '_blank'); });
  };
  const bindComposer = () => {
    const ta = $('#chT', root); if (!ta) return;
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; }; grow();
    ta.oninput = () => { S.text = ta.value; grow(); showPop(ta); };
    ta.onkeydown = e => { if (S.pop && ['Enter', 'Tab'].includes(e.key)) { e.preventDefault(); pick(ta, 0); return; } if (S.pop && e.key === 'Escape') { $('#chPop', root).hidden = true; S.pop = null; return; }
      if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); send(); } };
    ta.onblur = () => setTimeout(() => { const P = $('#chPop', root); if (P) P.hidden = true; S.pop = null; }, 150);
    $('#chSend', root).onclick = send;
    $('#chF', root).onchange = e => { S.files.push(...e.target.files); S.text = ta.value; drawComposer(); };
    $$('[data-frm]', root).forEach(b => b.onclick = () => { S.files.splice(+b.dataset.frm, 1); drawComposer(); });
    const px = $('#chPjX', root); if (px) px.onclick = () => { S.project = ''; drawComposer(); };
    const rx = $('#chRpX', root); if (rx) rx.onclick = () => { S.reply = null; drawComposer(); };
    import('./smart.js').then(s => s.bindMic($('#chMic', root), ta)).catch(() => { });
  };
  const bind = () => {
    bindList(); bindComposer();
    $$('[data-room]', root).forEach(a => a.onclick = e => { e.preventDefault(); enter(a.dataset.room); });
    $$('[data-lens]', root).forEach(b => b.onclick = async () => { const was = lens; lens = b.dataset.lens; if (was === 'dec' || lens === 'dec') await load(); draw(); });
    bindBar();
    $('#chRooms', root).onclick = () => $('#chSide', root).classList.toggle('open');
    $('#chNewDm', root).onclick = async () => { const id = await modal(`<div class="ch-menu">${PEOPLE.filter(p => p.id !== ME()).map(p => `<button data-u="${p.id}">${ico('user')} ${esc(p.full_name)}</button>`).join('')}</div>`, { title: 'محادثة خاصة مع…', onOpen: (w, c) => $$('[data-u]', w).forEach(b => b.onclick = () => c(b.dataset.u)) }); if (id) enter(dmRoom(ME(), id)); };
  };

  // ---------- اللحظي
  CH = sb.channel('chat-' + ME()).on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages' }, async p => {
    const r = p.new; if (!r || !r.id) return;
    if (p.eventType === 'INSERT') {
      if (r.room === room) { if (msgs.some(m => m.id === r.id)) return; if ((r.files || []).some(f => /^image\//.test(f.mime || ''))) { const ps = r.files.map(f => f.path); const { data } = await sb.storage.from('project-files').createSignedUrls(ps, 3600); (data || []).forEach((d, k) => urls[ps[k]] = d.signedUrl); }
        const show = room !== 'team' || (inView(r) && lens !== 'dec');
        if (show) { msgs.push(r); redrawList(); if (document.visibilityState === 'visible') seen([r]); }
        else if (room === 'team' && r.project_id && r.author !== ME()) { const b = bar.find(x => x.id === r.project_id); if (b) { b.un++; b.last = r.id; } else bar.unshift({ id: r.project_id, last: r.id, un: 1 }); bar.sort((a, c) => c.last - a.last); drawBar(); } }
      else { await loadRooms(); const s = $('#chSide', root); if (s) { s.innerHTML = roomsHtml(); bind(); } chatUnread(); }
    } else if (p.eventType === 'UPDATE') { const i = msgs.findIndex(m => m.id === r.id); if (i >= 0) { if (r.deleted) msgs.splice(i, 1); else msgs[i] = r; redrawList(false); } }
  }).subscribe();
  onHash = () => { if (!location.hash.startsWith('#/chat')) stopChat(); }; addEventListener('hashchange', onHash);

  await loadRooms(); await Promise.all([loadBar(), load()]); draw(); seen();
  if (S.project) setTimeout(() => $('#chT', root)?.focus(), 100);
}

// ---------- تبويب «المحادثة والقرارات» في صفحة المشروع
export async function mountProjectChat(t, p) {
  if (!canChat()) { t.innerHTML = '<div class="empty-boq">المحادثة لفريق الإدارة.</div>'; return; }
  const [M, { data: pr }] = await Promise.all([q(sb.from('chat_messages').select('*').eq('project_id', p.id).eq('room', 'team').eq('deleted', false).order('id', { ascending: false }).limit(150)), sb.from('profiles').select('id,full_name')]);
  const N = Object.fromEntries((pr || []).map(x => [x.id, x.full_name])), D = M.filter(m => m.is_decision);
  const row = m => `<div class="ch-pr ${m.is_decision ? 'dec' : ''}"><div class="ch-hd"><b>${esc(N[m.author] || '')}</b><small>${dateAr(m.created_at.slice(0, 10))} ${new Date(m.created_at).toLocaleTimeString('ar-SA-u-nu-latn', { hour: '2-digit', minute: '2-digit' })}</small></div><div class="ch-tx">${esc(m.body).replace(/\n/g, '<br>')}</div>${m.is_decision && m.decided_by ? `<small class="muted">اعتمده ${esc(N[m.decided_by] || '')} · ${dateAr(String(m.decided_at).slice(0, 10))}</small>` : ''}<a class="small" href="#/chat?m=${m.id}">فتح في المحادثة</a></div>`;
  t.innerHTML = `<div class="toolbar"><h3 class="sub-h m0">سجل القرارات <span class="badge">${D.length}</span></h3><span class="sp"></span><a class="btn primary" href="#/chat?p=${p.id}">${ico('chat')} اكتب عن المشروع</a></div>
    <div class="ch-plist">${D.length ? D.map(row).join('') : '<p class="muted">لا قرارات بعد. في المحادثة علّم أي رسالة موسومة بهذا المشروع «قرار» فتظهر هنا.</p>'}</div>
    <h3 class="sub-h mt10">المحادثة عن المشروع <span class="badge">${M.length}</span></h3><div class="ch-plist">${M.length ? M.map(row).join('') : '<p class="muted">لا رسائل موسومة بهذا المشروع بعد. اكتب # في المحادثة واختر المشروع.</p>'}</div>`;
}
