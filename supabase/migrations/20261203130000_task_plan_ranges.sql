-- 개별 예상일을 이어진 시작~종료 세트로 묶는다.
alter table public.tasks
  add column plan_ranges jsonb not null default '[]'::jsonb;

with days as (
  select id as task_id, unnest(plan_dates) as day
  from public.tasks
),
islands as (
  select
    task_id,
    day,
    day - (row_number() over (partition by task_id order by day))::integer as grp
  from days
),
ranges as (
  select task_id, min(day) as start_date, max(day) as end_date
  from islands
  group by task_id, grp
)
update public.tasks t
set plan_ranges = coalesce(
  (
    select jsonb_agg(
      jsonb_build_object(
        'id', gen_random_uuid(),
        'startDate', to_char(r.start_date, 'YYYY-MM-DD'),
        'endDate', to_char(r.end_date, 'YYYY-MM-DD')
      )
      order by r.start_date
    )
    from ranges r
    where r.task_id = t.id
  ),
  '[]'::jsonb
);

alter table public.tasks drop column plan_dates;
