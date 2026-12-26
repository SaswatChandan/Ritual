create table public.ritual_covers(owner uuid primary key references auth.users(id) on delete cascade, photo text not null check(length(photo)<600000 and photo like 'data:image/jpeg;base64,%'));
alter table public.ritual_covers enable row level security;
revoke all on public.ritual_covers from public, anon, authenticated;
grant select, insert, update, delete on public.ritual_covers to authenticated;
create policy private_cover on public.ritual_covers for all to authenticated using(owner=(select auth.uid())) with check(owner=(select auth.uid()));
