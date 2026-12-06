begin;
create table public.tai_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.tai_profiles (
  id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  phone text not null check (phone ~ '^\+[1-9][0-9]{9,14}$'),
  created_at timestamptz not null default now()
);
create table public.tai_readings (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null default auth.uid() references public.tai_profiles(id) on delete restrict,
  question_count integer not null check (question_count between 1 and 3),
  questions text[] not null,
  price_cents integer generated always as (case question_count when 1 then 1000 when 2 then 1500 when 3 then 2000 end) stored,
  answers text[],
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  check (array_ndims(questions)=1 and cardinality(questions)=question_count and array_position(questions,null) is null),
  check ((answers is null and answered_at is null) or (answers is not null and answered_at is not null and array_ndims(answers)=1 and cardinality(answers)=question_count and array_position(answers,null) is null)),
  check (char_length(array_to_string(questions,' ')) <= 6000),
  check (answers is null or char_length(array_to_string(answers,' ')) <= 24000)
);
create index tai_readings_customer_created_idx on public.tai_readings(customer_id,created_at desc);
alter table public.tai_admins enable row level security;
alter table public.tai_profiles enable row level security;
alter table public.tai_readings enable row level security;
revoke all on public.tai_admins,public.tai_profiles,public.tai_readings from public,anon,authenticated;
grant select on public.tai_admins to authenticated;
grant select on public.tai_profiles to authenticated;
grant insert (name,phone) on public.tai_profiles to authenticated;
grant update (name,phone) on public.tai_profiles to authenticated;
grant select on public.tai_readings to authenticated;
grant insert (question_count,questions) on public.tai_readings to authenticated;
grant update (answers,answered_at) on public.tai_readings to authenticated;
create policy tai_admin_self on public.tai_admins for select to authenticated using (user_id=(select auth.uid()));
create policy tai_profile_read on public.tai_profiles for select to authenticated using (id=(select auth.uid()) or exists(select 1 from public.tai_admins where user_id=(select auth.uid())));
create policy tai_profile_create on public.tai_profiles for insert to authenticated with check (id=(select auth.uid()) and phone='+'||ltrim(coalesce(auth.jwt()->>'phone',''),'+'));
create policy tai_profile_edit on public.tai_profiles for update to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()) and phone='+'||ltrim(coalesce(auth.jwt()->>'phone',''),'+'));
create policy tai_reading_read on public.tai_readings for select to authenticated using (customer_id=(select auth.uid()) or exists(select 1 from public.tai_admins where user_id=(select auth.uid())));
create policy tai_reading_create on public.tai_readings for insert to authenticated with check (customer_id=(select auth.uid()) and answers is null and answered_at is null and exists(select 1 from public.tai_profiles p where p.id=(select auth.uid()) and p.phone='+'||ltrim(coalesce(auth.jwt()->>'phone',''),'+')));
create policy tai_reading_answer on public.tai_readings for update to authenticated using (exists(select 1 from public.tai_admins where user_id=(select auth.uid()))) with check (exists(select 1 from public.tai_admins where user_id=(select auth.uid())) and answers is not null and answered_at is not null);
commit;
-- Depois de a proprietária criar a conta administrativa em Authentication > Users,
-- copie o UUID dela e execute separadamente:
-- insert into public.tai_admins(user_id) values ('UUID-DA-PROPRIETARIA');
-- Nunca permita que o navegador insira registros em tai_admins.
