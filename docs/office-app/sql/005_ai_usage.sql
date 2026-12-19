-- 005 — AI से चालानी (Edge Function "ai-chalani-extract") की गिनती व सीमा.
-- Run once in Supabase → SQL Editor. Running it again changes nothing.
-- The table is read / written ONLY by the Edge Function (service role); phones can't see or change it (RLS on, no policy).

create table if not exists public.ai_usage (
  day      date    not null,
  user_id  uuid    not null,
  n        integer not null default 0,
  primary key (day, user_id)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- Takes one use for p_user today (India date). false = this phone's daily limit or the whole app's daily limit is used up.
create or replace function public.ai_take_quota(p_user uuid, p_user_cap integer, p_day_cap integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day   date := (now() at time zone 'Asia/Kolkata')::date;
  v_total integer;
  v_mine  integer;
begin
  perform pg_advisory_xact_lock(hashtext('ai_take_quota'));
  select coalesce(sum(n), 0) into v_total from ai_usage where day = v_day;
  select coalesce(n, 0) into v_mine from ai_usage where day = v_day and user_id = p_user;
  v_mine := coalesce(v_mine, 0);
  if v_total >= p_day_cap or v_mine >= p_user_cap then
    return false;
  end if;
  insert into ai_usage (day, user_id, n) values (v_day, p_user, 1)
  on conflict (day, user_id) do update set n = ai_usage.n + 1;
  return true;
end;
$$;
revoke all on function public.ai_take_quota(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.ai_take_quota(uuid, integer, integer) to service_role;
grant select, insert, update on public.ai_usage to service_role;

select '005 पूरा' as status;
