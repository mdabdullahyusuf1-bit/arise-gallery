-- Arise Gallery: পেমেন্টের ডেটাবেজ (Supabase)
-- Supabase > SQL Editor এ পুরোটা পেস্ট করে Run করুন। বারবার চালালেও সমস্যা নেই।
-- ইউজারের তথ্য MongoDB তে থাকে; এখানে শুধু ইউজার আইডি (লেখা) রাখা হয়।
-- কোনো পলিসি নেই, তাই ব্রাউজারের public/publishable key দিয়ে এই টেবিলে কিছুই পড়া বা লেখা যায় না।
-- শুধু আপনার সার্ভার secret key দিয়ে অ্যাক্সেস করে।

create table if not exists public.payments (
  id            bigint generated always as identity primary key,
  user_id       text not null,
  trx_id        text not null,
  sender_number text not null,
  amount        integer not null check (amount > 0),
  status        text not null default 'pending' check (status in ('pending','approved','rejected')),
  note          text,
  created_at    timestamptz not null default now(),
  reviewed_at   timestamptz,
  reviewed_by   text
);
-- একই TrxID দুইবার চলবে না (বাতিল হলে আবার দেওয়া যাবে)
create unique index if not exists uq_payments_trx on public.payments (trx_id) where status <> 'rejected';
create index if not exists ix_payments_user on public.payments (user_id);

create table if not exists public.payment_items (
  payment_id bigint not null references public.payments(id) on delete cascade,
  course_id  text   not null,
  price      integer not null,
  primary key (payment_id, course_id)
);

create table if not exists public.enrollments (
  user_id    text not null,
  course_id  text not null,
  payment_id bigint references public.payments(id),
  granted_at timestamptz not null default now(),
  primary key (user_id, course_id)
);

create table if not exists public.audit_log (
  id         bigint generated always as identity primary key,
  admin_id   text not null,
  action     text not null,
  payment_id bigint,
  at         timestamptz not null default now()
);

alter table public.payments      enable row level security;
alter table public.payment_items enable row level security;
alter table public.enrollments   enable row level security;
alter table public.audit_log     enable row level security;
revoke all on public.payments, public.payment_items, public.enrollments, public.audit_log from anon, authenticated;

-- পেমেন্ট জমা (একসাথে সব যাচাই, এক লেনদেনে)
create or replace function public.submit_payment(p_user text, p_trx text, p_sender text, p_amount integer, p_items jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare pid bigint;
begin
  perform pg_advisory_xact_lock(hashtext(p_user));
  if exists (select 1 from enrollments e where e.user_id = p_user
             and e.course_id in (select i->>'course_id' from jsonb_array_elements(p_items) i)) then
    raise exception 'ALREADY_OWNED';
  end if;
  if exists (select 1 from payment_items pi join payments p on p.id = pi.payment_id
             where p.user_id = p_user and p.status = 'pending'
             and pi.course_id in (select i->>'course_id' from jsonb_array_elements(p_items) i)) then
    raise exception 'DUP_PENDING';
  end if;
  begin
    insert into payments(user_id, trx_id, sender_number, amount) values (p_user, p_trx, p_sender, p_amount) returning id into pid;
  exception when unique_violation then
    raise exception 'DUP_TRX';
  end;
  insert into payment_items(payment_id, course_id, price)
    select pid, i->>'course_id', (i->>'price')::integer from jsonb_array_elements(p_items) i;
  return pid;
end $$;

-- অ্যাডমিনের অনুমোদন/বাতিল (একবারই কাজ করে, অনুমোদনে কোর্স অ্যাক্সেস একই লেনদেনে চালু হয়)
create or replace function public.review_payment(p_id bigint, p_action text, p_admin text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare pay payments%rowtype;
begin
  select * into pay from payments where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if pay.status <> 'pending' then raise exception 'NOT_PENDING'; end if;
  if p_action = 'approve' then
    update payments set status = 'approved', reviewed_at = now(), reviewed_by = p_admin where id = p_id;
    insert into enrollments(user_id, course_id, payment_id)
      select pay.user_id, course_id, p_id from payment_items where payment_id = p_id
      on conflict do nothing;
  elsif p_action = 'reject' then
    update payments set status = 'rejected', note = p_note, reviewed_at = now(), reviewed_by = p_admin where id = p_id;
  else
    raise exception 'BAD_ACTION';
  end if;
  insert into audit_log(admin_id, action, payment_id) values (p_admin, p_action, p_id);
end $$;

-- এই ফাংশন শুধু সার্ভার (service_role) চালাতে পারবে, ব্রাউজার নয়
revoke execute on function public.submit_payment(text, text, text, integer, jsonb) from public, anon, authenticated;
revoke execute on function public.review_payment(bigint, text, text, text)        from public, anon, authenticated;
grant  execute on function public.submit_payment(text, text, text, integer, jsonb) to service_role;
grant  execute on function public.review_payment(bigint, text, text, text)        to service_role;
grant  all on public.payments, public.payment_items, public.enrollments, public.audit_log to service_role;
