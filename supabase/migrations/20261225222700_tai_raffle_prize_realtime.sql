alter table tai_private.raffle_rounds add column if not exists prize_code text not null default 'basic' check (prize_code in ('basic','double','general','diabo','taca','mandala','afrodite'));
create or replace function tai_private.raffle_prize_label(code text) returns text
language sql immutable strict set search_path='' as $label$
 select case code when 'basic' then '1 pergunta' when 'double' then '2 perguntas' when 'general' then 'Tiragem Geral' when 'diabo' then 'Templo do Diabo' when 'taca' then 'Taça do Amor' when 'mandala' then 'Mandala do Amor' when 'afrodite' then 'Templo de Afrodite' end
$label$;
revoke all on function tai_private.raffle_prize_label(text) from public, anon, authenticated;
grant execute on function tai_private.raffle_prize_label(text) to service_role;
create or replace function tai_private.raffle_broadcast() returns trigger
language plpgsql security definer set search_path='' as $trigger$
begin
 -- Send only a public cache invalidation. No names, contacts or session information.
 begin
  perform realtime.send(jsonb_build_object('id',new.id,'revision',new.revision),'round_changed','tai-raffle-live',false);
 exception when others then
  raise warning 'Raffle realtime invalidation failed: %',sqlstate;
 end;
 return new;
end
$trigger$;
revoke all on function tai_private.raffle_broadcast() from public, anon, authenticated;
create trigger raffle_broadcast_v33 after insert or update of revision on tai_private.raffle_rounds
for each row execute function tai_private.raffle_broadcast();
CREATE OR REPLACE FUNCTION public.tai_raffle_api(p_action text, p_payload jsonb, p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r tai_private.raffle_rounds%rowtype; names_input text[]; ids uuid[]; label text; prize text; n int; t timestamptz; scheduled timestamptz; has_round boolean; history jsonb; sess tai_private.sessions%rowtype; data jsonb; query_text text; is_owner boolean:=false; claim tai_private.raffle_notices%rowtype;
begin
 if p_action in ('worker_claim','worker_done') then
  if coalesce(p_token,'') !~ '^[a-f0-9]{64}$' or not exists(select 1 from tai_private.raffle_worker_config where token_hash=encode(extensions.digest(p_token,'sha256'),'hex')) then return jsonb_build_object('error','Acesso restrito.');end if;
  perform tai_private.raffle_tick();
  if p_action='worker_claim' then
   select nt.* into claim from tai_private.raffle_notices nt join tai_private.accounts a on a.id=nt.account_id where nt.emailed_at is null and nt.retry_at<=now() and nt.attempts<8 and a.email is not null order by nt.retry_at limit 1 for update of nt skip locked;
   if not found then return jsonb_build_object('job',null);end if;
   update tai_private.raffle_notices set attempts=attempts+1,retry_at=now()+interval '5 minutes',lease=gen_random_uuid() where round_id=claim.round_id returning * into claim;
   select jsonb_build_object('id',claim.round_id,'lease',claim.lease,'email',a.email,'title',rr.title,'prize_code',rr.prize_code,'prize',tai_private.raffle_prize_label(rr.prize_code)) into data from tai_private.accounts a join tai_private.raffle_rounds rr on rr.id=claim.round_id where a.id=claim.account_id;
   return jsonb_build_object('job',data);
  else
   update tai_private.raffle_notices set emailed_at=case when p_payload->>'ok'='true' then now() else emailed_at end,lease=null where round_id=(p_payload->>'id')::uuid and lease=(p_payload->>'lease')::uuid;
   return jsonb_build_object('ok',found);
  end if;
 end if;
 if coalesce(p_token,'') ~ '^[a-f0-9]{64}$' then select * into sess from tai_private.sessions where token_hash=encode(extensions.digest(p_token,'sha256'),'hex') and expires_at>now();end if;
 is_owner:=coalesce(sess.is_admin,false);
 if p_action not in ('read','my_notices','seen','admin_read','accounts','account','save','new','schedule','draw') then return jsonb_build_object('error','Ação inválida.');end if;
 if p_action not in ('read','my_notices','seen') and not is_owner then return jsonb_build_object('error','Acesso administrativo necessário.');end if;
 if p_action in ('my_notices','seen') and (sess.customer_id is null or is_owner) then return jsonb_build_object('error','Entre na sua conta.');end if;
 perform tai_private.raffle_tick();
 if p_action='accounts' then
  query_text:=left(btrim(coalesce(p_payload->>'q','')),100);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (select id,name,email,phone,created_at from tai_private.accounts where query_text='' or strpos(lower(name),lower(query_text))>0 order by name,id limit 100 offset greatest(0,least(100000,coalesce((p_payload->>'offset')::int,0)))) x;
  return jsonb_build_object('accounts',data);
 elsif p_action='account' then
  select jsonb_build_object('id',a.id,'name',a.name,'email',a.email,'phone',a.phone,'created_at',a.created_at,'orders',(select count(*) from tai_private.orders o where o.customer_id=a.id)) into data from tai_private.accounts a where a.id=(p_payload->>'id')::uuid;
  return jsonb_build_object('account',data);
 elsif p_action='my_notices' then
  select coalesce(jsonb_agg(jsonb_build_object('id',nt.round_id,'title',rr.title,'prize_code',rr.prize_code,'prize',tai_private.raffle_prize_label(rr.prize_code),'seen',nt.seen_at is not null,'ended_at',rr.ends_at) order by rr.ends_at desc),'[]'::jsonb) into data from (select * from tai_private.raffle_notices where account_id=sess.customer_id order by retry_at desc limit 30) nt join tai_private.raffle_rounds rr on rr.id=nt.round_id;
  return jsonb_build_object('notices',data);
 elsif p_action='seen' then
  update tai_private.raffle_notices set seen_at=coalesce(seen_at,now()) where account_id=sess.customer_id and round_id=(p_payload->>'id')::uuid;return jsonb_build_object('ok',true);
 end if;
 if p_action in ('save','new','schedule','draw') then perform pg_advisory_xact_lock(75611921);end if;
 select * into r from tai_private.raffle_rounds order by created_at desc,id desc limit 1;has_round:=found;t:=clock_timestamp();
 if p_action in ('save','new','schedule','draw') then
  if has_round and (p_payload->>'id' is distinct from r.id::text or p_payload->>'revision' is distinct from r.revision::text) then return jsonb_build_object('error','O sorteio mudou. Atualize antes de continuar.');end if;
  if p_action in ('schedule','draw') then
   if not has_round or r.account_ids is null or r.winner_index is not null or r.scheduled_at is not null then return jsonb_build_object('error','Salve um sorteio ainda não agendado.');end if;
   scheduled:=case when p_action='draw' then t+interval '2 seconds' else (p_payload->>'scheduled_at')::timestamptz end;
   if scheduled is null or scheduled<=t or scheduled>t+interval '365 days' then return jsonb_build_object('error','Escolha um horário futuro dentro de um ano.');end if;
   update tai_private.raffle_rounds set scheduled_at=scheduled,revision=revision+1 where id=r.id returning * into r;
  else
   if p_action='save' and has_round and (r.scheduled_at is not null or r.winner_index is not null) then return jsonb_build_object('error','Sorteio agendado ou realizado não pode ser editado.');end if;
   if p_action='new' and has_round and (r.ends_at is null or r.ends_at>t) then return jsonb_build_object('error','Conclua o sorteio atual antes de criar outro.');end if;
   prize:=coalesce(p_payload->>'prize_code',case when p_action='save' and has_round then r.prize_code else 'basic' end);
   if tai_private.raffle_prize_label(prize) is null then return jsonb_build_object('error','Escolha uma tiragem válida para o prêmio.');end if;
   label:=btrim(coalesce(p_payload->>'title',''));
   if char_length(label) not between 1 and 100 or jsonb_typeof(p_payload->'account_ids') is distinct from 'array' then return jsonb_build_object('error','Informe o título e as contas.');end if;
   if jsonb_array_length(p_payload->'account_ids') not between 2 and 80 then return jsonb_build_object('error','Selecione de 2 a 80 contas.');end if;
   select array_agg(x::uuid order by ord) into ids from jsonb_array_elements_text(p_payload->'account_ids') with ordinality v(x,ord);
   if (select count(distinct x) from unnest(ids) x)<>cardinality(ids) or (select count(*) from tai_private.accounts where id=any(ids))<>cardinality(ids) then return jsonb_build_object('error','Contas repetidas ou inexistentes.');end if;
   select array_agg(left(btrim(a.name),60) order by u.ord) into names_input from unnest(ids) with ordinality u(id,ord) join tai_private.accounts a on a.id=u.id;
   if exists(select 1 from unnest(names_input) x where x='' or x ~ '[[:cntrl:]]' or position('@' in x)>0) then return jsonb_build_object('error','Uma conta contém um nome inválido para exibição pública.');end if;
   if has_round and p_action='save' then update tai_private.raffle_rounds set title=label,names=names_input,account_ids=ids,prize_code=prize,revision=revision+1 where id=r.id returning * into r;
   else insert into tai_private.raffle_rounds(title,names,account_ids,prize_code) values(label,names_input,ids,prize) returning * into r;end if;
   has_round:=true;
  end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',h.id,'title',h.title,'prize_code',h.prize_code,'prize',tai_private.raffle_prize_label(h.prize_code),'winner',h.names[h.winner_index+1],'ended_at',h.ends_at) order by h.ends_at desc),'[]'::jsonb) into history from (select * from tai_private.raffle_rounds where ends_at<=t and id is distinct from r.id order by ends_at desc limit 10) h;
 data:=case when has_round then jsonb_build_object('id',r.id,'title',r.title,'prize_code',r.prize_code,'prize',tai_private.raffle_prize_label(r.prize_code),'names',r.names,'revision',r.revision,'scheduled_at',r.scheduled_at,'starts_at',r.starts_at,'ends_at',r.ends_at,'winner_index',r.winner_index,'state',case when r.winner_index is not null then case when t<r.ends_at then 'spinning' else 'done' end when r.scheduled_at is not null then 'scheduled' else 'waiting' end) else null end;
 if is_owner and p_action<>'read' and has_round then
  data:=data||jsonb_build_object('accounts',(select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'email',a.email,'phone',a.phone) order by u.ord),'[]'::jsonb) from unnest(r.account_ids) with ordinality u(id,ord) join tai_private.accounts a on a.id=u.id),'winner_account',case when r.ends_at<=t then (select jsonb_build_object('id',a.id,'name',a.name,'email',a.email,'phone',a.phone) from tai_private.accounts a where a.id=r.account_ids[r.winner_index+1]) else null end,'email_status',(select case when nt.emailed_at is not null then 'sent' when nt.attempts>=8 then 'failed' when a.email is null then 'no_email' else 'pending' end from tai_private.raffle_notices nt join tai_private.accounts a on a.id=nt.account_id where nt.round_id=r.id));
 end if;
 return jsonb_build_object('server_time',clock_timestamp(),'round',data,'history',history);
end $function$
;
