// ===== مكتبة المحاضر والنماذج بهوية التجمع: تتعبأ من بيانات المشروع، بقوائم تحقق وجداول وتوقيعات، وتصدر PDF برقم مرجعي =====
import { sb, q, session, isAdmin, canDocs, today, stageOf } from './api.js';
import { $, $$, esc, ico, toast, err, modal, confirm, dateAr, money } from './ui.js';

// ---------- النماذج
// الأقسام: f حقول، c قائمة تحقق، t جدول، x نص حر. الحقل: [المفتاح، العنوان، النوع، خيارات/إلزامي]
const YN = ['نعم', 'لا', 'جزئياً'];
export const TPL = {
  site_handover: { close: 'وبناءً على ما تقدم سُلّم الموقع للمقاول خالياً من العوائق إلا ما ذُكر أعلاه، وتبدأ المدة التعاقدية من التاريخ المحدد في هذا المحضر.', name: 'محضر تسليم موقع', code: 'SH', icon: 'pin', desc: 'تسليم الموقع للمقاول وبدء المدة التعاقدية', gov: 'P-07',
    secs: [
      { t: 'f', title: 'بيانات التسليم', f: [['date', 'تاريخ التسليم', 'date', 1], ['area', 'موقع العمل داخل المنشأة', 'text', 1], ['award', 'رقم خطاب الترسية / أمر الإسناد', 'text'], ['start', 'تاريخ بدء المدة التعاقدية', 'date'], ['days', 'مدة التنفيذ (يوم)', 'number']] },
      { t: 'c', k: 'chk', title: 'ما تم تسليمه والتأكد منه', items: ['حدود الموقع وموقع العمل محددة على الطبيعة', 'المخططات المعتمدة سُلّمت للمقاول', 'نقاط التغذية (الكهرباء والمياه) محددة للمقاول', 'مسارات دخول العمالة والمواد محددة', 'منطقة التخزين والمكتب المؤقت محددة', 'اشتراطات السلامة ومكافحة العدوى (ICRA) أُبلغت للمقاول', 'تصاريح العمل اللازمة محددة', 'الأنظمة القائمة المتأثرة (الحريق، الغازات الطبية، التكييف) محددة وطريقة عزلها', 'التنسيق مع إدارة المنشأة تم'] },
      { t: 't', k: 'notes', title: 'ملاحظات على حالة الموقع عند التسليم', cols: [['n', 'الملاحظة', 3], ['loc', 'الموقع', 1.4], ['act', 'الإجراء', 2]] },
      { t: 'x', k: 'more', title: 'ملاحظات إضافية' }],
    sign: ['مهندس المشروع — إدارة الخدمات الفنية', 'ممثل المقاول', 'ممثل المنشأة'] },
  precover: { close: 'ولا تُغطى الأعمال المذكورة إلا وفق نتيجة الفحص أعلاه، وتُعاد المعاينة عند وجود ملاحظات قبل التغطية.', name: 'محضر فحص قبل التغطية', code: 'PC', icon: 'search', desc: 'الأعمال المدفونة والتمديدات قبل الصب أو التغطية', gov: 'P-08',
    secs: [
      { t: 'f', title: 'بيانات الفحص', f: [['date', 'تاريخ الفحص', 'date', 1], ['elem', 'العنصر أو المنطقة', 'text', 1], ['type', 'نوع الأعمال', ['أعمال كهربائية مدفونة', 'تمديدات صحية', 'تمديدات تكييف', 'تمديدات غازات طبية', 'تمديدات أنظمة الحريق', 'أعمال خرسانية قبل الصب', 'أعمال عزل', 'أخرى']], ['dwg', 'المخطط المرجعي', 'text']] },
      { t: 'c', k: 'chk', title: 'بنود الفحص', items: ['الأعمال مطابقة للمخططات المعتمدة', 'المواد مطابقة لطلبات اعتماد المواد المعتمدة', 'اختبار الضغط / العزل / الاستمرارية أُجري ونتيجته مقبولة', 'المسارات والمناسيب صحيحة', 'التثبيت والدعامات حسب المواصفات', 'التمييز والترقيم (Labels) منفذ', 'لا تعارض مع الخدمات الأخرى', 'الصور التوثيقية أُخذت قبل التغطية'] },
      { t: 'f', title: 'النتيجة', f: [['result', 'نتيجة الفحص', ['يُسمح بالتغطية', 'يُسمح بعد معالجة الملاحظات', 'لا يُسمح — يُعاد الفحص'], 1]] },
      { t: 't', k: 'fix', title: 'ملاحظات يجب معالجتها', cols: [['n', 'الملاحظة', 3], ['who', 'المسؤول', 1.4], ['due', 'الموعد', 1, 'date']] }],
    sign: ['مهندس المشروع', 'مهندس المقاول', 'الاستشاري (إن وجد)'] },
  material_receipt: { close: 'ويُعد هذا المحضر إثباتاً لحالة المواد عند استلامها في الموقع، ولا يُعفي المقاول من مسؤوليته عن مطابقتها وجودة تركيبها.', name: 'محضر استلام مواد', code: 'MR', icon: 'box', desc: 'مطابقة المواد الموردة للاعتماد قبل التركيب', gov: 'P-08',
    secs: [
      { t: 'f', title: 'بيانات التوريد', f: [['date', 'تاريخ الاستلام', 'date', 1], ['sub', 'رقم طلب اعتماد المادة', 'text'], ['supplier', 'المورد', 'text'], ['dn', 'رقم إشعار التسليم', 'text']] },
      { t: 't', k: 'items', title: 'المواد المستلمة', cols: [['item', 'الصنف', 2.4], ['brand', 'العلامة / الموديل', 1.6], ['qty', 'الكمية', .8, 'number'], ['unit', 'الوحدة', .8], ['ok', 'مطابق للاعتماد', 1, YN], ['n', 'ملاحظات', 1.6]] },
      { t: 'c', k: 'chk', title: 'بنود المطابقة', items: ['المواد مطابقة للعينة أو الكتالوج المعتمد', 'شهادات المنشأ والمطابقة مرفقة', 'لا تلف ظاهر في المواد أو التغليف', 'التخزين مناسب ومحمي من الشمس والرطوبة', 'تاريخ الصلاحية (إن وجد) مناسب'] },
      { t: 'f', title: 'القرار', f: [['result', 'قرار الاستلام', ['مقبولة', 'مقبولة بملاحظات', 'مرفوضة — تُسحب من الموقع'], 1]] }],
    sign: ['مهندس المشروع', 'ممثل المقاول', 'أمين المستودع / ممثل المنشأة'] },
  qty_survey: { close: 'وقد حُصرت الكميات أعلاه بحضور الطرفين على الطبيعة، وتُعتمد أساساً لإعداد المستخلص المذكور بعد مراجعة الأسعار التعاقدية.', name: 'محضر حصر كميات', code: 'QS', icon: 'ruler', desc: 'حصر الكميات المنفذة لمستخلص أو أمر تغيير', gov: 'P-09',
    secs: [
      { t: 'f', title: 'بيانات الحصر', f: [['date', 'تاريخ الحصر', 'date', 1], ['purpose', 'الغرض', ['مستخلص جارٍ', 'أمر تغيير', 'الحصر النهائي', 'أخرى'], 1], ['claim', 'رقم المستخلص', 'text'], ['from', 'الفترة من', 'date'], ['to', 'إلى', 'date']] },
      { t: 't', k: 'items', title: 'الكميات', boq: true, cols: [['code', 'البند', .8], ['title', 'الوصف', 3], ['unit', 'الوحدة', .7], ['qty', 'الكمية التعاقدية', .9, 'number'], ['done', 'المنفذ حتى تاريخه', .9, 'number'], ['n', 'ملاحظات', 1.4]] },
      { t: 'x', k: 'more', title: 'ملاحظات' }],
    sign: ['مهندس المشروع', 'ممثل المقاول', 'مدقق الكميات'] },
  suspend: { close: 'ويلتزم المقاول بالمحافظة على الموقع والأعمال المنفذة خلال مدة الإيقاف، ويُحرر محضر الاستئناف عند زوال السبب.', name: 'محضر إيقاف / استئناف أعمال', code: 'SR', icon: 'clock', desc: 'توثيق إيقاف الأعمال أو استئنافها وأثره على المدة', gov: 'P-07',
    secs: [
      { t: 'f', title: 'البيانات', f: [['type', 'النوع', ['إيقاف أعمال', 'استئناف أعمال'], 1], ['date', 'التاريخ', 'date', 1], ['scope', 'الأعمال المشمولة', 'text', 1], ['reason', 'السبب', ['طلب المنشأة لظروف التشغيل', 'ملاحظات سلامة', 'تعارض مع أعمال أخرى', 'انتظار اعتماد أو قرار', 'ظروف خاصة بالمقاول', 'أخرى']], ['days', 'الأثر المتوقع على المدة (يوم)', 'number'], ['count', 'تُحتسب المدة ضمن مدة العقد؟', ['لا — تمديد بقدر مدة الإيقاف', 'نعم — على حساب المقاول', 'يُحدد لاحقاً']]] },
      { t: 'x', k: 'why', title: 'تفاصيل السبب' },
      { t: 'c', k: 'chk', title: 'عند الإيقاف أو الاستئناف', items: ['حالة الأعمال موثقة بالصور', 'الموقع مؤمَّن وآمن', 'المواد والمعدات محمية', 'الأنظمة القائمة أُعيدت للتشغيل الآمن'] }],
    sign: ['مهندس المشروع', 'ممثل المقاول', 'ممثل المنشأة', 'اعتماد رئيس قسم المشاريع'] },
  initial_handover: { close: 'وبناءً على المعاينة أعلاه قررت اللجنة ما هو مبيّن في القرار، ويلتزم المقاول بمعالجة الملاحظات خلال المدد المحددة، وتبدأ فترة الضمان من التاريخ المذكور.', name: 'محضر الاستلام الابتدائي', code: 'IH', icon: 'check', desc: 'معاينة اللجنة واستلام المشروع وبدء الضمان', gov: 'P-10',
    secs: [
      { t: 'f', title: 'بيانات المعاينة', f: [['date', 'تاريخ المعاينة', 'date', 1], ['notice', 'تاريخ إشعار المقاول بالإنجاز', 'date'], ['pct', 'نسبة الإنجاز المعاينة %', 'number'], ['committee', 'لجنة الاستلام', 'textarea']] },
      { t: 'c', k: 'chk', title: 'ما تمت معاينته', items: ['الأعمال منفذة حسب المخططات والمواصفات', 'الاختبارات والتشغيل التجريبي للأنظمة تمت بنجاح', 'مخططات التنفيذ الفعلي (As-Built) سُلّمت', 'كتيبات التشغيل والصيانة سُلّمت', 'شهادات الضمان سُلّمت', 'تدريب فريق التشغيل تم', 'قطع الغيار والمفاتيح سُلّمت', 'نظافة الموقع وإزالة المخلفات', 'شهادات الجهات المختصة (الدفاع المدني وغيره) إن لزمت'] },
      { t: 't', k: 'snags', title: 'ملاحظات الاستلام', cols: [['n', 'الملاحظة', 3], ['loc', 'الموقع', 1.2], ['who', 'المسؤول', 1.2], ['days', 'مدة المعالجة (يوم)', .9, 'number']] },
      { t: 'f', title: 'القرار', f: [['result', 'قرار اللجنة', ['استلام ابتدائي دون ملاحظات', 'استلام ابتدائي مع معالجة الملاحظات خلال المدة المحددة', 'عدم الاستلام — تُعاد المعاينة'], 1], ['wstart', 'تاريخ بدء فترة الضمان', 'date'], ['wmonths', 'مدة الضمان (شهر)', 'number']] }],
    sign: ['رئيس اللجنة', 'عضو اللجنة', 'عضو اللجنة', 'ممثل المقاول', 'ممثل المنشأة'] },
  final_handover: { close: 'وبناءً على المعاينة أعلاه قررت اللجنة ما هو مبيّن في القرار، ويُستكمل الإفراج عن الضمانات وفق الأنظمة والعقد.', name: 'محضر الاستلام النهائي', code: 'FH', icon: 'stamp', desc: 'بعد انتهاء الضمان والإفراج عن الضمانات', gov: 'P-10',
    secs: [
      { t: 'f', title: 'بيانات المعاينة', f: [['date', 'تاريخ المعاينة', 'date', 1], ['ih', 'تاريخ الاستلام الابتدائي', 'date'], ['wend', 'تاريخ نهاية فترة الضمان', 'date']] },
      { t: 'c', k: 'chk', title: 'ما تمت معاينته', items: ['ملاحظات الاستلام الابتدائي عولجت جميعها', 'لا عيوب ظهرت خلال فترة الضمان، أو عولجت', 'الصيانة خلال فترة الضمان نُفذت حسب العقد', 'الضمانات طويلة المدى (العزل، المعدات) سُلّمت', 'لا مطالبات قائمة على المقاول'] },
      { t: 't', k: 'snags', title: 'ملاحظات (إن وجدت)', cols: [['n', 'الملاحظة', 3], ['who', 'المسؤول', 1.4], ['due', 'الموعد', 1, 'date']] },
      { t: 'f', title: 'القرار', f: [['result', 'قرار اللجنة', ['استلام نهائي — يُفرج عن الضمان', 'استلام نهائي بعد معالجة الملاحظات', 'تأجيل الاستلام النهائي'], 1]] }],
    sign: ['رئيس اللجنة', 'عضو اللجنة', 'عضو اللجنة', 'ممثل المقاول'] },
  ops_handover: { close: 'وبتوقيع هذا المحضر تنتقل مسؤولية تشغيل المساحات والأنظمة المذكورة إلى الجهة المستلمة، وتبقى التزامات الضمان على المقاول وفق العقد.', name: 'محضر تسليم للتشغيل', code: 'OH', icon: 'hospital', desc: 'تسليم المساحات والأنظمة للمنشأة المشغلة', gov: 'P-10',
    secs: [
      { t: 'f', title: 'بيانات التسليم', f: [['date', 'تاريخ التسليم', 'date', 1], ['to', 'الجهة المستلمة (القسم في المنشأة)', 'text', 1], ['what', 'المساحات والأنظمة المسلّمة', 'textarea', 1]] },
      { t: 'c', k: 'chk', title: 'ما تم تسليمه', items: ['الأنظمة تعمل وجُرّبت بحضور المستلم', 'التدريب على التشغيل تم', 'أدلة التشغيل وجداول الصيانة سُلّمت (دليل المنشأة R-42)', 'المفاتيح وبطاقات الدخول سُلّمت', 'الأصول سُجّلت ورُمّزت في نظام إدارة الأصول', 'أرقام التواصل للضمان والطوارئ سُلّمت', 'طريقة بلاغ الأعطال خلال الضمان شُرحت'] },
      { t: 't', k: 'assets', title: 'الأصول والمعدات المسلّمة', cols: [['item', 'الصنف', 2.2], ['loc', 'الموقع', 1.4], ['sn', 'الرقم التسلسلي / رقم الأصل', 1.6], ['w', 'الضمان حتى', 1, 'date']] }],
    sign: ['مهندس المشروع', 'ممثل المنشأة المستلم', 'مدير المرفق', 'ممثل المقاول'] },
};
// نماذج قائمة في «التقارير الفنية والمحاضر» تُفتح في محررها
const TREP = [['meeting', 'محضر اجتماع', 'users', 'جدول الأعمال والقرارات والمكلّفين'], ['visit', 'تقرير زيارة ميدانية', 'pin', 'المشاهدات والصور والتوصيات'], ['weekly', 'تقرير أسبوعي', 'calendar', 'ما تم ونسبة الإنجاز'], ['monthly', 'تقرير شهري', 'chart', 'ملخص الشهر'], ['incident', 'بلاغ / ملاحظة عاجلة', 'alert', 'حادث أو ملاحظة سلامة']];
const ST = { draft: ['مسودة', 'skel'], final: ['معتمد', 'full'], cancelled: ['ملغى', 'bad'] };
const days = (a, b) => a && b ? Math.round((new Date(b) - new Date(a)) / 864e5) : null;
const pinfo = p => { const end = p?.revised_end_date || p?.end_date, d = days(p?.start_date, end);
  return [['اسم المشروع', p?.name, 'w'], ['رقم المشروع', p?.ref], ['المنشأة', p?._fac || p?.facility], ['نوع المشروع', p?.type], ['المرحلة', p?.stage ? stageOf(p.stage).ar : ''],
    ['المقاول', p?.contractor], ['قيمة العقد', +p?.contract_value ? money(p.contract_value) + ' ر.س (قبل الضريبة)' : ''], ['تاريخ المباشرة', p?.start_date ? dateAr(p.start_date) : ''],
    [p?.revised_end_date ? 'تاريخ الانتهاء (المعدّل)' : 'تاريخ الانتهاء التعاقدي', end ? dateAr(end) : ''], ['مدة التنفيذ', d ? `${d} يوماً${p?.extra_days ? ` (منها ${p.extra_days} تمديد)` : ''}` : ''], ['نسبة الإنجاز الفعلي', p?.progress_actual != null && p?.stage === 'execution' ? Math.round(p.progress_actual) + '٪' : ''],
    ['مهندس المشروع', p?._eng || p?.engineer_name]]; };
async function project(id) { if (!id) return null; const p = await q(sb.from('projects').select('id,name,ref,type,stage,facility,facility_id,contractor,contract_value,start_date,end_date,revised_end_date,extra_days,progress_actual,engineer_id,engineer_name').eq('id', id).maybeSingle()); if (!p) return null;
  const [f, e] = await Promise.all([p.facility_id ? q(sb.from('facilities').select('name').eq('id', p.facility_id).maybeSingle()).catch(() => null) : null, p.engineer_id ? q(sb.from('profiles').select('full_name').eq('id', p.engineer_id).maybeSingle()).catch(() => null) : null]);
  return { ...p, _fac: f?.name || p.facility || '', _eng: e?.full_name || p.engineer_name || '' }; }

// ---------- المكتبة: اختيار النموذج
export async function mountMinutes(root, sub, params) {
  if (sub === 'new') return editor(root, null, params);
  if (sub && /^\d+$/.test(sub)) return editor(root, +sub, params);
  const pid = params.get('p') || '';
  const L = await q(sb.from('minutes').select('id,kind,ref_no,title,doc_date,status,project_id,created_by,projects(name)').order('doc_date', { ascending: false }).order('id', { ascending: false }).limit(60)).catch(() => []);
  root.innerHTML = `<div class="toolbar"><h1 class="pagetitle">${ico('file')} المحاضر والنماذج</h1></div>
    <p class="muted m0">كل محضر يُعبأ من بيانات المشروع تلقائياً، بقائمة تحقق وتوقيعات، ويُصدر PDF بهوية التجمع ورقم مرجعي متسلسل عند الاعتماد.</p>
    ${library(pid)}
    <div class="pcard mt12"><h2>آخر المحاضر</h2>${listHtml(L, true)}</div>`;
  bindLib(root, pid);
}
const library = pid => `<div class="mn-lib">${Object.entries(TPL).map(([k, t]) => `<button type="button" class="mn-t" data-new="${k}"><span class="mn-ti">${ico(t.icon)}</span><b>${t.name}</b><small>${t.desc}</small><em>${t.code}</em></button>`).join('')}
  ${TREP.map(([k, n, i, d]) => `<a class="mn-t alt" href="#/treport/new?${pid ? 'p=' + pid + '&' : ''}k=${k}"><span class="mn-ti">${ico(i)}</span><b>${n}</b><small>${d}</small><em>تقرير</em></a>`).join('')}</div>`;
const listHtml = (L, withP) => L.length ? `<div class="tblwrap"><table class="lst"><thead><tr><th>المحضر</th>${withP ? '<th>المشروع</th>' : ''}<th>التاريخ</th><th>الرقم المرجعي</th><th>الحالة</th></tr></thead><tbody>${L.map(m => `<tr data-open="${m.id}" style="cursor:pointer"><td><b>${esc(TPL[m.kind]?.name || m.title)}</b>${m.title && m.title !== TPL[m.kind]?.name ? `<div class="muted small">${esc(m.title)}</div>` : ''}</td>${withP ? `<td>${esc(m.projects?.name || '—')}</td>` : ''}<td>${dateAr(m.doc_date)}</td><td dir="ltr" style="text-align:right">${esc(m.ref_no || '—')}</td><td><span class="badge ${ST[m.status][1]}">${ST[m.status][0]}</span></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">لا محاضر بعد.</p>';
function bindLib(root, pid) {
  $$('[data-new]', root).forEach(b => b.onclick = async () => { let p = pid; if (!p) { const { pickProject } = await import('./create.js'); const r = await pickProject({ title: 'المحضر لأي مشروع؟' }); if (!r?.id) return; p = r.id; } location.hash = `#/minutes/new?k=${b.dataset.new}&p=${p}`; });
  $$('[data-open]', root).forEach(r => r.onclick = () => location.hash = '#/minutes/' + r.dataset.open);
}
// تبويب المشروع
export async function projectMinutes(t, p) {
  const L = await q(sb.from('minutes').select('id,kind,ref_no,title,doc_date,status,created_by').eq('project_id', p.id).order('doc_date', { ascending: false })).catch(() => []);
  t.innerHTML = `<div class="pcard"><div class="toolbar m0"><h2 class="m0">المحاضر والنماذج <span class="muted">(${L.length})</span></h2></div><p class="muted small">اختر النموذج — يُعبأ باسم المشروع والمنشأة والمقاول والمهندس تلقائياً.</p>${canDocs() ? library(p.id) : ''}</div><div class="pcard mt12"><h2>محاضر المشروع</h2>${listHtml(L, false)}</div>`;
  bindLib(t, p.id);
}

// ---------- المحرر
async function editor(root, id, params, st = null) {
  let m = st || (id ? await q(sb.from('minutes').select('*').eq('id', id).maybeSingle()) : { kind: params.get('k'), project_id: params.get('p') || null, doc_date: today(), data: {}, status: 'draft', created_by: session.user.id });
  if (!m) { root.innerHTML = '<div class="empty-boq">المحضر غير موجود.</div>'; return; }
  const T = TPL[m.kind]; if (!T) { root.innerHTML = '<div class="empty-boq">نموذج غير معروف.</div>'; return; }
  const P = m._P !== undefined ? m._P : await project(m.project_id);
  const D = m.data || {}; D.f ||= {}; D.c ||= {}; D.t ||= {}; D.s ||= T.sign.map(r => ({ r, n: '' })); D.x ||= {};
  if (!id && !st) { D.f.date ||= today(); if (P?._eng) D.s[0].n ||= P._eng; }
  const ro = m.status === 'final' && !isAdmin() || (id && !(isAdmin() || m.created_by === session.user.id || P?.engineer_id === session.user.id)) || m.status === 'cancelled';
  const lock = m.status === 'final';
  const dis = ro || lock ? 'disabled' : '';
  const fld = ([k, l, ty, req]) => { const v = D.f[k] ?? ''; const opts = Array.isArray(ty) ? ty : null;
    return `<label class="fld ${ty === 'textarea' ? 'wide' : ''}"><span>${l}${req ? ' *' : ''}</span>${opts ? `<select data-f="${k}" ${dis}><option value="">—</option>${opts.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` : ty === 'textarea' ? `<textarea data-f="${k}" rows="3" ${dis}>${esc(v)}</textarea>` : `<input data-f="${k}" type="${ty === 'number' ? 'number' : ty === 'date' ? 'date' : 'text'}" value="${esc(v)}" ${dis}>`}</label>`; };
  const cell = (c, v, ri, k) => { const [ck, , , ty] = c; const opts = Array.isArray(ty) ? ty : null; return `<td>${opts ? `<select data-tc="${k}:${ri}:${ck}" ${dis}><option value=""></option>${opts.map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>` : `<input data-tc="${k}:${ri}:${ck}" type="${ty === 'number' ? 'number' : ty === 'date' ? 'date' : 'text'}" value="${esc(v ?? '')}" ${dis}>`}</td>`; };
  const sec = (s, i) => {
    if (s.t === 'f') return `<section class="mn-sec"><h3>${s.title}</h3><div class="pgrid">${s.f.map(fld).join('')}</div></section>`;
    if (s.t === 'x') return `<section class="mn-sec"><h3>${s.title}</h3><textarea data-x="${s.k}" rows="3" ${dis}>${esc(D.x[s.k] || '')}</textarea></section>`;
    if (s.t === 'c') { const A = D.c[s.k] ||= {}; const n = s.items.filter((_, j) => A[j]?.v).length;
      return `<section class="mn-sec"><div class="mn-sh"><h3>${s.title}</h3><small class="muted">${n} من ${s.items.length}</small>${dis ? '' : `<button type="button" class="btn sm ghost" data-allok="${s.k}">${ico('check')} الكل مطابق</button>`}</div><div class="mn-ck">${s.items.map((it, j) => `<div class="mn-ci"><span class="mn-cn">${j + 1}</span><span class="mn-ct">${esc(it)}</span><span class="mn-seg">${[['y', '✓ مطابق'], ['n', '✗ غير مطابق'], ['na', '— لا ينطبق']].map(([v, l]) => `<button type="button" data-ck="${s.k}:${j}:${v}" class="${A[j]?.v === v ? 'on ' + v : ''}" ${dis}>${l}</button>`).join('')}</span><input data-cn="${s.k}:${j}" placeholder="ملاحظة" value="${esc(A[j]?.n || '')}" ${dis}></div>`).join('')}</div></section>`; }
    if (s.t === 't') { const R = D.t[s.k] ||= [{}];
      return `<section class="mn-sec"><div class="mn-sh"><h3>${s.title}</h3>${s.boq && !dis ? `<button type="button" class="btn sm ghost" data-boq="${s.k}">${ico('coins')} تعبئة من جدول الكميات</button>` : ''}</div><div class="tblwrap"><table class="mn-tb"><thead><tr><th>#</th>${s.cols.map(c => `<th style="width:${c[2] * 10}%">${c[1]}</th>`).join('')}${dis ? '' : '<th></th>'}</tr></thead><tbody>${R.map((r, ri) => `<tr><td class="c">${ri + 1}</td>${s.cols.map(c => cell(c, r[c[0]], ri, s.k)).join('')}${dis ? '' : `<td><button type="button" class="mn-x" data-rm="${s.k}:${ri}" aria-label="حذف">✕</button></td>`}</tr>`).join('')}</tbody></table></div>${dis ? '' : `<button type="button" class="btn sm" data-add="${s.k}">＋ سطر</button>`}</section>`; }
    return ''; };
  root.innerHTML = `<div class="phead"><div class="crumb"><a href="#/minutes">المحاضر والنماذج</a><span class="sep">‹</span>${P ? `<a href="#/project/${P.id}/minutes">${esc(P.name)}</a><span class="sep">‹</span>` : ''}<span>${T.name}</span></div></div>
    <div class="mn">
      <div class="mn-head"><div><small>${T.code} · ${T.gov ? 'الإجراء الحاكم ' + T.gov : ''}</small><h1>${T.name}</h1><span class="badge ${ST[m.status][1]}">${ST[m.status][0]}</span>${m.ref_no ? ` <span class="mn-ref" dir="ltr">${esc(m.ref_no)}</span>` : ''}</div>
        <div class="mn-pi">${pinfo(P).map(([l, v, w]) => `<div class="${w ? 'w' : ''}"><small>${l}</small><b>${esc(v || '—')}</b></div>`).join('')}</div></div>
      ${lock ? `<div class="alert ok small">${ico('check')} المحضر معتمد ولا يُعدَّل${isAdmin() ? ' — تستطيع إرجاعه مسودة' : ''}. اطبعه أو صدّره PDF.</div>` : ''}
      <label class="fld"><span>عنوان مختصر (اختياري)</span><input id="mnTitle" value="${esc(m.title || '')}" placeholder="مثال: ${esc(T.name)} — الدور الأرضي" ${dis}></label>
      ${T.secs.map(sec).join('')}
      <section class="mn-sec"><h3>التوقيعات</h3><div class="mn-sg">${D.s.map((s, i) => `<div><input data-sr="${i}" value="${esc(s.r)}" ${dis}><input data-sn="${i}" value="${esc(s.n)}" placeholder="الاسم" ${dis}><span>التوقيع: ____________</span></div>`).join('')}</div>${dis ? '' : `<button type="button" class="btn sm" id="mnSg">＋ توقيع</button>`}</section>
      <div class="mn-bar">${ro || lock ? '' : `<button class="btn" id="mnSave">${ico('check')} حفظ مسودة</button><button class="btn primary" id="mnFinal">${ico('stamp')} اعتماد وإصدار الرقم</button>`}<button class="btn" id="mnPdf">${ico('print')} PDF</button>${lock && isAdmin() ? `<button class="btn ghost" id="mnBack">إرجاع مسودة</button>` : ''}${id && m.status === 'draft' && !ro ? `<button class="btn ghost" id="mnDel">حذف</button>` : ''}</div>
    </div>`;
  // جمع القيم
  const read = () => { $$('[data-f]', root).forEach(e => D.f[e.dataset.f] = e.value); $$('[data-x]', root).forEach(e => D.x[e.dataset.x] = e.value);
    $$('[data-cn]', root).forEach(e => { const [k, j] = e.dataset.cn.split(':'); ((D.c[k] ||= {})[j] ||= {}).n = e.value; });
    $$('[data-tc]', root).forEach(e => { const [k, ri, ck] = e.dataset.tc.split(':'); ((D.t[k] ||= [])[+ri] ||= {})[ck] = e.value; });
    $$('[data-sr]', root).forEach(e => D.s[+e.dataset.sr].r = e.value); $$('[data-sn]', root).forEach(e => D.s[+e.dataset.sn].n = e.value); m.title = $('#mnTitle', root).value.trim(); };
  $$('[data-ck]', root).forEach(b => b.onclick = () => { const [k, j, v] = b.dataset.ck.split(':'); read(); const o = ((D.c[k] ||= {})[j] ||= {}); o.v = o.v === v ? '' : v; const seg = b.parentElement; $$('button', seg).forEach(x => x.className = x === b && o.v ? 'on ' + v : ''); const sh = b.closest('.mn-sec').querySelector('.mn-sh small'); const sc = T.secs.find(s => s.k === k); if (sh && sc) sh.textContent = `${sc.items.filter((_, i) => D.c[k][i]?.v).length} من ${sc.items.length}`; });
  $$('[data-allok]', root).forEach(b => b.onclick = () => { const k = b.dataset.allok, sc = T.secs.find(s => s.k === k); read(); sc.items.forEach((_, j) => { ((D.c[k] ||= {})[j] ||= {}).v = 'y'; }); $$(`[data-ck^="${k}:"]`, root).forEach(x => { const v = x.dataset.ck.split(':')[2]; x.className = v === 'y' ? 'on y' : ''; }); const sh = b.closest('.mn-sec').querySelector('.mn-sh small'); if (sh) sh.textContent = `${sc.items.length} من ${sc.items.length}`; });
  const rerender = () => editor(root, id, params, { ...m, data: D, _P: P }); // المستدعي يقرأ القيم قبل التعديل
  $$('[data-add]', root).forEach(b => b.onclick = () => { read(); (D.t[b.dataset.add] ||= []).push({}); rerender(); });
  $$('[data-rm]', root).forEach(b => b.onclick = () => { const [k, ri] = b.dataset.rm.split(':'); read(); D.t[k].splice(+ri, 1); if (!D.t[k].length) D.t[k].push({}); rerender(); });
  const sg = $('#mnSg', root); if (sg) sg.onclick = () => { read(); D.s.push({ r: 'عضو', n: '' }); rerender(); };
  $$('[data-boq]', root).forEach(b => b.onclick = async () => { if (!P) return toast('المحضر بلا مشروع', 'bad'); try { const L = await q(sb.rpc('c_boq_lines', { p: P.id })); if (!L?.length) return toast('لا جدول كميات معتمد أو مطروح لهذا المشروع', 'bad');
    read(); D.t[b.dataset.boq] = L.map(l => ({ code: l.code || '', title: l.title || '', unit: l.unit || '', qty: l.qty ?? '', done: '', n: '' })); toast(`عُبّئ ${L.length} بنداً من جدول الكميات`); rerender(); } catch (e) { err(e); } });
  const save = async status => { read();
    const miss = T.secs.filter(s => s.t === 'f').flatMap(s => s.f).filter(f => f[3] && !String(D.f[f[0]] || '').trim());
    if (status === 'final' && miss.length) return toast('أكمل الحقول الإلزامية: ' + miss.map(f => f[1]).join('، '), 'bad'), null;
    if (status === 'final') { const unc = T.secs.filter(s => s.t === 'c').reduce((a, s) => a + s.items.filter((_, j) => !D.c[s.k]?.[j]?.v).length, 0);
      if (unc && !await confirm(`${unc} من بنود قوائم التحقق بلا إجابة. الاعتماد يصدر رقماً مرجعياً ولا يُعدَّل بعده. متابعة؟`, 'اعتماد')) return null;
      if (!D.s.some(s => s.n.trim())) return toast('اكتب اسماً واحداً على الأقل في التوقيعات', 'bad'), null; }
    const row = { project_id: m.project_id, kind: m.kind, title: m.title || '', doc_date: D.f.date || today(), data: D, status };
    try { const r = id ? await q(sb.from('minutes').update(row).eq('id', id).select('*').single()) : await q(sb.from('minutes').insert({ ...row, created_by: session.user.id }).select('*').single());
      toast(status === 'final' ? `اعتُمد المحضر برقم ${r.ref_no}` : 'حُفظت المسودة'); return r; } catch (e) { err(e); return null; } };
  const sv = $('#mnSave', root); if (sv) sv.onclick = async () => { const r = await save('draft'); if (r && !id) location.hash = '#/minutes/' + r.id; };
  const fn = $('#mnFinal', root); if (fn) fn.onclick = async () => { const r = await save('final'); if (r) { if (!id) location.hash = '#/minutes/' + r.id; else editor(root, id, params); } };
  $('#mnPdf', root).onclick = async () => { read(); await pdf({ ...m, data: D }, T, P); };
  const bk = $('#mnBack', root); if (bk) bk.onclick = async () => { if (!await confirm('إرجاع المحضر مسودة؟ يبقى رقمه المرجعي، ويمكن تعديله ثم اعتماده من جديد.', 'إرجاع')) return; try { await q(sb.from('minutes').update({ status: 'draft' }).eq('id', id)); editor(root, id, params); } catch (e) { err(e); } };
  const dl = $('#mnDel', root); if (dl) dl.onclick = async () => { if (!await confirm('حذف هذه المسودة؟', 'حذف', true)) return; try { await q(sb.from('minutes').delete().eq('id', id)); location.hash = P ? `#/project/${P.id}/minutes` : '#/minutes'; } catch (e) { err(e); } };
}

// ---------- PDF بهوية التجمع: كليشة رسمية، بطاقة المشروع، جداول بحدود، قائمة تحقق بمربعات، وجدول توقيعات
async function pdf(m, T, P) {
  const { prepDoc, openDoc } = await import('./pdfdoc.js'); const win = prepDoc(); if (!win) return;
  const { issueDoc } = await import('./docctl.js'); const code = await issueDoc({ kind: 'min', ref: m.id || '', title: T.name + (P ? ' — ' + P.name : '') });
  const D = m.data, dt = D.f.date || m.doc_date, final = m.status === 'final';
  const hij = d => { try { return new Date(d).toLocaleDateString('ar-SA-u-ca-islamic-umalqura-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' }); } catch (e) { return ''; } };
  const val = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? dateAr(v) : esc(v || '').replace(/\n/g, '<br>');
  const fcode = 'AHC-TSD-PRJ-F-' + T.code;
  // جدول «عنوان | قيمة» بعمودين من الأزواج
  const kv = (rows) => { const out = []; let buf = []; rows.forEach(r => { if (r[2] === 'w') { if (buf.length) { out.push(buf); buf = []; } out.push([r]); } else { buf.push(r); if (buf.length === 2) { out.push(buf); buf = []; } } }); if (buf.length) out.push(buf);
    return `<table class="kv">${out.map(row => `<tr>${row.length === 1 ? `<th>${row[0][0]}</th><td colspan="3">${row[0][1] || '—'}</td>` : row.map(([l, v]) => `<th>${l}</th><td>${v || '—'}</td>`).join('')}</tr>`).join('')}</table>`; };
  let sn = 0; const H = t => `<h2><span>${++sn}</span>${t}</h2>`;
  const box = v => v ? '☑' : '☐';
  const body = `${final ? '' : '<div class="wm">مسودة</div>'}
    <table class="kl"><tr>
      <td class="kl-r"><img src="%%LOGO%%" alt=""><div><b>تجمع الأحساء الصحي</b><span>إدارة الخدمات الفنية</span><span>قسم المشاريع</span></div></td>
      <td class="kl-c"><h1>${esc(T.name)}</h1><span dir="ltr">${fcode} · Rev. 1.0</span>${T.gov ? `<span>الإجراء الحاكم: ${T.gov}</span>` : ''}</td>
      <td class="kl-l"><table><tr><th>الرقم المرجعي</th><td dir="ltr">${esc(m.ref_no || '— مسودة —')}</td></tr><tr><th>التاريخ</th><td>${dateAr(dt)}</td></tr><tr><th>الموافق</th><td>${hij(dt)}</td></tr></table></td>
    </tr></table>
    ${m.title ? `<p class="mt">${esc(m.title)}</p>` : ''}
    ${H('بيانات المشروع')}${kv(pinfo(P).map(([l, v, w]) => [l, esc(v || ''), w]))}
    ${T.secs.map(s => {
      if (s.t === 'f') { const rows = s.f.filter(f => String(D.f[f[0]] ?? '').trim()).map(f => [f[1], val(D.f[f[0]]), f[2] === 'textarea' ? 'w' : '']); return rows.length ? H(s.title) + kv(rows) : ''; }
      if (s.t === 'x') return D.x[s.k] ? H(s.title) + `<div class="tx">${val(D.x[s.k])}</div>` : '';
      if (s.t === 'c') return H(s.title) + `<table class="ck"><thead><tr><th class="c">م</th><th>البند</th><th class="c">مطابق</th><th class="c">غير مطابق</th><th class="c">لا ينطبق</th><th>ملاحظات</th></tr></thead><tbody>${s.items.map((it, j) => { const a = D.c[s.k]?.[j] || {}; return `<tr><td class="c">${j + 1}</td><td>${esc(it)}</td><td class="c y">${box(a.v === 'y')}</td><td class="c n">${box(a.v === 'n')}</td><td class="c">${box(a.v === 'na')}</td><td>${esc(a.n || '')}</td></tr>`; }).join('')}</tbody></table>`;
      if (s.t === 't') { const R0 = (D.t[s.k] || []).filter(r => Object.values(r).some(v => String(v || '').trim())); const R = R0.length ? R0 : [{}, {}];
        return H(s.title) + `<table class="tb"><thead><tr><th class="c">م</th>${s.cols.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${R.map((r, i) => `<tr><td class="c">${i + 1}</td>${s.cols.map(c => `<td class="${c[3] === 'number' ? 'num' : ''}">${c[3] === 'date' && r[c[0]] ? dateAr(r[c[0]]) : esc(r[c[0]] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`; }
      return ''; }).join('')}
    ${T.close ? `<p class="cl">${T.close}</p>` : ''}
    <div class="sgw">${H('التوقيعات')}<table class="sg"><thead><tr><th class="c">م</th><th>الصفة</th><th>الاسم</th><th>التوقيع</th><th>التاريخ</th></tr></thead><tbody>${D.s.map((s2, i) => `<tr><td class="c">${i + 1}</td><td>${esc(s2.r)}</td><td><b>${esc(s2.n || '')}</b></td><td></td><td></td></tr>`).join('')}</tbody></table></div>`;
  openDoc({ win, title: T.name + (m.ref_no ? ' ' + m.ref_no : ''), body, docCode: code, footC: `${fcode} · ${m.ref_no || 'مسودة'}`, css: `
    .wm{position:fixed;top:50%;left:50%;width:120mm;text-align:center;font-size:90pt;font-weight:800;color:rgba(192,57,43,.06);transform:translate(-50%,-50%) rotate(-30deg);z-index:0;pointer-events:none;white-space:nowrap}
    .kl{width:100%;border-collapse:collapse;border:1.5px solid #153E5C;margin-bottom:10px;table-layout:fixed}.kl td{vertical-align:middle;padding:8px 10px}
    .kl-r{width:31%;border-left:1px solid #CBD5DF}.kl-r img{height:44px;display:block;margin:0 0 4px}.kl-r div{display:flex;flex-direction:column;font-size:8pt;color:#5B6B7A;line-height:1.5}.kl-r b{font-size:10pt;color:#153E5C}
    .kl-c{text-align:center;border-left:1px solid #CBD5DF}.kl-c h1{margin:0 0 4px;font-size:16pt;color:#153E5C}.kl-c span{display:block;font-size:8pt;color:#5B6B7A}
    .kl-l{width:33%;padding:4px!important}.kl-l table{width:100%;border-collapse:collapse;font-size:8.5pt}.kl-l th{background:#EAF3F9;color:#153E5C;text-align:right;padding:3px 6px;width:40%;white-space:nowrap;font-size:8pt;border:1px solid #DCE5EC;font-weight:700}.kl-l td{padding:3px 6px;border:1px solid #DCE5EC;font-weight:700;color:#153E5C}
    .mt{font-weight:700;color:#153E5C;margin:0 0 6px;font-size:11pt}
    h2{display:flex;align-items:center;gap:6px;font-size:11pt;color:#fff;background:#153E5C;margin:12px 0 0;padding:4px 10px;border-radius:4px 4px 0 0;break-after:avoid}h2 span{background:#27A8DF;border-radius:50%;width:18px;height:18px;display:inline-grid;place-items:center;font-size:8.5pt}
    table.kv,table.ck,table.tb,table.sg{width:100%;border-collapse:collapse;font-size:9.5pt;position:relative;z-index:1}
    table.kv{table-layout:fixed}table.kv th{background:#F1F6FA;color:#153E5C;text-align:right;font-weight:700;width:19%;padding:5px 8px;border:1px solid #CBD5DF;font-size:8.5pt;line-height:1.4}table.kv td{padding:5px 8px;border:1px solid #CBD5DF;width:32%}
    table.ck th,table.tb th,table.sg th{background:#EAF3F9;color:#153E5C;padding:5px 6px;text-align:right;border:1px solid #CBD5DF;font-size:9pt}
    table.ck td,table.tb td,table.sg td{border:1px solid #CBD5DF;padding:5px 6px;vertical-align:top}
    td.c,th.c{text-align:center!important;width:30px}table.ck td.c,table.ck th.c{width:64px;white-space:nowrap}table.ck td.c{font-size:12pt;line-height:1}table.ck td.c:first-child{font-size:9.5pt;width:30px}table.ck td.y{color:#0F7B5F}table.ck td.n{color:#C0392B}
    td.num{text-align:left;direction:ltr}table.tb tbody tr{height:24px}
    .tx{border:1px solid #CBD5DF;border-top:0;padding:8px 10px;font-size:10pt;line-height:1.9;min-height:40px}
    .cl{margin:12px 0 0;padding:8px 12px;border-right:3px solid #27A8DF;background:#F7FAFC;font-size:9.5pt;line-height:1.9}
    .sgw{break-inside:avoid}table.sg td{height:34px;vertical-align:middle}table.sg td:nth-child(4){width:24%}table.sg td:nth-child(5){width:15%}
    tr{break-inside:avoid}` });
}
