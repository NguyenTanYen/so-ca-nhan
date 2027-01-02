-- Chạy toàn bộ file này trong Neon Console > SQL Editor,
-- SAU KHI đã bật Auth và Data API cho project.
-- Chỉ tài khoản GitHub có ID bên dưới mới đọc, ghi được dữ liệu.

create or replace function public.is_owner()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from neon_auth.account
    where "userId"::text = auth.user_id()
      and "providerId" = 'github'
      and "accountId" = '171500278'  -- GitHub ID của NguyenTanYen
  );
$$;
revoke all on function public.is_owner() from public;
grant usage on schema public to authenticated;
grant execute on function public.is_owner() to authenticated;

-- Bảng "students" lưu các LỚP (mỗi dòng là một lớp).
create table public.students (
  id      uuid primary key default gen_random_uuid(),
  name    text   not null check (char_length(btrim(name)) between 1 and 80),
  subject text   not null default '' check (char_length(subject) <= 80),
  mode    text   not null check (mode in ('session','hour')),
  rate    bigint not null check (rate between 0 and 100000000),
  minutes int    not null default 90 check (minutes between 15 and 600),
  active  boolean not null default true
);

create table public.sessions (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid   not null references public.students(id) on delete restrict,
  date       date   not null,
  minutes    int    not null check (minutes between 15 and 600),
  -- lưu lại đơn giá tại thời điểm dạy: tăng giá sau này không làm đổi lương cũ
  mode       text   not null check (mode in ('session','hour')),
  rate       bigint not null check (rate between 0 and 100000000),
  extra      bigint not null default 0 check (extra between -100000000 and 100000000),
  note       text   not null default '' check (char_length(note) <= 200),
  paid       boolean not null default false,
  paid_at    timestamptz, -- lúc bấm nhận lương; các buổi cùng giá trị là một đợt
  amount     bigint generated always as (
    (case when mode = 'hour' then round(rate::numeric * minutes / 60)::bigint else rate end) + extra
  ) stored check (amount >= 0)
);
create index sessions_date_idx on public.sessions (date);
create index sessions_student_idx on public.sessions (student_id);

-- Chi tiêu cá nhân
create table public.expenses (
  id     uuid primary key default gen_random_uuid(),
  date   date   not null,
  time   time   not null,
  amount bigint not null check (amount between 1 and 10000000000),
  note   text   not null check (char_length(btrim(note)) between 1 and 200),
  method text   not null check (char_length(btrim(method)) between 1 and 40)
);
create index expenses_date_idx on public.expenses (date);
alter table public.expenses enable row level security;
revoke all on public.expenses from anonymous;
grant select, insert, update, delete on public.expenses to authenticated;
create policy owner_only on public.expenses for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

alter table public.students enable row level security;
alter table public.sessions enable row level security;

revoke all on public.students, public.sessions from anonymous;
grant select, insert, update, delete on public.students, public.sessions to authenticated;

create policy owner_only on public.students for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy owner_only on public.sessions for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- Ảnh minh chứng của buổi dạy (ảnh đã nén, lưu dạng data URL). Xóa buổi thì ảnh bị xóa theo.
create table public.session_photos (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  data       text not null check (data like 'data:image/jpeg;base64,%' and length(data) <= 400000),
  created_at timestamptz not null default now()
);
create index session_photos_session_idx on public.session_photos (session_id);
alter table public.session_photos enable row level security;
revoke all on public.session_photos from anonymous;
grant select, insert, update, delete on public.session_photos to authenticated;
create policy owner_only on public.session_photos for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- Ảnh minh chứng của khoản chi.
create table public.expense_photos (
  id         uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  data       text not null check (data like 'data:image/jpeg;base64,%' and length(data) <= 400000),
  created_at timestamptz not null default now()
);
create index expense_photos_expense_idx on public.expense_photos (expense_id);
alter table public.expense_photos enable row level security;
revoke all on public.expense_photos from anonymous;
grant select, insert, update, delete on public.expense_photos to authenticated;
create policy owner_only on public.expense_photos for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- Sức khỏe: hồ sơ, cân nặng, món ăn, buổi tập (phân biệt bằng "kind", chi tiết trong "data").
create table public.health_logs (
  id         uuid primary key default gen_random_uuid(),
  date       date not null,
  kind       text not null check (kind in ('profile','weight','food','workout')),
  data       jsonb not null default '{}' check (length(data::text) <= 2000),
  created_at timestamptz not null default now()
);
create index health_logs_date_idx on public.health_logs (date);
alter table public.health_logs enable row level security;
revoke all on public.health_logs from anonymous;
grant select, insert, update, delete on public.health_logs to authenticated;
create policy owner_only on public.health_logs for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
