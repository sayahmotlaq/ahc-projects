-- ===== 0112 (update170): صفحة «تقرير الإنجازات» #/achievements — إنجازات الإدارة منذ الانتقال للصحة القابضة بمحاورها،
-- والأرقام الناقصة التي يعبّئها مدير الإدارة ورؤساء الأقسام، وربط إنجازات السلة بالتقرير.
create table if not exists public.report_achievements (
  id bigserial primary key,
  report text not null default 'holding-2026',
  key text not null,
  axis text not null check (axis in ('ux','acc','cap','ops','dig')),
  sort int not null default 0,
  title text not null,
  scope text not null default '',
  detail text not null default '',
  headline text not null default '',
  status text not null default 'done' check (status in ('done','ongoing')),
  inbox_id bigint,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (report, key)
);
alter table public.report_achievements enable row level security;
drop policy if exists ra_read on public.report_achievements;
create policy ra_read on public.report_achievements for select to authenticated using (public.can_read());
drop policy if exists ra_write on public.report_achievements;
create policy ra_write on public.report_achievements for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.report_achievements to authenticated;
grant usage on sequence public.report_achievements_id_seq to authenticated;

create table if not exists public.report_figures (
  id bigserial primary key,
  report text not null default 'holding-2026',
  sort int not null,
  axis text not null default '',
  item text not null,
  needed text not null default '',
  unit_code text,
  achievement_key text,
  value text not null default '',
  note text not null default '',
  status text not null default 'todo' check (status in ('todo','doing','done')),
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (report, sort)
);
alter table public.report_figures enable row level security;
drop policy if exists rf_read on public.report_figures;
create policy rf_read on public.report_figures for select to authenticated using (public.can_read());
drop policy if exists rf_write on public.report_figures;
create policy rf_write on public.report_figures for update to authenticated
  using (public.is_admin() or public.my_role() = 'head') with check (public.is_admin() or public.my_role() = 'head');
drop policy if exists rf_ins on public.report_figures;
create policy rf_ins on public.report_figures for insert to authenticated with check (public.is_admin());
grant select, insert, update on public.report_figures to authenticated;
grant usage on sequence public.report_figures_id_seq to authenticated;

create or replace function public.report_figures_stamp() returns trigger language plpgsql as $$
begin new.updated_by := auth.uid(); new.updated_at := now(); return new; end $$;
drop trigger if exists report_figures_stamp on public.report_figures;
create trigger report_figures_stamp before update on public.report_figures for each row execute function public.report_figures_stamp();
drop trigger if exists report_achievements_stamp on public.report_achievements;
create trigger report_achievements_stamp before insert or update on public.report_achievements for each row execute function public.report_figures_stamp();

insert into public.report_figures (sort, axis, item, needed, unit_code, achievement_key) values
 (1,  'تجربة المستفيد والهوية', 'الزائر السري ودليل الوصول الشامل', 'عدد المرافق المشمولة، وأطوال المسارات الأرضية، وعدد أجهزة نداء التمريض، وعدد اللوحات الإرشادية ولوحات السلامة', null, 'ux1'),
 (2,  'تجربة المستفيد والهوية', 'اللوحات الخارجية بالهوية البصرية', 'عدد المرافق، وعدد اللوحات', null, 'ux2'),
 (3,  'تجربة المستفيد والهوية', 'واجهات المراكز الصحية', 'أسماء المراكز وعددها غير مركز الصالحية', null, 'ux3'),
 (4,  'تجربة المستفيد والهوية', 'مداخل المستشفيات الثلاثة', 'تاريخ الإنجاز، والتكلفة، والمساحة', 'PRJ', 'ux4'),
 (5,  'تجربة المستفيد والهوية', 'عيادتي — المرحلة الأولى', 'التكلفة الإجمالية', 'PRJ', 'ux5'),
 (6,  'الاعتماد والسلامة', 'اعتماد سباهي', 'نتيجة الاعتماد وتاريخه لكل منشأة: العيون، الجفر، الصحة النفسية، العفالق للتأهيل', null, 'acc1'),
 (7,  'الاعتماد والسلامة', 'مخارج الطوارئ', 'عدد المراكز، وعدد المخارج المحدّثة', null, 'acc2'),
 (8,  'الطاقة الاستيعابية', 'غرف العمليات الكبرى — الملك فهد', 'عدد الغرف، والتكلفة (ذُكر في الإعلام أكثر من 40 مليون ريال)، وتاريخ التشغيل', 'PRJ', 'cap1'),
 (9,  'الطاقة الاستيعابية', 'غرف التنويم الست', 'نوعها (خاصة أو عامة)، والتكلفة، وتاريخ الإنجاز', null, 'cap2'),
 (10, 'الطاقة الاستيعابية', 'مركز يبرين', 'التكلفة والمساحة', 'PRJ', 'cap3'),
 (11, 'الطاقة الاستيعابية', 'مركز الراشد للتأهيل', 'نطاق العمل والتكلفة', 'PRJ', 'cap4'),
 (12, 'التشغيل والصيانة', 'المراتب الطبية والكراسي', 'عدد المراتب والكراسي، وعدد المرافق التي تمثلها نسبة 80%', null, 'ops1'),
 (13, 'التشغيل والصيانة', 'أتمتة النفايات الطبية', 'النظام المستخدم، وعدد المنشآت، والأثر (وقت أو تكلفة)', null, 'ops2'),
 (14, 'التحول الرقمي', 'تجربة U Drive', 'ما هو، ونطاقه، والقسم المسؤول', 'IT', 'dig2'),
 (15, 'التحول الرقمي', 'منصة إدارة الخدمات الفنية', 'عدد المستخدمين، وعدد المشاريع وقيمتها، وعدد البلاغات المعالجة', 'PRJ', 'dig1'),
 (16, 'عام', 'تاريخ الانتقال الرسمي للصحة القابضة', 'اليوم بالضبط', null, null)
on conflict (report, sort) do nothing;

insert into public.report_achievements (key, axis, sort, title, scope, detail, headline, status) values
 ('ux1','ux',1,'متطلبات «الزائر السري» ودليل الوصول الشامل','جميع المرافق','مسارات أرضية إرشادية، وأنظمة نداء التمريض في دورات مياه المراجعين، وجميع اللوحات الإرشادية ولوحات السلامة','','done'),
 ('ux2','ux',2,'تحديث اللوحات الخارجية','جميع المرافق الصحية','لوحات خارجية موحّدة وفق الهوية البصرية','','done'),
 ('ux3','ux',3,'تطوير واجهات المراكز الصحية','عدد من المراكز، منها مركز صحي الصالحية','واجهات متوافقة مع الهوية البصرية الأحسائية','','done'),
 ('ux4','ux',4,'تطوير مداخل المستشفيات','العمران، والأمير سعود بن جلوي، والملك فيصل','إعادة تأهيل المداخل على غرار مدخل مستشفى الملك فهد','3 مستشفيات','done'),
 ('ux5','ux',5,'«عيادتي» — المرحلة الأولى','الأمير سعود بن جلوي (27)، والملك فيصل (13)','دهانات وجداريات بهوية الصحة القابضة، وأثاث جديد لربع العيادات؛ 100% من المستهدف','40 عيادة','done'),
 ('ux6','ux',6,'«عيادتي» — المرحلة الثانية','مستشفى الملك فيصل','استبدال أرضيات العيادات التي أُبقيت في المرحلة الأولى','','ongoing'),
 ('acc1','acc',1,'متطلبات اعتماد سباهي','مستشفى العيون، والجفر، والصحة النفسية، والعفالق للتأهيل','استيفاء المتطلبات الفنية للمباني والأنظمة','4 منشآت','done'),
 ('acc2','acc',2,'تحديث مخارج الطوارئ','جميع المراكز الصحية','مخارج مطابقة للمعيار','','done'),
 ('cap1','cap',1,'تطوير وتشغيل غرف العمليات الكبرى','مستشفى الملك فهد بالهفوف','اكتمل التنفيذ ودخلت الغرف التشغيل','','done'),
 ('cap2','cap',2,'تطوير غرف التنويم','الملك فهد (2)، والأمير سعود بن جلوي (2)، ومركز الأمير سلطان (2)','','6 غرف','done'),
 ('cap3','cap',3,'مركز الرعاية الصحية الأولية — يبرين','يبرين','التنفيذ والتسليم من 15 سبتمبر إلى 11 نوفمبر 2026 على بعد أكثر من ساعتين من الأحساء','57 يوماً','done'),
 ('cap4','cap',4,'مركز الراشد للتأهيل','الأحساء','جاهز للتشغيل','','done'),
 ('cap5','cap',5,'التصميم الداخلي لمركز خليفة الملحم','المدخل واللوبي والممرات','كراسة تصميم من 42 لوحة، وجدول أثاث بتكلفته','122 قطعة أثاث','done'),
 ('cap6','cap',6,'مركز فاطمة العفالق للرعاية العاجلة','الأحساء — شراكة مجتمعية','اعتُمد العقد الثلاثي بدفعة مقدمة 10%، وأُعدّت قائمة التجهيزات وبطاقات بيانات الغرف','18 مليون ريال','ongoing'),
 ('cap7','cap',7,'تأثيث مركز خليفة الملحم','المدخل والانتظار','اكتمل التصميم وجدول الأثاث؛ حسم الكميات ثم التوريد','','ongoing'),
 ('cap8','cap',8,'معيار غرفة التنويم الخاصة','مركز الأمير سلطان','حزمة تصميم وتجهيز للغرفة النموذجية لاعتمادها معياراً','','ongoing'),
 ('cap9','cap',9,'البرج الإداري للتجمع','أرض عين نجم','الدراسة الاستثمارية وكراسة الفرصة: يبني المستثمر البرج والمكوّن التجاري؛ الطرح بعد موافقة الأمانة','7,000 م²','ongoing'),
 ('ops1','ops',1,'المراتب الطبية والكراسي','80% من المرافق الصحية','إعادة تنجيد أو استبدال','80%','done'),
 ('ops2','ops',2,'أتمتة النفايات الطبية','جميع الإجراءات والمسارات','تحويل إجراءات النفايات الطبية ومساراتها إلى إجراءات مؤتمتة','','done'),
 ('dig1','dig',1,'منصة إدارة الخدمات الفنية','أقسام الإدارة الثمانية','دورة المشاريع، وبلاغات المنشآت بمهلها، والمواقع والأصول والصيانة المخططة، والجولات الشهرية، ولوحة حية للقيادة، ومساعد ذكي','8 أقسام','done'),
 ('dig2','dig',2,'تجربة U Drive','المركز الرئيسي','بدأت التجربة','','ongoing'),
 ('dig3','dig',3,'ترميز المنشآت وإدارة الأصول','حتى مستوى الغرفة','لوحة ورمز QR لكل غرفة، وأوامر العمل والصيانة الوقائية على الرموز؛ جاهزية للربط بمنظومة الصحة القابضة الموحدة','','done'),
 ('dig4','dig',4,'وثائق حوكمة قسم المشاريع','قسم المشاريع','مصفوفة الصلاحيات، ودليل السياسات والإجراءات، والأوصاف الوظيفية، واشتراطات العمل مع المقاولين؛ تنتظر الاعتماد','4 وثائق','done')
on conflict (report, key) do nothing;

-- ربط إنجازات السلة التي أُدخلت في التقرير (حتى لا تظهر في «لم يُضف للتقرير»)
update public.report_achievements a set inbox_id = v.ib from (values
 ('ux1',7),('ux2',8),('ux4',9),('cap2',10),('acc1',11),('acc2',12),('ux3',13),('dig1',14),('cap1',15),('ops1',16),('ops2',17),('dig2',18)
) as v(k, ib) where a.report = 'holding-2026' and a.key = v.k and a.inbox_id is null and exists (select 1 from public.inbox_items i where i.id = v.ib);
