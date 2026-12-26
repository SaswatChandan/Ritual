create table public.ritual_journals (
 owner uuid primary key references auth.users(id) on delete cascade,
 items jsonb not null check (jsonb_typeof(items)='array'),
 version integer not null check (version>0)
);
alter table public.ritual_journals enable row level security;
revoke all on public.ritual_journals from anon, authenticated;
grant select, insert, update on public.ritual_journals to authenticated;
create policy personal_journal on public.ritual_journals for all to authenticated
using (owner=(select auth.uid())) with check (owner=(select auth.uid()));
