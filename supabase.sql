-- Jalankan di Supabase > SQL Editor. Dapat dijalankan ulang tanpa menghapus data.
begin;

create table if not exists public.users (
  id text primary key,
  role text not null check (role in ('siswa','guru')),
  username text not null unique,
  password text not null,
  nama text not null,
  kelas text default '',
  hobi text default '',
  cita text default '',
  pelajaran text default '',
  karakter int default 1
);
create table if not exists public.questions (
  id text primary key,
  level int not null,
  nomor int not null,
  topik text default '',
  model text not null,
  jawaban text not null,
  terima jsonb not null,
  cards jsonb not null,
  solutions jsonb not null
);
create table if not exists public.progress (
  id text primary key,
  student_id text not null references public.users(id) on delete cascade,
  question_id text not null references public.questions(id) on delete cascade,
  wrong int not null default 0,
  score int not null default 0,
  base int not null default 0,
  arranged boolean not null default false,
  susunan jsonb not null default '[]',
  started_at bigint,
  solved_at bigint
);
create table if not exists public.sessions (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  credential text not null,
  expires_at bigint not null check (expires_at > 0)
);

create unique index if not exists questions_level_nomor_idx on public.questions (level, nomor);
create unique index if not exists progress_student_question_idx on public.progress (student_id, question_id);
create index if not exists progress_question_idx on public.progress (question_id);
create index if not exists sessions_user_idx on public.sessions (user_id);
create index if not exists sessions_expires_idx on public.sessions (expires_at);

-- Periksa penulisan baru tanpa menolak baris lama yang dibuat oleh validasi versi sebelumnya.
do $$
begin
  if not exists (select from pg_constraint where conname = 'users_karakter_check' and conrelid = 'public.users'::regclass) then
    alter table public.users add constraint users_karakter_check check (karakter between 0 and 7) not valid;
  end if;
  if not exists (select from pg_constraint where conname = 'questions_format_check' and conrelid = 'public.questions'::regclass) then
    alter table public.questions add constraint questions_format_check check (
      level between 1 and 5 and nomor > 0 and
      jsonb_typeof(terima) = 'array' and jsonb_typeof(cards) = 'array' and jsonb_typeof(solutions) = 'array'
    ) not valid;
  end if;
  if not exists (select from pg_constraint where conname = 'progress_format_check' and conrelid = 'public.progress'::regclass) then
    alter table public.progress add constraint progress_format_check check (
      wrong >= 0 and score >= 0 and base between 0 and 100 and jsonb_typeof(susunan) = 'array'
    ) not valid;
  end if;
end
$$;

alter table public.users enable row level security;
alter table public.questions enable row level security;
alter table public.progress enable row level security;
alter table public.sessions enable row level security;
revoke all on public.users, public.questions, public.progress, public.sessions from public, anon, authenticated;
grant select, insert, update, delete on public.users, public.questions, public.progress, public.sessions to service_role;

commit;
