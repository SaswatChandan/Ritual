alter table public.ritual_journals add column headings jsonb not null default '[]'::jsonb check(jsonb_typeof(headings)='array');
