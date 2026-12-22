-- update185: النسخة المعدلة من إنجازات إدارة الأمن والسلامة (22 ديسمبر 2026): متطلبات FMS واعتماد سباهي 23 منشأة بدل 52
-- يُحدّث القيمة القديمة فقط، فلا يمس نصاً عدّله أحد من الصفحة
update public.report_achievements set headline = replace(headline,'52 منشأة','23 منشأة')
 where report='holding-2026' and key='sec1' and headline like '%52 منشأة%';
update public.report_axes set intro = replace(intro,'52 منشأة','23 منشأة')
 where report='holding-2026' and axis='sec' and intro like '%52 منشأة%';
