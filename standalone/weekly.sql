-- Private, read-only snapshots. Cron uses UTC, reporting weeks use Asia/Kolkata.
create extension if not exists pg_cron;
create schema if not exists ritual_internal;
revoke all on schema ritual_internal from public, anon, authenticated;
create table public.ritual_reports (
 owner uuid references auth.users(id) on delete cascade,
 ending date not null,
 summary jsonb not null,
 generated_at timestamptz not null default now(),
 primary key(owner,ending)
);
alter table public.ritual_reports enable row level security;
revoke all on public.ritual_reports from public,anon,authenticated;
grant select on public.ritual_reports to authenticated;
create policy read_my_reports on public.ritual_reports for select to authenticated using(owner=(select auth.uid()));

create function ritual_internal.summary(items jsonb, ending date) returns jsonb
language sql stable set search_path='' as $$
with due as (
 select pos, h->>'name' as habit, n, ending-n as d,
   coalesce((h->'done') ? ((ending-n)::text),false)::int as hit,
   h->'amounts'->((ending-n)::text) as entry
 from jsonb_array_elements(items) with ordinality as a(h,pos)
 cross join generate_series(0,13) as x(n)
 where case when coalesce(h->>'once','')<>'' then h->>'once'=(ending-n)::text
 else h->>'start'<=(ending-n)::text and h->'days' @> jsonb_build_array(6-n%7) end
), rates as (
 select pos,habit,avg(hit) rate from due where n<7 group by pos,habit
), days as (
 select d, avg(hit) rate from due where n<7 group by d
), totals as (
 select count(*) filter(where n<7) scheduled, count(*) filter(where n<7 and hit=1) completed,
 avg(hit) filter(where n<7) current_rate, avg(hit) filter(where n>=7) previous_rate,
 coalesce(sum(case when n<7 and (entry->>'studyMinutes') ~ '^[0-9]{1,10}([.][0-9]{1,8})?$' then (entry->>'studyMinutes')::numeric else 0 end),0) minutes
 from due
)
select jsonb_build_object(
 'scheduled',scheduled,'completed',completed,
 'consistency',round(current_rate*100),
 'change',round((current_rate-previous_rate)*100,1),
 'studyMinutes',round(minutes,2),
 'best',(select string_agg(habit,', ' order by pos) from rates where rate>0 and rate=(select max(rate) from rates)),
 'lowest',(select string_agg(habit,', ' order by pos) from rates where rate<1 and rate=(select min(rate) from rates) and rate<(select max(rate) from rates)),
 'days',(select string_agg(to_char(d,'FMDay'),', ' order by d) from days where rate>0 and rate=(select max(rate) from days))
) from totals
$$;
create function ritual_internal.publish(week_end date) returns void
language sql set search_path='' as $$
 insert into public.ritual_reports(owner,ending,summary)
 select owner,week_end,ritual_internal.summary(items,week_end)
 from public.ritual_journals where jsonb_typeof(items)='array'
 on conflict(owner,ending) do update set summary=excluded.summary,generated_at=now()
$$;
revoke all on all functions in schema ritual_internal from public,anon,authenticated;
select cron.schedule('ritual-sunday','30 14,18 * * 0',
 $job$select ritual_internal.publish((now() at time zone 'UTC')::date)$job$);
-- Populate the most recently due report on rollout.
with cutoff as (select (now() at time zone 'Asia/Kolkata' - interval '20 hours')::date as d)
select ritual_internal.publish(d-extract(dow from d)::int) from cutoff;
