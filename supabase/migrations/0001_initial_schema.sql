-- elocal initial database schema
-- Enables Row Level Security (RLS) on every table with defense-in-depth triggers
-- and column-level privileges so users only see their own bookings/messages
-- and nobody can mark themselves verified.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared helper functions
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. admin_users (isolated allowlist; impossible to escalate via profiles)
-- ---------------------------------------------------------------------------

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

drop policy if exists "admin_users_select_self" on public.admin_users;
create policy "admin_users_select_self"
  on public.admin_users
  for select
  to authenticated
  using (user_id = auth.uid());

revoke insert, update, delete on public.admin_users from anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
  );
$$;

grant execute on function public.is_admin() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. profiles (1:1 with auth.users; emails stay inside auth.users)
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 80),
  avatar_url text,
  bio text check (bio is null or char_length(bio) <= 1000),
  home_city text check (home_city is null or char_length(home_city) <= 100),
  languages text[] not null default '{}',
  is_verified boolean not null default false,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_languages_gin_idx
  on public.profiles using gin (languages);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_public" on public.profiles;
create policy "profiles_select_public"
  on public.profiles
  for select
  to anon, authenticated
  using (true);

drop policy if exists "profiles_update_owner" on public.profiles;
create policy "profiles_update_owner"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Column-level privileges: clients can never INSERT, DELETE, or UPDATE is_verified/verified_at
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (display_name, avatar_url, bio, home_city, languages)
  on public.profiles to authenticated;

-- Defense-in-depth trigger blocking self-verification on INSERT or UPDATE
create or replace function public.enforce_profile_protected_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(auth.role(), '') in ('anon', 'authenticated') and not public.is_admin() then
      new.is_verified := false;
      new.verified_at := null;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if (new.is_verified is distinct from old.is_verified
        or new.verified_at is distinct from old.verified_at)
       and coalesce(auth.role(), '') in ('anon', 'authenticated')
       and not public.is_admin() then
      raise exception 'Only admins can modify verification status'
        using errcode = '42501';
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_enforce_protected_fields on public.profiles;
create trigger profiles_enforce_protected_fields
  before insert or update on public.profiles
  for each row execute function public.enforce_profile_protected_fields();

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create profile row whenever a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_display_name text;
begin
  v_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Traveller'
  );
  v_display_name := left(v_display_name, 80);

  insert into public.profiles (id, display_name, is_verified, verified_at)
  values (new.id, v_display_name, false, null)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 3. local_profiles (optional city guide listing)
-- ---------------------------------------------------------------------------

create table if not exists public.local_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  city text not null check (char_length(trim(city)) between 1 and 100),
  city_slug text generated always as (lower(trim(city))) stored,
  country text not null check (char_length(trim(country)) between 1 and 100),
  headline text not null check (char_length(trim(headline)) between 1 and 120),
  description text check (description is null or char_length(description) <= 2000),
  hourly_rate_cents integer not null default 0 check (hourly_rate_cents >= 0 and hourly_rate_cents <= 1000000),
  currency text not null default 'USD' check (char_length(currency) = 3),
  specialties text[] not null default '{}',
  is_active boolean not null default true,
  rating_avg numeric(3,2) not null default 0 check (rating_avg >= 0 and rating_avg <= 5),
  review_count integer not null default 0 check (review_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists local_profiles_city_active_idx
  on public.local_profiles (city_slug, is_active);

create index if not exists local_profiles_specialties_gin_idx
  on public.local_profiles using gin (specialties);

create index if not exists local_profiles_rate_active_idx
  on public.local_profiles (hourly_rate_cents)
  where is_active = true;

alter table public.local_profiles enable row level security;

drop policy if exists "local_profiles_select" on public.local_profiles;
create policy "local_profiles_select"
  on public.local_profiles
  for select
  to anon, authenticated
  using (is_active = true or user_id = auth.uid() or public.is_admin());

drop policy if exists "local_profiles_insert_owner" on public.local_profiles;
create policy "local_profiles_insert_owner"
  on public.local_profiles
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "local_profiles_update_owner" on public.local_profiles;
create policy "local_profiles_update_owner"
  on public.local_profiles
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "local_profiles_delete_owner" on public.local_profiles;
create policy "local_profiles_delete_owner"
  on public.local_profiles
  for delete
  to authenticated
  using (user_id = auth.uid());

-- Clients cannot directly write rating_avg or review_count
revoke insert, update on public.local_profiles from anon, authenticated;
grant insert (user_id, city, country, headline, description, hourly_rate_cents, currency, specialties, is_active)
  on public.local_profiles to authenticated;
grant update (city, country, headline, description, hourly_rate_cents, currency, specialties, is_active)
  on public.local_profiles to authenticated;

create or replace function public.enforce_local_profile_protected_fields()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(auth.role(), '') in ('anon', 'authenticated') then
      new.rating_avg := 0;
      new.review_count := 0;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if (new.rating_avg is distinct from old.rating_avg
        or new.review_count is distinct from old.review_count)
       and coalesce(auth.role(), '') in ('anon', 'authenticated')
       and current_user in ('anon', 'authenticated') then
      raise exception 'Rating aggregates are system-managed'
        using errcode = '42501';
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists local_profiles_enforce_protected on public.local_profiles;
create trigger local_profiles_enforce_protected
  before insert or update on public.local_profiles
  for each row execute function public.enforce_local_profile_protected_fields();

drop trigger if exists local_profiles_set_updated_at on public.local_profiles;
create trigger local_profiles_set_updated_at
  before update on public.local_profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. verification_requests (admin approval queue)
-- ---------------------------------------------------------------------------

create table if not exists public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  note text check (note is null or char_length(note) <= 1000),
  proof_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  review_note text check (review_note is null or char_length(review_note) <= 1000),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create unique index if not exists verification_requests_one_pending_per_user_idx
  on public.verification_requests (user_id)
  where status = 'pending';

alter table public.verification_requests enable row level security;

drop policy if exists "verification_requests_select" on public.verification_requests;
create policy "verification_requests_select"
  on public.verification_requests
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "verification_requests_insert_owner" on public.verification_requests;
create policy "verification_requests_insert_owner"
  on public.verification_requests
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
    and review_note is null
  );

drop policy if exists "verification_requests_delete_pending" on public.verification_requests;
create policy "verification_requests_delete_pending"
  on public.verification_requests
  for delete
  to authenticated
  using ((user_id = auth.uid() and status = 'pending') or public.is_admin());

-- All updates go exclusively through public.review_verification_request()
revoke update on public.verification_requests from anon, authenticated;

-- Admin-only RPC: approve or reject a verification request atomically
create or replace function public.review_verification_request(
  p_request_id uuid,
  p_decision text,
  p_review_note text default null
)
returns public.verification_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.verification_requests;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: admin access required'
      using errcode = '42501';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected'
      using errcode = '22023';
  end if;

  select * into v_req
  from public.verification_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Verification request not found'
      using errcode = 'P0002';
  end if;

  if v_req.status <> 'pending' then
    raise exception 'Verification request has already been reviewed'
      using errcode = '22023';
  end if;

  update public.verification_requests
  set
    status = p_decision,
    reviewed_by = auth.uid(),
    review_note = nullif(trim(coalesce(p_review_note, '')), ''),
    reviewed_at = now()
  where id = p_request_id
  returning * into v_req;

  if p_decision = 'approved' then
    update public.profiles
    set
      is_verified = true,
      verified_at = now()
    where id = v_req.user_id;
  end if;

  return v_req;
end;
$$;

grant execute on function public.review_verification_request(uuid, text, text) to authenticated;

-- Admin-only RPC: revoke or toggle a user's verification badge directly
create or replace function public.set_user_verification(
  p_user_id uuid,
  p_verified boolean
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: admin access required'
      using errcode = '42501';
  end if;

  update public.profiles
  set
    is_verified = p_verified,
    verified_at = case when p_verified then now() else null end
  where id = p_user_id
  returning * into v_profile;

  if not found then
    raise exception 'Profile not found'
      using errcode = 'P0002';
  end if;

  return v_profile;
end;
$$;

grant execute on function public.set_user_verification(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. bookings (strictly private to traveller_id and local_id)
-- ---------------------------------------------------------------------------

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  traveller_id uuid not null references public.profiles(id) on delete restrict,
  local_id uuid not null references public.profiles(id) on delete restrict,
  start_at timestamptz not null,
  end_at timestamptz not null,
  party_size integer not null default 1 check (party_size between 1 and 20),
  notes text check (notes is null or char_length(notes) <= 1000),
  total_price_cents integer not null default 0 check (total_price_cents >= 0),
  currency text not null default 'USD' check (char_length(currency) = 3),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'declined', 'cancelled', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (traveller_id <> local_id),
  check (end_at > start_at)
);

create index if not exists bookings_traveller_created_idx
  on public.bookings (traveller_id, created_at desc);

create index if not exists bookings_local_created_idx
  on public.bookings (local_id, created_at desc);

alter table public.bookings enable row level security;

drop policy if exists "bookings_select_participants" on public.bookings;
create policy "bookings_select_participants"
  on public.bookings
  for select
  to authenticated
  using (auth.uid() = traveller_id or auth.uid() = local_id);

drop policy if exists "bookings_insert_traveller" on public.bookings;
create policy "bookings_insert_traveller"
  on public.bookings
  for insert
  to authenticated
  with check (
    auth.uid() = traveller_id
    and traveller_id <> local_id
    and status = 'pending'
  );

drop policy if exists "bookings_update_participants" on public.bookings;
create policy "bookings_update_participants"
  on public.bookings
  for update
  to authenticated
  using (auth.uid() = traveller_id or auth.uid() = local_id)
  with check (auth.uid() = traveller_id or auth.uid() = local_id);

revoke delete on public.bookings from anon, authenticated;

create or replace function public.prepare_booking_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rate integer;
  v_currency text;
  v_hours numeric;
begin
  select hourly_rate_cents, currency
  into v_rate, v_currency
  from public.local_profiles
  where user_id = new.local_id
    and is_active = true;

  if not found then
    raise exception 'Selected local is not currently accepting bookings'
      using errcode = '22023';
  end if;

  v_hours := extract(epoch from (new.end_at - new.start_at)) / 3600.0;
  new.total_price_cents := greatest(0, round(v_hours * v_rate)::integer);
  new.currency := v_currency;
  new.status := 'pending';

  return new;
end;
$$;

drop trigger if exists bookings_prepare_insert on public.bookings;
create trigger bookings_prepare_insert
  before insert on public.bookings
  for each row execute function public.prepare_booking_insert();

create or replace function public.enforce_booking_transition()
returns trigger
language plpgsql
as $$
declare
  v_uid uuid := auth.uid();
  v_is_traveller boolean := (v_uid = old.traveller_id);
  v_is_local boolean := (v_uid = old.local_id);
begin
  if new.id is distinct from old.id
     or new.traveller_id is distinct from old.traveller_id
     or new.local_id is distinct from old.local_id
     or new.start_at is distinct from old.start_at
     or new.end_at is distinct from old.end_at
     or new.party_size is distinct from old.party_size
     or new.total_price_cents is distinct from old.total_price_cents
     or new.currency is distinct from old.currency
     or new.created_at is distinct from old.created_at then
    raise exception 'Booking details cannot be modified after creation'
      using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if coalesce(auth.role(), '') = 'service_role' then
      return new;
    end if;

    if v_is_traveller then
      if not (
        (old.status = 'pending' and new.status = 'cancelled') or
        (old.status = 'confirmed' and new.status = 'cancelled')
      ) then
        raise exception 'Travellers can only cancel pending or confirmed bookings'
          using errcode = '42501';
      end if;
    elsif v_is_local then
      if not (
        (old.status = 'pending' and new.status in ('confirmed', 'declined')) or
        (old.status = 'confirmed' and new.status in ('completed', 'cancelled'))
      ) then
        raise exception 'Invalid booking status transition for local'
          using errcode = '42501';
      end if;
    else
      raise exception 'Not authorized to update this booking'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists bookings_enforce_transition on public.bookings;
create trigger bookings_enforce_transition
  before update on public.bookings
  for each row execute function public.enforce_booking_transition();

drop trigger if exists bookings_set_updated_at on public.bookings;
create trigger bookings_set_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. conversations & messages (strictly private to participants)
-- ---------------------------------------------------------------------------

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  traveller_id uuid not null references public.profiles(id) on delete cascade,
  local_id uuid not null references public.profiles(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete set null,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (traveller_id, local_id),
  check (traveller_id <> local_id)
);

create index if not exists conversations_traveller_idx
  on public.conversations (traveller_id, last_message_at desc);

create index if not exists conversations_local_idx
  on public.conversations (local_id, last_message_at desc);

alter table public.conversations enable row level security;

drop policy if exists "conversations_select_participants" on public.conversations;
create policy "conversations_select_participants"
  on public.conversations
  for select
  to authenticated
  using (auth.uid() = traveller_id or auth.uid() = local_id);

drop policy if exists "conversations_insert_participants" on public.conversations;
create policy "conversations_insert_participants"
  on public.conversations
  for insert
  to authenticated
  with check (
    (auth.uid() = traveller_id or auth.uid() = local_id)
    and traveller_id <> local_id
  );

revoke update, delete on public.conversations from anon, authenticated;

create or replace function public.validate_conversation_booking_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.booking_id is not null then
    if not exists (
      select 1
      from public.bookings b
      where b.id = new.booking_id
        and (
          (b.traveller_id = new.traveller_id and b.local_id = new.local_id)
          or (b.traveller_id = new.local_id and b.local_id = new.traveller_id)
        )
    ) then
      raise exception 'Booking does not match conversation participants'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists conversations_validate_booking on public.conversations;
create trigger conversations_validate_booking
  before insert on public.conversations
  for each row execute function public.validate_conversation_booking_link();

-- Race-safe helper to fetch or create a 1:1 thread between the current user and another profile
create or replace function public.get_or_create_conversation(
  p_other_user_id uuid,
  p_booking_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_conv_id uuid;
  v_traveller uuid := v_me;
  v_local uuid := p_other_user_id;
begin
  if v_me is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if p_other_user_id is null or p_other_user_id = v_me then
    raise exception 'Cannot start a conversation with yourself'
      using errcode = '22023';
  end if;

  if not exists (select 1 from public.profiles where id = p_other_user_id) then
    raise exception 'Target user not found'
      using errcode = 'P0002';
  end if;

  if p_booking_id is not null then
    select b.traveller_id, b.local_id
    into v_traveller, v_local
    from public.bookings b
    where b.id = p_booking_id
      and (
        (b.traveller_id = v_me and b.local_id = p_other_user_id)
        or (b.traveller_id = p_other_user_id and b.local_id = v_me)
      );

    if not found then
      raise exception 'Booking not found for these participants'
        using errcode = '42501';
    end if;
  end if;

  select c.id into v_conv_id
  from public.conversations c
  where (c.traveller_id = v_traveller and c.local_id = v_local)
     or (c.traveller_id = v_local and c.local_id = v_traveller)
  limit 1;

  if v_conv_id is not null then
    return v_conv_id;
  end if;

  insert into public.conversations (traveller_id, local_id, booking_id)
  values (v_traveller, v_local, p_booking_id)
  returning id into v_conv_id;

  return v_conv_id;
end;
$$;

grant execute on function public.get_or_create_conversation(uuid, uuid) to authenticated;

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at asc);

alter table public.messages enable row level security;

drop policy if exists "messages_select_participants" on public.messages;
create policy "messages_select_participants"
  on public.messages
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and (c.traveller_id = auth.uid() or c.local_id = auth.uid())
    )
  );

drop policy if exists "messages_insert_participants" on public.messages;
create policy "messages_insert_participants"
  on public.messages
  for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and (c.traveller_id = auth.uid() or c.local_id = auth.uid())
    )
  );

drop policy if exists "messages_update_read_receipt" on public.messages;
create policy "messages_update_read_receipt"
  on public.messages
  for update
  to authenticated
  using (
    sender_id <> auth.uid()
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and (c.traveller_id = auth.uid() or c.local_id = auth.uid())
    )
  )
  with check (
    sender_id <> auth.uid()
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and (c.traveller_id = auth.uid() or c.local_id = auth.uid())
    )
  );

revoke update, delete on public.messages from anon, authenticated;
grant update (read_at) on public.messages to authenticated;

create or replace function public.enforce_message_update()
returns trigger
language plpgsql
as $$
begin
  if new.id is distinct from old.id
     or new.conversation_id is distinct from old.conversation_id
     or new.sender_id is distinct from old.sender_id
     or new.body is distinct from old.body
     or new.created_at is distinct from old.created_at then
    raise exception 'Messages are immutable except for read receipts'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists messages_enforce_update on public.messages;
create trigger messages_enforce_update
  before update on public.messages
  for each row execute function public.enforce_message_update();

create or replace function public.touch_conversation_last_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set last_message_at = new.created_at
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation
  after insert on public.messages
  for each row execute function public.touch_conversation_last_message();

-- Enable Supabase Realtime for live chat (respects RLS)
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. reviews (1 review per completed booking; updates local rating aggregates)
-- ---------------------------------------------------------------------------

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewee_id uuid not null references public.profiles(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 1500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reviews_reviewee_created_idx
  on public.reviews (reviewee_id, created_at desc);

alter table public.reviews enable row level security;

drop policy if exists "reviews_select_public" on public.reviews;
create policy "reviews_select_public"
  on public.reviews
  for select
  to anon, authenticated
  using (true);

drop policy if exists "reviews_insert_completed_traveller" on public.reviews;
create policy "reviews_insert_completed_traveller"
  on public.reviews
  for insert
  to authenticated
  with check (
    reviewer_id = auth.uid()
    and exists (
      select 1
      from public.bookings b
      where b.id = booking_id
        and b.status = 'completed'
        and b.traveller_id = auth.uid()
        and b.local_id = reviewee_id
    )
  );

drop policy if exists "reviews_update_owner" on public.reviews;
create policy "reviews_update_owner"
  on public.reviews
  for update
  to authenticated
  using (reviewer_id = auth.uid())
  with check (reviewer_id = auth.uid());

drop policy if exists "reviews_delete_owner" on public.reviews;
create policy "reviews_delete_owner"
  on public.reviews
  for delete
  to authenticated
  using (reviewer_id = auth.uid());

create or replace function public.enforce_review_immutable_fields()
returns trigger
language plpgsql
as $$
begin
  if new.id is distinct from old.id
     or new.booking_id is distinct from old.booking_id
     or new.reviewer_id is distinct from old.reviewer_id
     or new.reviewee_id is distinct from old.reviewee_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Review target fields cannot be changed'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists reviews_enforce_immutable on public.reviews;
create trigger reviews_enforce_immutable
  before update on public.reviews
  for each row execute function public.enforce_review_immutable_fields();

drop trigger if exists reviews_set_updated_at on public.reviews;
create trigger reviews_set_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

create or replace function public.recalculate_local_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_local_id uuid := coalesce(new.reviewee_id, old.reviewee_id);
  v_avg numeric(3,2);
  v_count integer;
begin
  select
    coalesce(round(avg(rating)::numeric, 2), 0),
    count(*)::integer
  into v_avg, v_count
  from public.reviews
  where reviewee_id = v_local_id;

  update public.local_profiles
  set
    rating_avg = v_avg,
    review_count = v_count
  where user_id = v_local_id;

  return coalesce(new, old);
end;
$$;

drop trigger if exists reviews_recalculate_rating on public.reviews;
create trigger reviews_recalculate_rating
  after insert or update or delete on public.reviews
  for each row execute function public.recalculate_local_rating();

-- ---------------------------------------------------------------------------
-- 8. Storage buckets & RLS policies
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('verification-docs', 'verification-docs', false)
on conflict (id) do nothing;

-- avatars: public read, user writes only inside <auth.uid()>/*
drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'avatars');

drop policy if exists "avatars_owner_insert" on storage.objects;
create policy "avatars_owner_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_owner_update" on storage.objects;
create policy "avatars_owner_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_owner_delete" on storage.objects;
create policy "avatars_owner_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- verification-docs: private; only owner or admin can read, owner uploads under <auth.uid()>/*
drop policy if exists "verification_docs_select_owner_or_admin" on storage.objects;
create policy "verification_docs_select_owner_or_admin"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'verification-docs'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

drop policy if exists "verification_docs_owner_insert" on storage.objects;
create policy "verification_docs_owner_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'verification-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "verification_docs_owner_delete" on storage.objects;
create policy "verification_docs_owner_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'verification-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
