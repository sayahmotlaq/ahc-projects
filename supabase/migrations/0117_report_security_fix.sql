-- update175: نسخة الأمن والسلامة المعدّلة — البرامج التعريفية 120 بدل 396
update public.report_achievements set headline = '120'
 where report = 'holding-2026' and key = 'sec5' and headline = '396';
update public.report_figures set needed = 'الرقم 120: متدرب أم برنامج أم جلسة؟'
 where report = 'holding-2026' and sort = 31 and needed like 'الرقم 396%';
