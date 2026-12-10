set check_function_bodies = off;

create table public.audit_log (
  audit_id bigint generated always as identity not null,
  table_name character varying(30) not null,
  action character varying(7) not null,
  record_key character varying(60),
  old_values jsonb,
  new_values jsonb,
  action_by character varying(50) not null,
  action_at timestamp with time zone default now() not null
);

create table public.customer (
  custno character varying(5) not null,
  custname character varying(20),
  address character varying(50),
  payterm character varying(3),
  is_deleted boolean default false not null,
  stamp character varying(60),
  active boolean default true not null
);

create table public.department (
  deptcode character varying(3) not null,
  deptname character varying(20),
  is_deleted boolean default false not null,
  stamp character varying(60)
);

create table public.employee (
  empno character varying(5) not null,
  lastname character varying(15),
  firstname character varying(15),
  gender character(1),
  birthdate date,
  hiredate date,
  sepdate date,
  is_deleted boolean default false not null,
  stamp character varying(60)
);

create table public.job (
  jobcode character varying(4) not null,
  jobdesc character varying(20),
  is_deleted boolean default false not null,
  stamp character varying(60)
);

create table public.jobhistory (
  empno character varying(5) not null,
  jobcode character varying(4) not null,
  effdate date not null,
  salary numeric(10,2),
  deptcode character varying(4),
  is_deleted boolean default false not null,
  stamp character varying(60)
);

create table public.payment (
  orno character varying(8) not null,
  paydate date,
  amount numeric(10,2),
  transno character varying(8),
  is_deleted boolean default false not null,
  stamp character varying(60)
);

create table public.pricehist (
  effdate date not null,
  prodcode character varying(6) not null,
  unitprice numeric(10,2),
  is_deleted boolean default false not null,
  stamp character varying(60)
);

create table public.product (
  prodcode character varying(6) not null,
  description character varying(30),
  unit character varying(3),
  is_deleted boolean default false not null,
  stamp character varying(60)
);

create table public.sales (
  transno character varying(8) not null,
  salesdate date,
  custno character varying(5),
  empno character varying(5),
  is_deleted boolean default false not null,
  stamp character varying(60)
);

create table public.salesdetail (
  transno character varying(8) not null,
  prodcode character varying(6) not null,
  quantity numeric(10,2),
  is_deleted boolean default false not null,
  stamp character varying(60)
);

create table public.invites (
  email text not null,
  first_name text,
  last_name text,
  role text default 'user'::text not null,
  status text default 'approved'::text not null,
  invited_by uuid default auth.uid(),
  created_at timestamp with time zone default now() not null
);

create table public.profiles (
  id uuid not null,
  email text,
  first_name text,
  last_name text,
  role text default 'user'::text not null,
  status text default 'pending'::text not null,
  created_at timestamp with time zone default now() not null,
  rights text[] default '{}'::text[] not null
);

create or replace function public.add_price(p_prodcode text, p_effdate date, p_unitprice numeric)
 returns void
 language plpgsql
 security definer set search_path to 'public'
as $function$
begin
  if not public.is_approved() then
    raise exception 'You must be signed in with an approved account.';
  end if;

  perform 1 from public.product where prodcode = p_prodcode and not is_deleted;
  if not found then
    raise exception 'Product % was not found.', p_prodcode;
  end if;
  insert into public.pricehist (effdate, prodcode, unitprice)
  values (p_effdate, p_prodcode, p_unitprice)
  on conflict (effdate, prodcode)
  do update set unitprice = excluded.unitprice, is_deleted = false
     where public.pricehist.is_deleted;
  if not found then
    raise exception 'A price for % already exists for this product.', p_effdate;
  end if;
end;
$function$;

create or replace function public.audit_stamp(p_action text)
 returns text
 language sql
 stable
as $function$
select p_action || ' ' || audit_user() || ' ' ||
         to_char(now() at time zone 'Asia/Manila', 'YYYY-MM-DD HH12:MI AM');
$function$;

create or replace function public.audit_user()
 returns text
 language sql
 stable security definer set search_path to 'public'
as $function$
select left(
    coalesce(
      nullif(current_setting('app.username', true), ''),
      (select p.email from public.profiles p where p.id = auth.uid()),
      session_user::text
    ), 30);
$function$;

create or replace function public.delete_customer(p_custno text)
 returns void
 language plpgsql
 security definer set search_path to 'public'
as $function$
begin
  if not public.is_admin() then
    raise exception 'Only admins and super admins can delete customers.';
  end if;

  update public.customer set is_deleted = true
  where custno = p_custno and not is_deleted;
  if not found then
    raise exception 'Customer % was not found.', p_custno;
  end if;
end;
$function$;

create or replace function public.delete_price(p_prodcode text, p_effdate date)
 returns void
 language plpgsql
 security definer set search_path to 'public'
as $function$
begin
  if not public.is_approved() then
    raise exception 'You must be signed in with an approved account.';
  end if;

  update public.pricehist set is_deleted = true
  where prodcode = p_prodcode and effdate = p_effdate and not is_deleted;
  if not found then
    raise exception 'Price not found.';
  end if;
end;
$function$;

create or replace function public.delete_product(p_prodcode text)
 returns void
 language plpgsql
 security definer set search_path to 'public'
as $function$
begin
  if not public.is_approved() then
    raise exception 'You must be signed in with an approved account.';
  end if;

  perform 1 from public.product where prodcode = p_prodcode and not is_deleted;
  if not found then
    raise exception 'Product % was not found.', p_prodcode;
  end if;
  update public.pricehist set is_deleted = true where prodcode = p_prodcode and not is_deleted;
  update public.product set is_deleted = true where prodcode = p_prodcode;
end;
$function$;

create or replace function public.handle_new_user()
 returns trigger
 language plpgsql
 security definer set search_path to 'public'
as $function$
declare
  inv public.invites%rowtype;
begin
  select * into inv from public.invites where email = lower(new.email);
  if found then
    insert into public.profiles (id, email, first_name, last_name, role, status)
    values (new.id, new.email,
      coalesce(nullif(inv.first_name, ''), new.raw_user_meta_data ->> 'first_name'),
      coalesce(nullif(inv.last_name,  ''), new.raw_user_meta_data ->> 'last_name'),
      inv.role, inv.status);
    delete from public.invites where email = inv.email;
  else
    insert into public.profiles (id, email, first_name, last_name)
    values (new.id, new.email,
      new.raw_user_meta_data ->> 'first_name',
      new.raw_user_meta_data ->> 'last_name');
  end if;
  return new;
end;
$function$;

create or replace function public.is_admin()
 returns boolean
 language sql
 stable security definer set search_path to 'public'
as $function$
select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'superadmin') and status = 'approved');
$function$;

create or replace function public.is_approved()
 returns boolean
 language sql
 stable security definer set search_path to 'public'
as $function$
select exists (select 1 from public.profiles where id = auth.uid() and status = 'approved');
$function$;

create or replace function public.is_superadmin()
 returns boolean
 language sql
 stable security definer set search_path to 'public'
as $function$
select exists (select 1 from public.profiles where id = auth.uid() and role = 'superadmin' and status = 'approved');
$function$;

create or replace function public.notify_superadmins_of_pending()
 returns trigger
 language plpgsql
 security definer set search_path to 'public'
as $function$
declare
  api_key    text;
  recipients text[];
  who        text;
begin
  if new.status <> 'pending' then
    return new;
  end if;
  select array_agg(email) into recipients from public.profiles
  where role = 'superadmin' and status = 'approved' and email is not null;
  if recipients is null then
    return new;
  end if;
  select decrypted_secret into api_key from vault.decrypted_secrets
  where name = 'resend_api_key' limit 1;
  if api_key is null then
    return new;
  end if;
  who := coalesce(nullif(trim(concat_ws(' ', new.first_name, new.last_name)), ''), '(no name)');
  perform net.http_post(
    url     := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || api_key),
    body    := jsonb_build_object(
      'from', 'Hope, Inc. ERP <onboarding@resend.dev>',
      'to', to_jsonb(recipients),
      'subject', 'New account waiting for approval: ' || who,
      'text', 'A new user registered and is waiting for approval.' || E'\n\n' ||
              'Name: ' || who || E'\n' || 'Email: ' || new.email || E'\n\n' ||
              'Open User Management on the Hope, Inc. ERP site and click Approve (or Reject).'));
  return new;
exception when others then
  return new;
end;
$function$;

create or replace function public.restore_product(p_prodcode text)
 returns void
 language plpgsql
 security definer set search_path to 'public'
as $function$
begin
  if not public.is_admin() then
    raise exception 'Only admins and super admins can restore products.';
  end if;

  update public.product set is_deleted = false where prodcode = p_prodcode and is_deleted;
  if not found then
    raise exception 'Deleted product % was not found.', p_prodcode;
  end if;
  update public.pricehist set is_deleted = false where prodcode = p_prodcode and is_deleted;
end;
$function$;

create or replace function public.touch_row()
 returns trigger
 language plpgsql
 
as $function$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$function$;

create or replace function public.trg_audit_log()
 returns trigger
 language plpgsql
 security definer set search_path to 'public'
as $function$
declare
  v_action text;
  v_key    text;
begin
  select string_agg(to_jsonb(new) ->> k, '|' order by ord) into v_key
    from unnest(tg_argv) with ordinality as t(k, ord);
  if tg_op = 'INSERT' then
    insert into audit_log (table_name, action, record_key, old_values, new_values, action_by)
    values (tg_table_name, 'ADD', v_key, null, to_jsonb(new), audit_user());
  else
    if (to_jsonb(old) - 'stamp') = (to_jsonb(new) - 'stamp') then
      return null;
    end if;
    v_action := case
                  when not old.is_deleted and new.is_deleted then 'DELETE'
                  when old.is_deleted and not new.is_deleted then 'RESTORE'
                  else 'EDIT'
                end;
    insert into audit_log (table_name, action, record_key, old_values, new_values, action_by)
    values (tg_table_name, v_action, v_key, to_jsonb(old), to_jsonb(new), audit_user());
  end if;
  return null;
end;
$function$;

create or replace function public.trg_block_hard_delete()
 returns trigger
 language plpgsql
 
as $function$
begin
  raise exception 'Hard delete/truncate not allowed on %. Use UPDATE ... SET is_deleted = true.', tg_table_name;
end;
$function$;

create or replace function public.trg_check_children()
 returns trigger
 language plpgsql
 security definer set search_path to 'public'
as $function$
declare
  v_n int := 0;
begin
  if not (new.is_deleted and not old.is_deleted) then
    return new;
  end if;
  case tg_table_name
    when 'employee' then
      select count(*) into v_n from (select 1 from jobhistory where empno = old.empno and not is_deleted union all select 1 from sales where empno = old.empno and not is_deleted) c;
    when 'department' then
      select count(*) into v_n from (select 1 from jobhistory where deptcode = old.deptcode and not is_deleted) c;
    when 'job' then
      select count(*) into v_n from (select 1 from jobhistory where jobcode = old.jobcode and not is_deleted) c;
    when 'customer' then
      select count(*) into v_n from (select 1 from sales where custno = old.custno and not is_deleted) c;
    when 'sales' then
      select count(*) into v_n from (select 1 from salesdetail where transno = old.transno and not is_deleted union all select 1 from payment where transno = old.transno and not is_deleted) c;
    when 'product' then
      select count(*) into v_n from (select 1 from salesdetail where prodcode = old.prodcode and not is_deleted union all select 1 from pricehist where prodcode = old.prodcode and not is_deleted) c;
    else
      null;
  end case;
  if v_n > 0 then
    raise exception 'Cannot delete % row: % active related record(s) still exist.', tg_table_name, v_n;
  end if;
  return new;
end;
$function$;

create or replace function public.trg_protect_audit_log()
 returns trigger
 language plpgsql
 
as $function$
begin
  raise exception 'audit_log is append-only.';
end;
$function$;

create or replace function public.trg_set_stamp()
 returns trigger
 language plpgsql
 
as $function$
begin
  if tg_op = 'INSERT' then
    new.stamp := audit_stamp('ADD');
  elsif (to_jsonb(old) - 'stamp') = (to_jsonb(new) - 'stamp') then
    new.stamp := old.stamp;
  elsif not old.is_deleted and new.is_deleted then
    new.stamp := audit_stamp('DELETE');
  elsif old.is_deleted and not new.is_deleted then
    new.stamp := audit_stamp('RESTORE');
  else
    new.stamp := audit_stamp('EDIT');
  end if;
  return new;
end;
$function$;

alter table public.audit_log add constraint audit_log_pkey primary key (audit_id);

alter table public.audit_log add constraint audit_log_action_check check (action in ('ADD', 'EDIT', 'DELETE', 'RESTORE'));

alter table public.customer add constraint customer_pkey primary key (custno);

alter table public.department add constraint department_pkey primary key (deptcode);

alter table public.employee add constraint employee_pkey primary key (empno);

alter table public.job add constraint job_pkey primary key (jobcode);

alter table public.jobhistory add constraint jobhistory_pkey primary key (empno, jobcode, effdate);

alter table public.payment add constraint payment_pkey primary key (orno);

alter table public.pricehist add constraint pricehist_pkey primary key (effdate, prodcode);

alter table public.product add constraint product_pkey primary key (prodcode);

alter table public.sales add constraint sales_pkey primary key (transno);

alter table public.salesdetail add constraint salesdetail_pkey primary key (transno, prodcode);

alter table public.invites add constraint invites_pkey primary key (email);

alter table public.profiles add constraint profiles_pkey primary key (id);

alter table public.employee add constraint gender_ck check (gender in ('M', 'F'));

alter table public.invites add constraint invites_email_check check (email = lower(email));

alter table public.invites add constraint invites_role_check check (role in ('superadmin', 'admin', 'user'));

alter table public.invites add constraint invites_status_check check (status in ('pending', 'approved'));

alter table public.customer add constraint pay_ck check (payterm in ('COD', '30D', '45D'));

alter table public.profiles add constraint profiles_role_check check (role in ('superadmin', 'admin', 'user'));

alter table public.profiles add constraint profiles_status_check check (status in ('pending', 'approved', 'rejected', 'blocked'));

alter table public.salesdetail add constraint quantity_ck check (quantity >= 0.0);

alter table public.jobhistory add constraint salary_ck check (salary >= 0.0);

alter table public.product add constraint unit_ck check (unit in ('pc', 'ea', 'mtr', 'pkg', 'ltr'));

alter table public.pricehist add constraint unitp_ck check (unitprice > 0);

alter table public.invites add constraint invites_invited_by_fkey foreign key (invited_by) references public.profiles(id) on delete set null;

alter table public.profiles add constraint profiles_id_fkey foreign key (id) references auth.users(id) on delete cascade;

alter table public.jobhistory add constraint jobhistory_deptcode_fkey foreign key (deptcode) references public.department(deptcode);

alter table public.jobhistory add constraint jobhistory_empno_fkey foreign key (empno) references public.employee(empno);

alter table public.jobhistory add constraint jobhistory_jobcode_fkey foreign key (jobcode) references public.job(jobcode);

alter table public.payment add constraint payment_transno_fkey foreign key (transno) references public.sales(transno);

alter table public.pricehist add constraint pricehist_prodcode_fkey foreign key (prodcode) references public.product(prodcode);

alter table public.sales add constraint sales_custno_fkey foreign key (custno) references public.customer(custno);

alter table public.sales add constraint sales_empno_fkey foreign key (empno) references public.employee(empno);

alter table public.salesdetail add constraint salesdetail_prodcode_fkey foreign key (prodcode) references public.product(prodcode);

alter table public.salesdetail add constraint salesdetail_transno_fkey foreign key (transno) references public.sales(transno);

create view public.customer_active with (security_invoker=true) as
 select custno, custname, address, payterm, is_deleted, stamp from public.customer where not is_deleted;

create view public.department_active with (security_invoker=true) as
 select deptcode, deptname, is_deleted, stamp from public.department where not is_deleted;

create view public.employee_active with (security_invoker=true) as
 select empno, lastname, firstname, gender, birthdate, hiredate, sepdate, is_deleted, stamp from public.employee where not is_deleted;

create view public.job_active with (security_invoker=true) as
 select jobcode, jobdesc, is_deleted, stamp from public.job where not is_deleted;

create view public.jobhistory_active with (security_invoker=true) as
 select empno, jobcode, effdate, salary, deptcode, is_deleted, stamp from public.jobhistory where not is_deleted;

create view public.payment_active with (security_invoker=true) as
 select orno, paydate, amount, transno, is_deleted, stamp from public.payment where not is_deleted;

create view public.pricehist_active with (security_invoker=true) as
 select effdate, prodcode, unitprice, is_deleted, stamp from public.pricehist where not is_deleted;

create view public.product_active with (security_invoker=true) as
 select prodcode, description, unit, is_deleted, stamp from public.product where not is_deleted;

create view public.sales_active with (security_invoker=true) as
 select transno, salesdate, custno, empno, is_deleted, stamp from public.sales where not is_deleted;

create view public.salesdetail_active with (security_invoker=true) as
 select transno, prodcode, quantity, is_deleted, stamp from public.salesdetail where not is_deleted;

create trigger audit_log_protect_row before delete or update on public.audit_log for each row execute function public.trg_protect_audit_log();

create trigger audit_log_protect_truncate before truncate on public.audit_log for each statement execute function public.trg_protect_audit_log();

create trigger customer_aiu_audit after insert or update on public.customer for each row execute function public.trg_audit_log('custno');

create trigger customer_bd_block before delete on public.customer for each row execute function public.trg_block_hard_delete();

create trigger customer_biu_stamp before insert or update on public.customer for each row execute function public.trg_set_stamp();

create trigger customer_bt_block before truncate on public.customer for each statement execute function public.trg_block_hard_delete();

create trigger customer_bu_check before update on public.customer for each row execute function public.trg_check_children();

create trigger department_aiu_audit after insert or update on public.department for each row execute function public.trg_audit_log('deptcode');

create trigger department_bd_block before delete on public.department for each row execute function public.trg_block_hard_delete();

create trigger department_biu_stamp before insert or update on public.department for each row execute function public.trg_set_stamp();

create trigger department_bt_block before truncate on public.department for each statement execute function public.trg_block_hard_delete();

create trigger department_bu_check before update on public.department for each row execute function public.trg_check_children();

create trigger employee_aiu_audit after insert or update on public.employee for each row execute function public.trg_audit_log('empno');

create trigger employee_bd_block before delete on public.employee for each row execute function public.trg_block_hard_delete();

create trigger employee_biu_stamp before insert or update on public.employee for each row execute function public.trg_set_stamp();

create trigger employee_bt_block before truncate on public.employee for each statement execute function public.trg_block_hard_delete();

create trigger employee_bu_check before update on public.employee for each row execute function public.trg_check_children();

create trigger job_aiu_audit after insert or update on public.job for each row execute function public.trg_audit_log('jobcode');

create trigger job_bd_block before delete on public.job for each row execute function public.trg_block_hard_delete();

create trigger job_biu_stamp before insert or update on public.job for each row execute function public.trg_set_stamp();

create trigger job_bt_block before truncate on public.job for each statement execute function public.trg_block_hard_delete();

create trigger job_bu_check before update on public.job for each row execute function public.trg_check_children();

create trigger jobhistory_aiu_audit after insert or update on public.jobhistory for each row execute function public.trg_audit_log('empno', 'jobcode', 'effdate');

create trigger jobhistory_bd_block before delete on public.jobhistory for each row execute function public.trg_block_hard_delete();

create trigger jobhistory_biu_stamp before insert or update on public.jobhistory for each row execute function public.trg_set_stamp();

create trigger jobhistory_bt_block before truncate on public.jobhistory for each statement execute function public.trg_block_hard_delete();

create trigger jobhistory_bu_check before update on public.jobhistory for each row execute function public.trg_check_children();

create trigger payment_aiu_audit after insert or update on public.payment for each row execute function public.trg_audit_log('orno');

create trigger payment_bd_block before delete on public.payment for each row execute function public.trg_block_hard_delete();

create trigger payment_biu_stamp before insert or update on public.payment for each row execute function public.trg_set_stamp();

create trigger payment_bt_block before truncate on public.payment for each statement execute function public.trg_block_hard_delete();

create trigger payment_bu_check before update on public.payment for each row execute function public.trg_check_children();

create trigger pricehist_aiu_audit after insert or update on public.pricehist for each row execute function public.trg_audit_log('effdate', 'prodcode');

create trigger pricehist_bd_block before delete on public.pricehist for each row execute function public.trg_block_hard_delete();

create trigger pricehist_biu_stamp before insert or update on public.pricehist for each row execute function public.trg_set_stamp();

create trigger pricehist_bt_block before truncate on public.pricehist for each statement execute function public.trg_block_hard_delete();

create trigger pricehist_bu_check before update on public.pricehist for each row execute function public.trg_check_children();

create trigger product_aiu_audit after insert or update on public.product for each row execute function public.trg_audit_log('prodcode');

create trigger product_bd_block before delete on public.product for each row execute function public.trg_block_hard_delete();

create trigger product_biu_stamp before insert or update on public.product for each row execute function public.trg_set_stamp();

create trigger product_bt_block before truncate on public.product for each statement execute function public.trg_block_hard_delete();

create trigger product_bu_check before update on public.product for each row execute function public.trg_check_children();

create trigger sales_aiu_audit after insert or update on public.sales for each row execute function public.trg_audit_log('transno');

create trigger sales_bd_block before delete on public.sales for each row execute function public.trg_block_hard_delete();

create trigger sales_biu_stamp before insert or update on public.sales for each row execute function public.trg_set_stamp();

create trigger sales_bt_block before truncate on public.sales for each statement execute function public.trg_block_hard_delete();

create trigger sales_bu_check before update on public.sales for each row execute function public.trg_check_children();

create trigger salesdetail_aiu_audit after insert or update on public.salesdetail for each row execute function public.trg_audit_log('transno', 'prodcode');

create trigger salesdetail_bd_block before delete on public.salesdetail for each row execute function public.trg_block_hard_delete();

create trigger salesdetail_biu_stamp before insert or update on public.salesdetail for each row execute function public.trg_set_stamp();

create trigger salesdetail_bt_block before truncate on public.salesdetail for each statement execute function public.trg_block_hard_delete();

create trigger salesdetail_bu_check before update on public.salesdetail for each row execute function public.trg_check_children();

create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create trigger on_profile_created_notify after insert on public.profiles for each row execute function public.notify_superadmins_of_pending();

alter table public.audit_log enable row level security;

alter table public.invites enable row level security;

alter table public.profiles enable row level security;

alter table public.customer enable row level security;

alter table public.department enable row level security;

alter table public.employee enable row level security;

alter table public.job enable row level security;

alter table public.jobhistory enable row level security;

alter table public.payment enable row level security;

alter table public.pricehist enable row level security;

alter table public.product enable row level security;

alter table public.sales enable row level security;

alter table public.salesdetail enable row level security;

create policy "admins add invites" on public.invites for insert to public with check (is_admin() and (is_superadmin() or role = 'user'));

create policy "admins cancel invites" on public.invites for delete to public using (is_admin() and (is_superadmin() or role = 'user'));

create policy "admins read all" on public.profiles for select to public using (is_admin());

create policy "admins read audit log" on public.audit_log for select to public using (is_admin());

create policy "admins read invites" on public.invites for select to public using (is_admin());

create policy "admins update users" on public.profiles for update to public using (is_admin() and role = 'user') with check (is_admin() and role = 'user');

create policy "customer add" on public.customer for insert to public with check (is_approved() and not is_deleted and (active or is_admin()));

create policy "customer edit" on public.customer for update to public using (is_approved() and not is_deleted and (active or is_admin())) with check (is_approved() and not is_deleted and (active or is_admin()));

create policy "customer read" on public.customer for select to public using (is_approved() and not is_deleted and (active or is_admin()));

create policy "pricehist add" on public.pricehist for insert to public with check (is_approved() and not is_deleted);

create policy "pricehist edit" on public.pricehist for update to public using (is_approved() and not is_deleted) with check (is_approved() and not is_deleted);

create policy "pricehist read" on public.pricehist for select to public using (is_approved() and (not is_deleted or is_admin()));

create policy "product add" on public.product for insert to public with check (is_approved() and not is_deleted);

create policy "product edit" on public.product for update to public using (is_approved() and not is_deleted) with check (is_approved() and not is_deleted);

create policy "product read" on public.product for select to public using (is_approved() and (not is_deleted or is_admin()));

create policy "read own profile" on public.profiles for select to public using (id = auth.uid());

create policy "superadmins update all" on public.profiles for update to public using (is_superadmin()) with check (is_superadmin());

revoke execute on function public.add_price(text,date,numeric) from public, anon;

revoke execute on function public.delete_customer(text) from public, anon;

revoke execute on function public.delete_price(text,date) from public, anon;

revoke execute on function public.delete_product(text) from public, anon;

revoke execute on function public.restore_product(text) from public, anon;
