-- A prior finished draw may have been fulfilled manually. Enable automatic claims only for new/in-progress draws.
alter table tai_private.raffle_rounds add column claim_enabled boolean not null default false;
alter table tai_private.raffle_rounds alter column claim_enabled set default true;
update tai_private.raffle_rounds set claim_enabled=true where ends_at is null or ends_at>clock_timestamp();
alter table tai_private.orders add column raffle_round_id uuid unique references tai_private.raffle_notices(round_id);
alter table tai_private.orders add constraint orders_exclusive_funding check (raffle_round_id is null or payment_id is null);
alter table tai_private.orders alter column price_cents set expression as
 (case when raffle_round_id is not null then 0 when reading_type='classic' then 500+500*question_count when reading_type='general' then 2000 else 4500 end);
CREATE OR REPLACE FUNCTION tai_private.require_paid_order()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.raffle_round_id is not null then
  if new.payment_id is not null or not exists(
   select 1 from tai_private.raffle_notices nt join tai_private.raffle_rounds rr on rr.id=nt.round_id
   where rr.id=new.raffle_round_id and rr.claim_enabled and rr.ends_at<=clock_timestamp()
    and nt.account_id=new.customer_id and rr.account_ids[rr.winner_index+1]=new.customer_id
    and new.question_count=case when rr.prize_code='double' then 2 else 1 end
    and new.reading_type=case when rr.prize_code in ('basic','double') then 'classic' else rr.prize_code end
  ) then raise exception 'Prêmio inválido para este pedido';end if;
  return new;
 end if;
 if new.payment_id is null then raise exception 'Pagamento obrigatório'; end if;
 update tai_private.checkout_payments set consumed_at=now()
 where id=new.payment_id and customer_id=new.customer_id and question_count=new.question_count
   and reading_type=new.reading_type and paid_at is not null and consumed_at is null;
 if not found then raise exception 'Pagamento não confirmado ou já utilizado'; end if;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.tai_raffle_api(p_action text, p_payload jsonb, p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r tai_private.raffle_rounds%rowtype; names_input text[]; ids uuid[]; label text; prize text; n int; t timestamptz; scheduled timestamptz; has_round boolean; history jsonb; sess tai_private.sessions%rowtype; data jsonb; query_text text; is_owner boolean:=false; claim tai_private.raffle_notices%rowtype; prize_id uuid; claimed_id uuid; kind text; qty int; qs text[];
begin
 if p_action in ('worker_claim','worker_done') then
  if coalesce(p_token,'') !~ '^[a-f0-9]{64}$' or not exists(select 1 from tai_private.raffle_worker_config where token_hash=encode(extensions.digest(p_token,'sha256'),'hex')) then return jsonb_build_object('error','Acesso restrito.');end if;
  perform tai_private.raffle_tick();
  if p_action='worker_claim' then
   select nt.* into claim from tai_private.raffle_notices nt join tai_private.accounts a on a.id=nt.account_id where nt.emailed_at is null and nt.retry_at<=now() and nt.attempts<8 and a.email is not null order by nt.retry_at limit 1 for update of nt skip locked;
   if not found then return jsonb_build_object('job',null);end if;
   update tai_private.raffle_notices set attempts=attempts+1,retry_at=now()+interval '5 minutes',lease=gen_random_uuid() where round_id=claim.round_id returning * into claim;
   select jsonb_build_object('id',claim.round_id,'lease',claim.lease,'email',a.email,'title',rr.title,'prize_code',rr.prize_code,'prize',tai_private.raffle_prize_label(rr.prize_code),'claim_enabled',rr.claim_enabled) into data from tai_private.accounts a join tai_private.raffle_rounds rr on rr.id=claim.round_id where a.id=claim.account_id;
   return jsonb_build_object('job',data);
  else
   update tai_private.raffle_notices set emailed_at=case when p_payload->>'ok'='true' then now() else emailed_at end,lease=null where round_id=(p_payload->>'id')::uuid and lease=(p_payload->>'lease')::uuid;
   return jsonb_build_object('ok',found);
  end if;
 end if;
 if coalesce(p_token,'') ~ '^[a-f0-9]{64}$' then select * into sess from tai_private.sessions where token_hash=encode(extensions.digest(p_token,'sha256'),'hex') and expires_at>now();end if;
 is_owner:=coalesce(sess.is_admin,false);
 if p_action not in ('read','my_notices','seen','claim_info','claim_submit','admin_read','accounts','account','save','new','schedule','draw') then return jsonb_build_object('error','Ação inválida.');end if;
 if p_action not in ('read','my_notices','seen','claim_info','claim_submit') and not is_owner then return jsonb_build_object('error','Acesso administrativo necessário.');end if;
 if p_action in ('my_notices','seen','claim_info','claim_submit') and (sess.customer_id is null or is_owner) then return jsonb_build_object('error','Entre na sua conta.');end if;
 perform tai_private.raffle_tick();
 if p_action='accounts' then
  query_text:=left(btrim(coalesce(p_payload->>'q','')),100);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into data from (select id,name,email,phone,created_at from tai_private.accounts where query_text='' or strpos(lower(name),lower(query_text))>0 order by name,id limit 100 offset greatest(0,least(100000,coalesce((p_payload->>'offset')::int,0)))) x;
  return jsonb_build_object('accounts',data);
 elsif p_action='account' then
  select jsonb_build_object('id',a.id,'name',a.name,'email',a.email,'phone',a.phone,'created_at',a.created_at,'orders',(select count(*) from tai_private.orders o where o.customer_id=a.id)) into data from tai_private.accounts a where a.id=(p_payload->>'id')::uuid;
  return jsonb_build_object('account',data);
 elsif p_action='my_notices' then
  select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'prize_code',x.prize_code,'prize',tai_private.raffle_prize_label(x.prize_code),'seen',x.seen,'ended_at',x.ended_at,'claim_enabled',x.claim_enabled,'order_id',x.order_id) order by (x.claim_enabled and x.order_id is null) desc,x.ended_at desc),'[]'::jsonb) into data
  from (select nt.round_id id,rr.title,rr.prize_code,nt.seen_at is not null seen,rr.ends_at ended_at,rr.claim_enabled,o.id order_id
        from tai_private.raffle_notices nt join tai_private.raffle_rounds rr on rr.id=nt.round_id left join tai_private.orders o on o.raffle_round_id=rr.id
        where nt.account_id=sess.customer_id order by (rr.claim_enabled and o.id is null) desc,rr.ends_at desc limit 100) x;
  return jsonb_build_object('notices',data);
 elsif p_action in ('claim_info','claim_submit') then
  if coalesce(p_payload->>'id','') !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then return jsonb_build_object('error','Prêmio inválido.');end if;
  prize_id:=(p_payload->>'id')::uuid;
  -- Serializes attempts for this prize and verifies the signed-in winner.
  select nt.* into claim from tai_private.raffle_notices nt join tai_private.raffle_rounds rr on rr.id=nt.round_id
    where nt.round_id=prize_id and nt.account_id=sess.customer_id and rr.claim_enabled and rr.ends_at<=clock_timestamp()
      and rr.account_ids[rr.winner_index+1]=sess.customer_id for update of nt;
  if not found then return jsonb_build_object('error','Este prêmio não está disponível para esta conta.');end if;
  select * into r from tai_private.raffle_rounds where id=prize_id;
  kind:=case when r.prize_code in ('basic','double') then 'classic' else r.prize_code end;
  qty:=case when r.prize_code='double' then 2 else 1 end;
  select id into claimed_id from tai_private.orders where raffle_round_id=prize_id and customer_id=sess.customer_id;
  if p_action='claim_info' then
   return jsonb_build_object('id',prize_id,'title',r.title,'prize',tai_private.raffle_prize_label(r.prize_code),'reading_type',kind,'count',qty,'order_id',claimed_id);
  end if;
  if claimed_id is not null then return jsonb_build_object('id',claimed_id,'already_claimed',true);end if;
  if jsonb_typeof(p_payload->'questions') is distinct from 'array' then return jsonb_build_object('error','Perguntas inválidas.');end if;
  if jsonb_array_length(p_payload->'questions')<>qty then return jsonb_build_object('error','Preencha as perguntas da tiragem sorteada.');end if;
  if exists(select 1 from jsonb_array_elements(p_payload->'questions') v where jsonb_typeof(v) is distinct from 'string') then return jsonb_build_object('error','Perguntas inválidas.');end if;
  select array_agg(btrim(v) order by ord) into qs from jsonb_array_elements_text(p_payload->'questions') with ordinality q(v,ord);
  if cardinality(qs) is distinct from qty or exists(select 1 from unnest(qs) x where x is null or char_length(x) not between 1 and 2000) then return jsonb_build_object('error','Preencha as perguntas da tiragem sorteada.');end if;
  insert into tai_private.orders(customer_id,question_count,questions,reading_type,raffle_round_id) values(sess.customer_id,qty,qs,kind,prize_id) returning id into claimed_id;
  update tai_private.raffle_notices set seen_at=coalesce(seen_at,now()) where round_id=prize_id;
  return jsonb_build_object('id',claimed_id,'already_claimed',false);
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
  data:=data||jsonb_build_object('accounts',(select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'email',a.email,'phone',a.phone) order by u.ord),'[]'::jsonb) from unnest(r.account_ids) with ordinality u(id,ord) join tai_private.accounts a on a.id=u.id),'winner_account',case when r.ends_at<=t then (select jsonb_build_object('id',a.id,'name',a.name,'email',a.email,'phone',a.phone) from tai_private.accounts a where a.id=r.account_ids[r.winner_index+1]) else null end,'claim_status',case when not r.claim_enabled then 'legacy' when exists(select 1 from tai_private.orders where raffle_round_id=r.id) then 'claimed' else 'available' end,'email_status',(select case when nt.emailed_at is not null then 'sent' when nt.attempts>=8 then 'failed' when a.email is null then 'no_email' else 'pending' end from tai_private.raffle_notices nt join tai_private.accounts a on a.id=nt.account_id where nt.round_id=r.id));
 end if;
 return jsonb_build_object('server_time',clock_timestamp(),'round',data,'history',history);
end $function$
;
