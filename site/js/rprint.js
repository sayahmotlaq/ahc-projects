// ===== تصدير «تقرير إنجاز 26» إلى PDF: يفتح نافذة بصفحات A4 بتصميم التقرير المعتمد ثم يطلب الطباعة (حفظ PDF)
// الصفحات الثابتة (الملخص، الأثر المالي، العام بالأرقام) أرقامها مكتوبة هنا؛ تُحدّث عند تغيّر الأرقام المؤكدة =====
const CSS = "\n@page{size:A4;margin:0}\n*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}\nbody{margin:0;color:#0f1d2b;font:10pt/1.65 \"IBM Plex Sans Arabic\",sans-serif;background:#ccc}\nh1,h2,h3,.f{font-family:\"Readex Pro\",\"IBM Plex Sans Arabic\",sans-serif}\n:root{--navy:#0c2e4a;--sky:#27a8df;--deep:#071b2c;--mute:#5d6b7a;--line:#e2e8ee}\n.page{width:210mm;height:297mm;position:relative;overflow:hidden;background:#fff;break-after:page;padding:16mm 16mm 20mm}\n.pf{position:absolute;bottom:9mm;left:16mm;right:16mm;display:flex;justify-content:space-between;font-size:8pt;color:#8a97a5;border-top:1px solid var(--line);padding-top:2.5mm}\n.dark{background:radial-gradient(130% 90% at 95% 0%,#15527f 0%,var(--navy) 42%,var(--deep) 100%);color:#fff}\n.dark .pf{color:#7f9db5;border-color:#ffffff1f}\n.ph{border:1.3px dashed #9fb3c6;border-radius:4mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2mm;color:#5d6b7a;font-size:8.5pt;text-align:center;padding:4mm;background:repeating-linear-gradient(135deg,#ffffffb0 0 7px,#ffffff60 7px 14px)}\n.ph b{color:#0f1d2b;font-weight:600;font-size:9pt}\n.k-sm{font-size:8.5pt;color:var(--mute)}\n.lab{font-size:8.5pt;font-weight:600;color:var(--c,#27a8df);letter-spacing:0}\n\n.ax .phw.phrow,.phw.phrow{display:grid;gap:4mm;border:0;background:none;padding:0}.phw.phrow.n1{grid-template-columns:1fr}.phw.phrow.n2{grid-template-columns:1fr 1fr}\n.ph.has{padding:0;border:0;overflow:hidden;background:#e9eef3}.phi{width:100%;height:100%;min-height:34mm;background-size:cover;background-position:center;position:relative}\n.phi span{position:absolute;bottom:0;left:0;right:0;padding:6mm 4mm 2.5mm;background:linear-gradient(transparent,rgba(0,0,0,.6));color:#fff;font-size:8.5pt;text-align:start}\n.cv .ph.has{height:62mm}\n";
export function printReport({ ach, axes, slots, urls, order, AX: X }) {
  const w = window.open('', '_blank');
  if (!w) { alert('اسمح بالنوافذ المنبثقة لتصدير التقرير'); return; }
  const row = k => axes.find(a => a.axis === k) || { title: '', intro: '', featured: [] };
  const CV = row('_cover');
  const A = order.flatMap(k => ach.filter(a => a.axis === k).sort((a, b) => a.sort - b.sort)).map(a => [a.key, a.axis, a.title, a.scope || '', a.detail || '', a.headline || '', a.status === 'done' ? 1 : 0]);
  const AX = Object.fromEntries(order.map(k => { const r = row(k), have = new Set(A.filter(a => a[1] === k).map(a => a[0]));
    let F = (r.featured || []).filter(x => have.has(x)); if (!F.length) F = A.filter(a => a[1] === k).slice(0, 3).map(a => a[0]);
    return [k, [X[k][0], X[k][1], X[k][2], r.title || X[k][0], r.intro || '', F]]; }));
  const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const camI = c => `<svg width="30" height="25" viewBox="0 0 26 22" fill="none" stroke="${c}" stroke-width="1.5"><rect x="1.5" y="5" width="23" height="15" rx="3"/><path d="M8.5 5l2-3h5l2 3"/><circle cx="13" cy="12.5" r="4.2"/></svg>`;
  const img = s => `<div class="phi" style="background-image:url('${esc0(urls[s.path])}')">${s.caption ? `<span>${esc0(s.caption)}</span>` : ''}</div>`;
  const coverTitle = () => esc0(CV.title || '').replace('35 مليون ريال', '<span>35 مليون ريال</span>').replace('، ', '،<br>');
  const coverPh = () => { const s = slots.find(x => x.slot === 'cover'); return s && s.path && urls[s.path] ? `<div class="ph has" style="margin-top:12mm">${img(s)}</div>` : `<div class="ph" style="margin-top:12mm">${camI('#b9d3e6')}<b>صورة الغلاف: ${esc0(s?.hint || '')}</b>${esc0(s?.sub || '')}</div>`; };
  const phBox = (k, c, ci) => { const L = slots.filter(s => s.axis === k); if (!L.length) return '';
    return `<div class="phw phrow n${L.length}" style="--c:${c}">${L.map(s => s.path && urls[s.path] ? `<div class="ph has">${img(s)}</div>` : `<div class="ph">${camI(ci)}<b>صورة مقترحة: ${esc0(s.hint)}</b>${esc0(s.sub)}</div>`).join('')}</div>`; };

const ORDER=Object.keys(AX),by=k=>A.filter(a=>a[1]===k),K=Object.fromEntries(A.map(a=>[a[0],a])),done=A.filter(a=>a[6]).length;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cam=c=>`<svg width="30" height="25" viewBox="0 0 26 22" fill="none" stroke="${c}" stroke-width="1.5"><rect x="1.5" y="5" width="23" height="15" rx="3"/><path d="M8.5 5l2-3h5l2 3"/><circle cx="13" cy="12.5" r="4.2"/></svg>`;
let P=0; const pg=(cls,inner,foot)=>{P++;return `<section class="page ${cls}">${inner}${foot===false?'':`<div class="pf"><span>تقرير إنجاز 2026 · إدارة الخدمات الفنية</span><span>${foot||''}</span><span>${P}</span></div>`}</section>`};
const css=s=>`<style>${s}</style>`;
let h='';

/* 1 cover */
h+=css(`.cv{padding:17mm 17mm 14mm;display:flex;flex-direction:column}
.cv .bg{position:absolute;left:-6mm;top:150mm;font:700 190pt/1 "Readex Pro";color:#ffffff0a;letter-spacing:-4px}
.cv .top{display:flex;justify-content:space-between;align-items:center;font-size:9.5pt;color:#b9d3e6;position:relative}.cv .top b{color:#fff}
.cv .tag{border:1px solid #ffffff4d;border-radius:99px;padding:1px 12px;font-size:8.5pt}
.cv .kick{margin-top:30mm;font-size:12pt;color:var(--sky);font-weight:600;position:relative}
.cv h1{font-size:36pt;line-height:1.55;margin:4mm 0 7mm;font-weight:700;position:relative}.cv h1 span{color:var(--sky)}
.cv .lede{font-size:12pt;line-height:1.85;color:#d4e4f0;max-width:150mm;margin:0;position:relative}
.cv .mat{margin-top:12mm;display:grid;grid-template-columns:repeat(8,1fr);gap:3mm;position:relative}
.cv .col{display:flex;flex-direction:column;gap:2mm}
.cv .pips{display:flex;flex-wrap:wrap;gap:3px;align-content:flex-start;min-height:22mm}
.cv .pip{width:9px;height:9px;border-radius:50%;background:var(--c)}.cv .pip.o{background:none;box-shadow:inset 0 0 0 1.5px var(--c)}
.cv .col span{font-size:7.5pt;line-height:1.35;color:#a9c4d8}.cv .col b{display:block;font:600 13pt "Readex Pro";color:#fff}
.cv .ph{margin-top:auto;height:62mm;border-color:#ffffff55;color:#a9c4d8;background:repeating-linear-gradient(135deg,#ffffff06 0 7px,#ffffff10 7px 14px)}.cv .ph b{color:#fff}
.cv .bot{display:flex;justify-content:space-between;font-size:8.5pt;color:#7f9db5;margin-top:5mm}`);
h+=pg('dark cv',`<div class="bg">2026</div><div class="top"><div><b>تجمع الأحساء الصحي</b> · إدارة الخدمات الفنية</div><div class="tag">درافت للمراجعة · ديسمبر 2026</div></div>
<div class="kick">تقرير الإنجازات السنوي</div>
<h1>${A.length} ${coverTitle()}</h1>
<p class="lede">${esc(CV.intro)}</p>
<div class="mat">${ORDER.map(k=>`<div class="col" style="--c:${AX[k][1]}"><div class="pips">${by(k).map(a=>`<i class="pip${a[6]?'':' o'}"></i>`).join('')}</div><span><b>${by(k).length}</b>${AX[k][0]}</span></div>`).join('')}</div>
${coverPh()}
<div class="bot"><span>كل نقطة إنجاز؛ المصمتة مكتملة والمفرغة قيد التنفيذ</span><span>إدارة الخدمات الفنية · شركة الصحة القابضة</span></div>`,false);

/* 2 executive summary */
const MSG=[['med','المال','35','مليون ريال وفر محقق','أعدنا توزيع أكثر من 700 جهاز من الفوائض بدل شراء أجهزة جديدة.'],['sec','الجاهزية','52','منشأة استوفت FMS واعتماد سباهي','مستشفيات ومراكز جاهزة لمتطلبات إدارة المرافق والسلامة.'],['sec','السلامة','60%','انخفاضاً في مخالفات التدخين','من 43 مخالفة في 2025 إلى 17 في 2026، وانخفضت المرورية 43% أيضاً.'],['dig','الحوكمة','19','مشروعاً قيد التنفيذ بقيمة 270 مليون ريال','ضمن 56 مشروعاً تديرها منصة واحدة مع البلاغات والأصول والجولات.']];
h+=css(`.ex h2{font-size:24pt;line-height:1.45;margin:4mm 0 5mm}
.ex .lead{font-size:12pt;line-height:1.85;color:#24384c;margin:0 0 9mm;max-width:165mm}
.ex .msgs{display:grid;grid-template-columns:1fr 1fr;gap:0;border-top:2px solid #0f1d2b}
.ex .m{padding:6mm 0 6mm;border-bottom:1px solid var(--line)}.ex .m:nth-child(odd){padding-inline-end:8mm;border-inline-end:1px solid var(--line)}.ex .m:nth-child(even){padding-inline-start:8mm}
.ex .m .n{font:700 34pt/1 "Readex Pro";color:var(--ci);margin:2mm 0 1mm}.ex .m .t{font-weight:600;font-size:11pt}.ex .m .d{font-size:9.5pt;color:var(--mute);margin-top:1mm}
.ex .dist{margin-top:9mm}.ex .dist h3{font-size:12pt;margin:0 0 4mm}
.ex .dr{display:grid;grid-template-columns:54mm 1fr 30mm;gap:4mm;align-items:center;margin:2.2mm 0;font-size:9.5pt}
.ex .tr{display:flex;height:11px;border-radius:99px;overflow:hidden;background:#eef2f6}.ex .tr b{background:var(--c)}.ex .tr i{background:var(--c);opacity:.35}
.ex .dr .v{font-size:9pt;color:var(--mute)}.ex .dr .v b{color:#0f1d2b;font-size:10pt}`);
h+=pg('ex',`<span class="lab" style="--c:#14709d">الملخص التنفيذي</span><h2>عام من العمل الذي يُقاس</h2>
<p class="lead">أنجزت إدارة الخدمات الفنية في 2026 ${A.length} عملاً في ثمانية محاور، اكتمل منها ${done} ويستمر ${A.length-done} إلى العام القادم. ركّزنا على أن يكون لكل إنجاز أثر يمكن قياسه: مالٌ وفّرناه، ومنشأة جهّزناها للاعتماد، ومخالفة خفّضناها، وإجراء نقلناه من الورق إلى منصة.</p>
<div class="msgs">${MSG.map(([k,l,n,t,d])=>`<div class="m" style="--c:${AX[k][1]};--ci:${AX[k][2]}"><span class="lab">${l}</span><div class="n">${n}</div><div class="t">${t}</div><div class="d">${d}</div></div>`).join('')}</div>
<div class="dist"><h3>الإنجازات حسب المحور</h3>${ORDER.map(k=>{const L=by(k),d=L.filter(a=>a[6]).length;return `<div class="dr" style="--c:${AX[k][1]}"><span>${AX[k][0]}</span><div class="tr"><b style="width:${d/13*100}%"></b><i style="width:${(L.length-d)/13*100}%"></i></div><span class="v"><b>${L.length}</b>${L.length-d?` · ${L.length-d} قيد التنفيذ`:' · مكتملة'}</span></div>`}).join('')}</div>`,'الملخص التنفيذي');

/* 3 money */
const S=[['جهاز الأشعة المقطعية CT','مستشفى الولادة والأطفال — فرق بين البدائل المتاحة',174000],['أشعة الجعفري دون شراء جهاز جديد','بالتكامل مع جهاز مركز صحي الفيصلية',140000],['أجهزة الإنعاش AED من الفوائض','5 أجهزة للمقر والمراكز',54000]],f=n=>n.toLocaleString('en-US');
h+=css(`.mo{padding:17mm}
.mo .lab{color:var(--sky)}.mo h2{font-size:24pt;line-height:1.45;margin:4mm 0 2mm}.mo .sub{color:#a9c4d8;font-size:10.5pt;margin:0 0 10mm}
.mo .hero{display:grid;grid-template-columns:auto 1fr;gap:10mm;align-items:end;border-bottom:1px solid #ffffff26;padding-bottom:9mm}
.mo .big{font:700 120pt/1 "Readex Pro";color:var(--sky)}.mo .bu{font:600 16pt/1.4 "Readex Pro"}
.mo .hero p{font-size:11pt;line-height:1.8;color:#d4e4f0;margin:3mm 0 0}
.mo h3{font-size:11.5pt;margin:9mm 0 3mm}
.mo .row{display:grid;grid-template-columns:1fr auto;gap:1.5mm 6mm;padding:3.2mm 0;border-bottom:1px solid #ffffff1c;font-size:10.5pt}
.mo .row i{display:block;font-style:normal;font-size:9pt;color:#a9c4d8}.mo .row .v{font:600 13pt "Readex Pro";white-space:nowrap;align-self:center}
.mo .bar{grid-column:1/-1;height:7px;border-radius:99px;background:#ffffff14;overflow:hidden}.mo .bar b{display:block;height:100%;border-radius:99px;background:var(--sky)}
.mo .row.p .bar b{background:repeating-linear-gradient(45deg,#ffffff90 0 3px,transparent 3px 6px)}
.mo .tot{display:flex;justify-content:space-between;padding-top:3mm;font:600 11pt "Readex Pro"}
.mo .note{margin-top:10mm;padding:5mm 6mm;border-radius:4mm;background:#ffffff0d;font-size:9.5pt;color:#b9d3e6;line-height:1.75}`);
h+=pg('dark mo',`<span class="lab">الأثر المالي</span><h2>نعيد توظيف ما نملك قبل أن نشتري</h2><p class="sub">نفصل بين الوفر المحقق فعلاً والأثر المحتمل، ولا نجمعهما.</p>
<div class="hero"><div class="big">35</div><div><div class="bu">مليون ريال وفر محقق في 2026</div><p>أعادت الصيانة الطبية توزيع أكثر من 700 جهاز سُحبت من فوائض المستشفيات، فأغنت عن شراء أجهزة جديدة. وسحب برنامج الفوائض 1,200 أصل هذا العام، و2,331 منذ 2024، واكتمل السحب في ثمانية مواقع.</p></div></div>
<h3>وفورات مباشرة أخرى من بدائل اخترناها بدل الشراء</h3>${S.map(([l,i,v])=>`<div class="row"><div>${l}<i>${i}</i></div><div class="v">${f(v)} ريال</div><div class="bar"><b style="width:${v/174000*100}%"></b></div></div>`).join('')}
<div class="tot"><span>المجموع</span><span>أكثر من 368,000 ريال</span></div>
<h3>أثر محتمل</h3><div class="row p"><div>إصلاح الأجهزة الطبية والمراتب والكراسي بدل استبدالها<i>619 بنداً في 9 من 13 مرفقاً</i></div><div class="v">309,290 ريال</div><div class="bar"><b style="width:100%"></b></div></div>
<div class="note">قدّر برنامج الفوائض القيمة الاستبدالية لأصول 2026 بنحو 71 مليون ريال. لا نعتمد هذا الرقم في التقرير لأنه تقدير بمعدلات البرنامج السابقة وليس وفراً محاسبياً محققاً.</div>`,'الأثر المالي');

/* 4 numbers + before/after */
const T=[['med','20,515','أصلاً دُققت وربطت بمواقعها','اكتمال البيانات 90%'],['med','51','مركزاً إلى التعقيم المركزي','إيقاف التعقيم الداخلي'],['med','619','بنداً أُصلحت بدل الاستبدال','مراتب وكراسي وأسرّة'],['ops','13,920','رحلة وطلب نقل سنوياً','1,160 في الشهر'],['ops','241','مركبة ومعدة في الأسطول','وأربعة خطوط سير ثابتة'],['ops','1,318','وحدة سكنية في 7 مجمعات','يسكنها 920'],['ops','577','مكتباً محصوراً','و1,731 عهدة مسجلة'],['ops','97','موقعاً صحياً على منصة النفايات','34 مستشفى ومركزاً تخصصياً و63 مركزاً أولياً'],['sec','8,000','لوحة سلامة قياسية','وُزّعت ورُكّبت'],['sec','55','فرضية طوارئ','مع جهات خارجية معتمدة'],['sec','120','جلسة تدريب تعريفية','للمراكز والمستشفيات'],['ux','515','موقفاً للمراجعين','بعد السفلتة والفتح في 4 منشآت']];
const B=[['مخالفات التدخين','sec',[['2025',43],['2026',17]],'60%','انخفاضاً'],['المخالفات المرورية','sec',[['2025',351],['2026',200]],'43%','انخفاضاً'],['ملاحظات الأمن والسلامة','sec',[['رُصدت',77],['أُغلقت',52]],'68%','أُغلقت'],['إصلاح الأجهزة والمراتب','med',[['المرافق',13],['أُنجزت',9]],'69%','من المرافق']];
h+=css(`.nb h2{font-size:22pt;margin:3mm 0 6mm}
.nb .tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:0;border-top:2px solid #0f1d2b}
.nb .t{padding:7mm 3.5mm 7mm 0;border-bottom:1px solid var(--line)}
.nb .t .n{font:700 25pt/1.1 "Readex Pro";color:var(--ci)}.nb .t .a{font-weight:600;font-size:9.5pt;line-height:1.45;margin-top:1.5mm}.nb .t .b{font-size:8.3pt;color:var(--mute);line-height:1.45}
.nb h3{font-size:15pt;margin:13mm 0 5mm}
.nb .ba{display:grid;grid-template-columns:repeat(4,1fr);gap:4mm}
.nb .bx{background:color-mix(in srgb,var(--c) 8%,white);border-radius:4mm;padding:6mm 4.5mm}
.nb .bx h4{font-size:9.5pt;margin:0;line-height:1.4}.nb .bx .k{font:700 26pt/1.1 "Readex Pro";color:var(--ci);margin:2mm 0 0}.nb .bx .u{font-size:8.5pt;color:var(--mute);margin-bottom:3mm}
.nb .pr{display:grid;grid-template-columns:11mm 1fr 8mm;gap:2mm;align-items:center;font-size:8.5pt;color:var(--mute);margin:2.4mm 0}
.nb .pr .tr{height:10px;border-radius:99px;background:#ffffffcc;overflow:hidden}.nb .pr .tr b{display:block;height:100%;border-radius:99px}.nb .pr .v{font-weight:600;color:#0f1d2b;text-align:end}`);
h+=pg('nb',`<span class="lab" style="--c:#14709d">العام بالأرقام</span><h2>ما يقف خلف الإنجازات</h2>
<div class="tiles">${T.map(([k,n,a,b])=>`<div class="t" style="--ci:${AX[k][2]}"><div class="n">${n}</div><div class="a">${a}</div><div class="b">${b}</div></div>`).join('')}</div>
<h3>ما تغيّر عن 2025</h3><div class="ba">${B.map(([t,k,r,big,u])=>{const m=Math.max(...r.map(x=>x[1]));return `<div class="bx" style="--c:${AX[k][1]};--ci:${AX[k][2]}"><h4>${t}</h4><div class="k">${big}</div><div class="u">${u}</div>${r.map(([l,v],i)=>`<div class="pr"><span>${l}</span><div class="tr"><b style="width:${v/m*100}%;background:${i?AX[k][1]:'#aab6c2'}"></b></div><span class="v">${v}</span></div>`).join('')}</div>`}).join('')}</div>`,'العام بالأرقام');

/* axis pages */
h+=css(`.ax{padding:0 0 22mm;display:flex;flex-direction:column}
.ax .band{background:color-mix(in srgb,var(--c) 11%,white);padding:15mm 16mm 8mm;display:grid;grid-template-columns:1fr auto;gap:10mm;align-items:end}
.ax .phw{flex:1 1 auto;min-height:34mm;margin:6mm 16mm 0;border-color:color-mix(in srgb,var(--c) 55%,white);background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--c) 5%,white) 0 7px,color-mix(in srgb,var(--c) 9%,white) 7px 14px)}
.ax .no{font:600 9pt "Readex Pro";color:var(--ci)}
.ax h2{font-size:22pt;line-height:1.45;margin:2mm 0 3mm}
.ax .nm{font-size:10pt;font-weight:600;color:var(--ci);margin-bottom:2mm}
.ax .intro{font-size:10.5pt;line-height:1.75;color:#2a3d50;margin:0;max-width:125mm}
.ax .st{display:flex;flex-direction:column;gap:3mm;padding-inline-start:8mm;border-inline-start:1px solid color-mix(in srgb,var(--c) 40%,white)}.ax .st div{font-size:8.5pt;color:var(--mute)}.ax .st b{display:block;font:700 17pt/1.1 "Readex Pro";color:#0f1d2b}
.ax .in{padding:6mm 16mm 0}
.ax .feat{display:grid;grid-template-columns:repeat(3,1fr);gap:0;border-top:2px solid var(--ci)}
.ax .fc{padding:5mm 4mm 5mm 0;border-inline-end:1px solid var(--line);padding-inline-start:4mm}.ax .fc:first-child{padding-inline-start:0}.ax .fc:last-child{border:0}
.ax .fc .n{font:700 21pt/1.35 "Readex Pro";color:var(--ci)}.ax .fc .n2{font-size:8.5pt;color:var(--ci);font-weight:600;margin-top:.5mm}
.ax .fc h3{font-size:10.5pt;line-height:1.55;margin:2.5mm 0 1mm}.ax .fc .sc{font-size:8.3pt;color:var(--mute);line-height:1.5}.ax .fc p{font-size:9pt;line-height:1.6;margin:1.5mm 0 0}
.ax .on{display:inline-block;font-size:7.5pt;font-weight:600;color:var(--ci);border:1px solid var(--ci);border-radius:99px;padding:0 7px;margin-inline-start:4px;vertical-align:2px}
.ax .more{margin-top:6mm}.ax .more h4{font-size:9.5pt;color:var(--mute);margin:0 0 1mm;font-weight:600}
.ax .ls{display:grid;grid-template-columns:1fr 1fr;gap:0 8mm}
.ax .li{display:grid;grid-template-columns:auto 1fr;gap:2.5mm;padding:2.6mm 0;border-bottom:1px solid var(--line);break-inside:avoid}
.ax .li i{width:9px;height:9px;border-radius:50%;background:var(--c);margin-top:5px}.ax .li i.o{background:none;box-shadow:inset 0 0 0 1.6px var(--c)}
.ax .li b{font-size:9.6pt;font-weight:600;line-height:1.45}.ax .li em{font-style:normal;font-weight:600;color:var(--ci);font-size:9pt;white-space:nowrap}.ax .li span{display:block;font-size:8.3pt;color:var(--mute);line-height:1.45}`);
const sc1=s=>(s||'').split('؛')[0];
ORDER.forEach((k,ix)=>{const [nm,c,ci,ttl,intro,F]=AX[k],L=by(k),d=L.filter(a=>a[6]).length,fs=F.map(x=>K[x]),rest=L.filter(a=>!F.includes(a[0]));
 const hl=a=>{const p=(a[5]||'').split(' · ');return p[0]?`<div class="n">${esc(p[0])}</div>${p.length>1?`<div class="n2">${esc(p.slice(1).join(' · '))}</div>`:''}`:`<div class="n">—</div>`};
 h+=pg('ax',`<div class="band" style="--c:${c};--ci:${ci}"><div><div class="no">المحور ${ix+1} من 8</div><div class="nm">${nm}</div><h2>${ttl}</h2><p class="intro">${intro}</p></div><div class="st"><div><b>${L.length}</b>إنجازاً</div><div><b>${d}</b>مكتملاً</div><div><b>${L.length-d}</b>قيد التنفيذ</div></div></div>${phBox(k,c,ci)}
<div class="in" style="--c:${c};--ci:${ci}"><div class="feat">${fs.map(a=>`<div class="fc">${hl(a)}<h3>${esc(a[2])}${a[6]?'':'<span class="on">قيد التنفيذ</span>'}</h3><div class="sc">${esc(sc1(a[3]))}</div><p>${esc(a[4])}</p></div>`).join('')}</div>
${rest.length?`<div class="more"><h4>وأيضاً</h4><div class="ls">${rest.map(a=>`<div class="li"><i class="${a[6]?'':'o'}"></i><div><b>${esc(a[2])}</b>${a[5]?` <em>${esc(a[5])}</em>`:''}<span>${esc(sc1(a[3]))}</span></div></div>`).join('')}</div></div>`:''}</div>`,nm);
});

/* 2027 */
h+=css(`.nx h2{font-size:22pt;margin:3mm 0 2mm}.nx .sub{color:var(--mute);margin:0 0 7mm;font-size:10.5pt}
.nx .g{display:grid;grid-template-columns:1fr 1fr;gap:0 9mm}
.nx .gh{grid-column:1/-1;font:600 10pt "Readex Pro";color:var(--ci);margin:3mm 0 0;padding-bottom:1.5mm;border-bottom:1.5px solid var(--ci)}
.nx .it{padding:1.7mm 0;border-bottom:1px solid var(--line)}.nx .it b{display:block;font-size:9.8pt}.nx .it span{font-size:8.3pt;color:var(--mute)}
.nx .end{position:absolute;bottom:22mm;left:16mm;right:16mm;background:var(--navy);color:#fff;border-radius:4mm;padding:6mm 7mm;font-size:11pt;line-height:1.8}`);
h+=pg('nx',`<span class="lab" style="--c:#14709d">التطلعات</span><h2>ما نحمله إلى 2027</h2><p class="sub">${A.length-done} عملاً بدأ في 2026 ويكتمل في العام القادم.</p>
<div class="g">${ORDER.filter(k=>by(k).some(a=>!a[6])).map(k=>`<div class="gh" style="--ci:${AX[k][2]}">${AX[k][0]}</div>${by(k).filter(a=>!a[6]).map(a=>`<div class="it"><b>${esc(a[2])}</b><span>${esc(sc1(a[3]))}</span></div>`).join('')}`).join('')}</div>`,'التطلعات');


  w.document.open();
  w.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير إنجاز 2026</title><link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Readex+Pro:wght@400;500;600;700&display=swap" rel="stylesheet"><style>${CSS}</style></head><body>${h}</body></html>`);
  w.document.close();
  const go = async () => { try { await w.document.fonts.ready; await Promise.all([...w.document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))); } catch (e) { } setTimeout(() => w.print(), 400); };
  if (w.document.readyState === 'complete') go(); else w.addEventListener('load', go);
}
