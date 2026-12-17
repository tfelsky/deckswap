-- One reusable booth per seller. Only the authenticated server route can call this API.
create table public.show_booths (
 seller uuid primary key references auth.users on delete cascade,
 code uuid unique not null default gen_random_uuid(),
 title text not null default 'Mythivex', opened boolean not null default false,
 serial integer not null default 0
);
create table public.show_stock (
 item bigint primary key references public.single_inventory_items on delete cascade,
 seller uuid not null references public.show_booths on delete cascade,
 listing uuid not null unique default gen_random_uuid(),
 units int not null check(units between 0 and 100000),
 cents int not null check(cents between 1 and 100000000),
 bin text not null, note text not null default ''
);
create index on public.show_stock(seller);
create table public.show_orders (
 seller uuid not null references public.show_booths on delete cascade,
 number integer not null, secret uuid not null unique,
 checkout_id text unique, delivery jsonb, shipping_cents integer, charged_total bigint,
 phase text not null default 'requested',
 deadline timestamptz not null default now()+interval '20 minutes',
 lines jsonb not null, total bigint not null,
 primary key(seller,number)
);
create index show_active_orders on public.show_orders(seller,phase,deadline) where phase in ('requested','picking','ready','checkout','packing');
create table public.show_limits (bucket text primary key, hits integer not null, until_at timestamptz not null);
alter table public.show_limits enable row level security;
alter table public.show_booths enable row level security;
alter table public.show_stock enable row level security;
alter table public.show_orders enable row level security;
revoke all on public.show_booths, public.show_stock, public.show_orders, public.show_limits from public,anon,authenticated;
grant all on public.show_booths, public.show_stock, public.show_orders, public.show_limits to service_role;

-- A marketplace publish or reimport must not silently change a show listing.
create function public.show_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.show_stock where item=old.id and units>0) then
   raise exception 'Remove this card from Card Show before changing inventory';
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke execute on function public.show_guard() from public,anon,authenticated;
create trigger guard_show before delete or update
on public.single_inventory_items for each row execute function public.show_guard();

create function public.show_api(actor uuid, p jsonb, bucket_id text) returns jsonb
language plpgsql set search_path=public,pg_temp as $$
declare
 a text:=p->>'action'; b show_booths; ord show_orders; st show_stock;
 inv single_inventory_items; x jsonb; result jsonb; lines jsonb:='[]'; amount bigint:=0;
 num int; n int; held int; term text:=lower(trim(coalesce(p->>'q','')));
 pattern text; rolekey text:=p->>'role'; colors text:=p->>'colors';
begin
 if a='payment' then
   -- Only the server's verified webhook handler supplies a Checkout session.
   select * into b from show_booths where seller=(select seller from show_orders where checkout_id=p->>'session') for update;
   if not found then return 'null'::jsonb; end if;
   select * into strict ord from show_orders where checkout_id=p->>'session';
   if ord.phase<>'checkout' then return '{}'::jsonb; end if;
   if p->>'status'='expired' then
     update show_orders set phase='expired' where checkout_id=ord.checkout_id;
     return '{}'::jsonb;
   end if;
   if (p->>'status') is distinct from 'paid' or (p->>'subtotal')::bigint is distinct from ord.total
     or (p->>'shipping')::integer is distinct from ord.shipping_cents
     or (p->>'charged')::bigint < ord.total+ord.shipping_cents or p->>'charged' is null or p->>'delivery' is null
     then raise exception 'Payment mismatch'; end if;
   actor:=b.seller;
 elsif actor is not null then
   insert into show_booths(seller) values(actor) on conflict do nothing;
   select * into b from show_booths where seller=actor for update;
 else
   if a not in ('join','visit','search','order','track','checkout','restore') then raise exception 'Forbidden'; end if;
   delete from show_limits where until_at<now();
   insert into show_limits values(bucket_id,1,now()+interval '1 minute')
     on conflict(bucket) do update set hits=show_limits.hits+1 returning hits into n;
   if n>(case when a='join' then 12 when a='checkout' then 8 when a='order' then 20 else 180 end) then return jsonb_build_object('error','Please wait a minute.'); end if;
   if a='join' then
     select jsonb_build_object('code',min(code::text)) into result from show_booths
       where (opened or code::text=p->>'store') and left(code::text,8)=p->>'code' having count(*)=1;
     return coalesce(result,jsonb_build_object('error','No open table found. Check the code or scan the QR sign.'));
   end if;
   select * into b from show_booths where code=(p->>'code')::uuid for update;
   if not found or (not b.opened and a<>'track' and (a='order' or b.code::text is distinct from p->>'store')) then return jsonb_build_object('error','This table is closed.'); end if;
 end if;
 update show_orders set phase='expired' where seller=b.seller and phase in ('requested','picking','ready') and deadline<=now();
 if a='visit' then return jsonb_build_object('title',b.title,'open',b.opened); end if;
 if a='settings' then
   if (p->>'rotate')::boolean and (b.code::text=p->>'store' or exists(select from show_orders where seller=actor and phase in ('requested','picking','ready','checkout','packing'))) then raise exception 'Active store'; end if;
   update show_booths set opened=(p->>'open')::boolean,title=trim(p->>'title'),
   code=case when (p->>'rotate')::boolean then gen_random_uuid() else code end where seller=actor;
 elsif a='stock' then
   select * into inv from single_inventory_items where id=(p->>'id')::bigint and user_id=actor and inventory_status='staged' for update;
   if (p->>'units')::int>0 and (to_jsonb(inv)->>'marketplace_visible'='true' or to_jsonb(inv)->>'qship_supply_opt_in'='true') then
     raise exception 'Already listed elsewhere';
   end if;
   if inv.id is null or (p->>'units')::int>inv.quantity then raise exception 'Invalid inventory'; end if;
   if exists(select from show_orders o, jsonb_array_elements(o.lines) l where o.seller=actor and o.phase in ('requested','picking','ready','checkout') and l->>'item'=inv.id::text) then raise exception 'On hold'; end if;
   if (p->>'units')::int=0 then delete from show_stock where item=inv.id;
   else
    insert into show_stock(item,seller,units,cents,bin,note) values(inv.id,actor,(p->>'units')::int,(p->>'cents')::int,p->>'bin',p->>'note')
    on conflict(item) do update set units=excluded.units,cents=excluded.cents,bin=excluded.bin,note=excluded.note,seller=actor;
   end if;
 elsif a='inventory' then
   select jsonb_agg(t) into result from (
    select i.id::text,i.card_name as name,i.set_code as edition,i.collector_number as print,i.foil,i.condition,i.language,i.quantity,
      s.units,s.cents,s.bin,s.note,i.image_url as image
    from single_inventory_items i left join show_stock s on i.id=s.item and s.seller=actor
    where i.user_id=actor and i.inventory_status='staged' and i.quantity>0
      and (to_jsonb(i)->>'marketplace_visible') is distinct from 'true'
      and (to_jsonb(i)->>'qship_supply_opt_in') is distinct from 'true'
      and position(term in lower(i.card_name))>0 and (not (p->>'listed')::boolean or s.units>0)
    order by i.card_name,i.id limit 26 offset (p->>'offset')::int
   ) t;
   return coalesce(result,'[]');
 elsif a in ('search','restore') then
   if a='restore' then colors:=''; rolekey:='Any'; end if;
   pattern:=case rolekey
    when 'Draw' then 'draw (a|two|three|x|cards|that many)'
    when 'Ramp' then 'add [^{.]*[{]|search your library for [^.]*land'
    when 'Removal' then '(destroy|exile) target'
    when 'Sacrifice' then 'sacrifice (a|another|one or more) [^.]*creature'
    when 'Tokens' then 'create [^.]*token'
    when 'Recursion' then 'return [^.]*graveyard'
    when 'Protection' then 'hexproof|indestructible|protection from'
   end;
   if a='search' and length(term)<2 and pattern is null and rolekey<>'House' then return '[]'; end if;
   select jsonb_agg(t) into result from (
    select s.listing as id,i.card_name as name,i.image_url as image,i.set_code as edition,i.collector_number as print,
      i.foil,i.condition,i.language,s.cents,i.oracle_text as rules,i.type_line as kind,s.note
    from show_stock s join single_inventory_items i on i.id=s.item and i.user_id=s.seller
    where s.seller=b.seller and i.inventory_status='staged' and s.units>0
      and s.units>(select coalesce(sum((l->>'qty')::int),0) from show_orders o,jsonb_array_elements(o.lines) l
        where o.seller=b.seller and o.phase in ('requested','picking','ready','checkout') and l->>'item'=s.item::text)
      and (a<>'restore' or (p->'ids') ? s.listing::text)
      and (p->>'budget' is null or s.cents<=(p->>'budget')::int)
      and (colors='' or (i.oracle_text is not null and i.color_identity <@ string_to_array(colors,null)))
      and (rolekey<>'House' or s.note<>'')
      and (pattern is null or i.oracle_text~*pattern)
      and position(term in lower(concat_ws(' ',i.card_name,i.type_line,i.oracle_text,i.set_code)))>0
    order by (lower(i.card_name)=term) desc,starts_with(lower(i.card_name),term) desc,(s.note<>'') desc,s.cents,s.listing limit case when a='restore' then 30 else 12 end
   ) t;
   return coalesce(result,'[]');
 elsif a in ('order','checkout') then
   select * into ord from show_orders where secret=(p->>'secret')::uuid and seller=b.seller;
   if found and ord.checkout_id is distinct from (p->>'session') then raise exception 'Wrong checkout'; end if;
   if not found then
    for x in select * from jsonb_array_elements(p->'cart') loop
     select * into st from show_stock where seller=b.seller and listing=(x->>'id')::uuid and cents=(x->>'cents')::int;
     if not found then raise exception 'Changed listing'; end if;
     select * into strict inv from single_inventory_items where id=st.item and user_id=b.seller and inventory_status='staged';
     select coalesce(sum((l->>'qty')::int),0) into held from show_orders o,jsonb_array_elements(o.lines) l
       where o.seller=b.seller and o.phase in ('requested','picking','ready','checkout') and l->>'item'=st.item::text;
     n:=(x->>'qty')::int;
     if n<1 or n+held>least(inv.quantity,st.units) or lines @> jsonb_build_array(jsonb_build_object('item',st.item)) then raise exception 'Unavailable'; end if;
     lines:=lines||jsonb_build_object('item',st.item,'name',inv.card_name,'edition',inv.set_code,'print',inv.collector_number,
      'condition',inv.condition,'foil',inv.foil,'language',inv.language,'bin',st.bin,'qty',n,'cents',st.cents);
     amount:=amount+n::bigint*st.cents;
    end loop;
    if amount<=0 then raise exception 'Empty'; end if;
    update show_booths set serial=serial+1 where seller=b.seller returning serial into num;
    insert into show_orders(seller,number,secret,lines,total,phase,checkout_id,shipping_cents,deadline)
      values(b.seller,num,(p->>'secret')::uuid,lines,amount,
        case when a='checkout' then 'checkout' else 'requested' end,p->>'session',(p->>'shipping')::int,
        coalesce(to_timestamp((p->>'expires')::bigint),now()+interval '20 minutes')) returning * into ord;
   end if;
 elsif a='track' then
   select * into strict ord from show_orders where seller=b.seller and secret=(p->>'secret')::uuid;
 elsif a='phase' and p->>'phase'='shipped' then
   update show_orders set phase='shipped' where seller=actor and number=(p->>'number')::int and phase='packing';
   if not found then raise exception 'Invalid transition'; end if;
 elsif a in ('phase','payment') then
   if a='phase' then
   select * into strict ord from show_orders where seller=actor and number=(p->>'number')::int and phase in ('requested','picking','ready');
   end if;
   if a='payment' or (p->>'phase'='paid' and ord.phase='ready') then
    for x in select * from jsonb_array_elements(ord.lines) loop
     n:=(x->>'qty')::int;
     update show_stock set units=units-n where item=(x->>'item')::bigint and seller=actor returning * into strict st;
     -- Temporarily remove the listing inside this transaction for the inventory guard.
     delete from show_stock where item=st.item;
     update single_inventory_items set quantity=quantity-n,inventory_status=case when quantity=n then 'completed' else 'staged' end
      where id=st.item and user_id=actor and quantity>=n and inventory_status='staged';
     if not found then raise exception 'Stock changed'; end if;
     if st.units>0 then insert into show_stock select st.*; end if;
    end loop;
   elsif not (p->>'phase'='cancelled' or (ord.phase='requested' and p->>'phase'='picking') or (ord.phase='picking' and p->>'phase'='ready')) then raise exception 'Invalid transition'; end if;
   if a='payment' then
     update show_orders set phase='packing',delivery=p->'delivery',charged_total=(p->>'charged')::bigint where checkout_id=ord.checkout_id;
     return '{}'::jsonb;
   end if;
   update show_orders set phase=p->>'phase' where seller=actor and number=ord.number;
 end if;
 if a in ('order','track','checkout') then
  return jsonb_build_object('number',ord.number,'phase',ord.phase,'deadline',ord.deadline,'session',ord.checkout_id,'online',ord.checkout_id is not null,'total',coalesce(ord.charged_total,ord.total),
   'lines',(select jsonb_agg(l-'bin'-'item') from jsonb_array_elements(ord.lines) l));
 end if;
 select * into b from show_booths where seller=actor;
 return jsonb_build_object('code',b.code,'title',b.title,'open',b.opened,
 'listed',(select count(*) from show_stock where seller=actor and units>0),
 'orders',coalesce((select jsonb_agg(to_jsonb(t)) from (
  select number,phase,deadline,checkout_id,show_orders.lines,coalesce(charged_total,total) as total,delivery,checkout_id is not null as online from show_orders where seller=actor
  order by (phase in ('requested','picking','ready','packing','checkout')) desc,number desc limit 150
 ) t),'[]'));
end $$;
revoke execute on function public.show_api(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.show_api(uuid,jsonb,text) to service_role;
