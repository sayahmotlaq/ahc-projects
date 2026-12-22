-- update186: خانة صورة ثانية لمحور الأمن والسلامة في «تقرير إنجاز 26» (الجاهزية الداخلية بجانب فرضية الدفاع المدني)
insert into public.report_slots (slot, axis, sort, hint, sub) values
 ('sec-2','sec',2,'تدريب على مكافحة الحريق','من فرضيات الطوارئ داخل المنشآت')
on conflict (report, slot) do nothing;
