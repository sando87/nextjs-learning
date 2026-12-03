-- 업무의 시작/종료 구간을 개별 예상일로 펼친 뒤 구간 컬럼을 제거한다.
alter table public.tasks
  add column plan_dates date[] not null default '{}';

update public.tasks
set plan_dates = coalesce(
  (
    select array_agg(d::date order by d)
    from generate_series(start_date, end_date, interval '1 day') as d
  ),
  '{}'
)
where start_date is not null
  and end_date is not null
  and end_date >= start_date;

alter table public.tasks
  drop column start_date,
  drop column end_date;
