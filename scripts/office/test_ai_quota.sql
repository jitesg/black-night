-- 005_ai_usage.sql: ai_take_quota limits (run by test_sql.sh). Prints "ok: …" lines, raises on failure.
do $$
declare u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); i int; r boolean;
begin
  delete from ai_usage;
  for i in 1..3 loop
    if not ai_take_quota(u1, 3, 5) then raise exception 'FAILED: use % of phone 1 refused', i; end if;
  end loop;
  if ai_take_quota(u1, 3, 5) then raise exception 'FAILED: phone limit not applied'; end if;
  raise notice 'ok: phone daily limit (3) stops the 4th use';
  if not ai_take_quota(u2, 3, 5) then raise exception 'FAILED: phone 2 refused'; end if;
  if not ai_take_quota(u2, 3, 5) then raise exception 'FAILED: phone 2 second use refused'; end if;
  if ai_take_quota(u2, 3, 5) then raise exception 'FAILED: app limit not applied'; end if;
  raise notice 'ok: whole-app daily limit (5) stops further uses';
end $$;
set role anon;
do $$ begin
  begin perform ai_take_quota(gen_random_uuid(), 99, 99); raise exception 'FAILED: anon could call ai_take_quota';
  exception when insufficient_privilege then raise notice 'ok: phones (anon) cannot call ai_take_quota'; end;
  begin perform count(*) from ai_usage; raise exception 'FAILED: anon could read ai_usage';
  exception when insufficient_privilege then raise notice 'ok: phones (anon) cannot read ai_usage'; end;
end $$;
reset role;
set role service_role;
do $$ begin
  if ai_take_quota(gen_random_uuid(), 99, 99) is null then raise exception 'FAILED: service_role call'; end if;
  raise notice 'ok: service_role (Edge Function) can call ai_take_quota';
end $$;
reset role;
