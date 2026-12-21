-- update177: «تقرير إنجاز 26» بشكل التقرير — نصوص الغلاف والمحاور، والإنجازات البارزة، وخانات الصور
-- report_axes: صف لكل محور (و'_cover' للغلاف): ترتيبه، وعنوانه الخلاصة، ومقدمته، وأبرز 3 إنجازات فيه
create table if not exists public.report_axes (
  id bigserial primary key,
  report text not null default 'holding-2026',
  axis text not null,
  sort int not null default 0,
  title text not null default '',
  intro text not null default '',
  featured text[] not null default '{}',
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (report, axis)
);
-- report_slots: خانات الصور (الغلاف، وصورة أو صورتان لكل محور)؛ path داخل مخزن report-photos
create table if not exists public.report_slots (
  id bigserial primary key,
  report text not null default 'holding-2026',
  slot text not null,
  axis text not null default '',
  sort int not null default 0,
  hint text not null default '',
  sub text not null default '',
  path text,
  caption text not null default '',
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (report, slot)
);
alter table public.report_axes enable row level security;
alter table public.report_slots enable row level security;
do $$ declare t text; begin
  foreach t in array array['report_axes','report_slots'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select to authenticated using (public.can_read() or public.my_role() = ''head'')', t);
    execute format('drop policy if exists %1$s_upd on public.%1$s', t);
    execute format('create policy %1$s_upd on public.%1$s for update to authenticated using (public.is_admin() or public.my_role() = ''head'') with check (public.is_admin() or public.my_role() = ''head'')', t);
    execute format('drop policy if exists %1$s_ins on public.%1$s', t);
    execute format('create policy %1$s_ins on public.%1$s for insert to authenticated with check (public.is_admin())', t);
    execute format('drop policy if exists %1$s_del on public.%1$s', t);
    execute format('create policy %1$s_del on public.%1$s for delete to authenticated using (public.is_admin())', t);
    execute format('grant select, insert, update, delete on public.%1$s to authenticated', t);
    execute format('grant usage on sequence public.%1$s_id_seq to authenticated', t);
    execute format('drop trigger if exists %1$s_stamp on public.%1$s', t);
    execute format('create trigger %1$s_stamp before update on public.%1$s for each row execute function public.report_figures_stamp()', t);
  end loop;
end $$;

insert into public.report_axes (axis, sort, title, intro, featured) values
 ('_cover',0,'إنجازاً في 2026، أحدها وفّر 35 مليون ريال','حصاد عامنا الأول ضمن شركة الصحة القابضة: منشآت أُعدّت للاعتماد، ومخالفات انخفضت، ومشاريع دخلت الخدمة، وتشغيل صار يُدار بالأرقام.','{}'),
 ('med',1,'35 مليون ريال من أصول نملكها','سحبنا الفوائض وأعدنا توزيعها بدل الشراء، وحوّلنا التعقيم إلى مركزي، ودققنا أكثر من عشرين ألف أصل.','{med1,med4,med7}'),
 ('ux',2,'من الموقف إلى المدخل إلى العيادة','مداخل وواجهات بالهوية الجديدة، ووصول شامل للمكفوفين وذوي الإعاقة، ومواقف أكثر للمراجعين.','{ux8,ux5,ux4}'),
 ('sec',3,'مخالفات أقل، وجاهزية أعلى','52 منشأة استوفت متطلبات إدارة المرافق والسلامة، وفرضيات منتظمة مع الجهات الخارجية، وانخفاض المخالفات عن 2025.','{sec1,sec7,sec3}'),
 ('acc',4,'منشآت جاهزة للتقييم','غرف عزل ومحاليل مطابقة للمعايير، ومخارج طوارئ محدّثة، ومتابعة اعتمادات الدفاع المدني والامتثال البيئي.','{acc4,acc1,acc5}'),
 ('cap',5,'مراكز ومشاريع تدخل الخدمة','غرف عمليات وتنويم جديدة، ومركز يبرين في 57 يوماً، ومشاريع شراكة واستثمار تمهّد للعام القادم.','{cap3,cap1,cap6}'),
 ('inf',6,'إصلاحات جذرية ومنافسات مطروحة','إيصال خدمات وغازات طبية، ومعالجة التسريبات والتشققات وعزل الأسطح، ومنافسات للأسوار والأرضيات.','{inf1,inf3,inf7}'),
 ('ops',7,'أسطول ومساكن ومكاتب تحت الحوكمة','نقل منظم بخطوط سير ثابتة ومركز اتصال، وحصر دقيق للمساكن والمكاتب والعهد، ومنصات إلكترونية للتوثيق.','{sup6,sup7,sup4}'),
 ('dig',8,'منصة واحدة تدير الإدارة','منصة لأقسام الإدارة الثمانية تضم المشاريع والبلاغات والأصول، وترميز للمنشآت حتى مستوى الغرفة، ووثائق حوكمة.','{dig1,dig3,dig4}')
on conflict (report, axis) do nothing;

insert into public.report_slots (slot, axis, sort, hint, sub) values
 ('cover','_cover',0,'مدخل مستشفى بعد التطوير','صورة عريضة بإضاءة النهار'),
 ('med-1','med',1,'جهاز الأشعة المقطعية الجديد','مستشفى الولادة والأطفال'),
 ('med-2','med',2,'المركز اللوجستي أو مستودع الفوائض','الأجهزة المسحوبة قبل إعادة توزيعها'),
 ('ux-1','ux',1,'مدخل مستشفى قبل التطوير','الزاوية نفسها للمقارنة'),
 ('ux-2','ux',2,'المدخل نفسه بعد التطوير','العمران أو الملك فيصل أو سعود بن جلوي'),
 ('sec-1','sec',1,'فرضية طوارئ مع الدفاع المدني','من الفرضيات الخمس والخمسين'),
 ('acc-1','acc',1,'غرفة عزل بشاشة مراقبة الضغط','العمران أو الجفر'),
 ('cap-1','cap',1,'مركز يبرين بعد التسليم','الواجهة الخارجية'),
 ('cap-2','cap',2,'غرف العمليات الكبرى','مستشفى الملك فهد'),
 ('inf-1','inf',1,'المواقف بعد السفلتة','الأمير سعود بن جلوي'),
 ('ops-1','ops',1,'أسطول النقل أو مركز الاتصال','الحركة المركزية'),
 ('dig-1','dig',1,'لقطة من منصة إدارة الخدمات الفنية','اللوحة الحية للقيادة')
on conflict (report, slot) do nothing;

-- رؤساء الأقسام يرفعون صور التقرير تحت achv/ في مخزن report-photos (المهندس والمدير مسموح لهم أصلاً)
do $$
begin
  drop policy if exists rp_ins_achv on storage.objects; drop policy if exists rp_del_achv on storage.objects;
  create policy rp_ins_achv on storage.objects for insert to authenticated with check (bucket_id = 'report-photos' and name like 'achv/%' and (public.is_admin() or public.my_role() = 'head'));
  create policy rp_del_achv on storage.objects for delete to authenticated using (bucket_id = 'report-photos' and name like 'achv/%' and (public.is_admin() or public.my_role() = 'head'));
  raise notice 'STORAGE_OK achv';
exception when others then
  raise notice 'STORAGE_FAILED achv: %', sqlerrm;
end $$;
