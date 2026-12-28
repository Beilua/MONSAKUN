-- jalankan di penyunting sql supabase dan ulangi bila perlu untuk menerapkan migrasi
begin;

-- menyimpan akun dan identitas pemain atau guru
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
create unique index if not exists users_student_name_key on public.users (nama) where role = 'siswa';

-- menyimpan isi soal kartu dan susunan yang diterima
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
-- menyimpan satu catatan percobaan untuk setiap pasangan siswa dan soal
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
-- menyimpan hubungan sesi dengan akun serta masa berlakunya
create table if not exists public.sessions (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  credential text not null,
  expires_at bigint not null check (expires_at > 0)
);

create unique index if not exists progress_student_question_idx on public.progress (student_id, question_id);
create index if not exists progress_question_idx on public.progress (question_id);
create index if not exists sessions_user_idx on public.sessions (user_id);
create index if not exists sessions_expires_idx on public.sessions (expires_at);

-- menambahkan kolom untuk revisi progres dan pembaruan format soal
alter table public.users add column if not exists progress_version uuid;

alter table public.questions add column if not exists pilihan jsonb;
alter table public.questions add column if not exists umpan_balik text;
alter table public.questions add column if not exists archived boolean not null default false;
alter table public.progress add column if not exists snapshot jsonb;

update public.users set kelas = coalesce(nullif(btrim(kelas), ''), '4A')
  where kelas is distinct from coalesce(nullif(btrim(kelas), ''), '4A');
update public.users set karakter = 1 where karakter is null;
alter table public.users alter column kelas set default '4A';
alter table public.users alter column kelas set not null;
alter table public.users alter column karakter set not null;

drop index if exists public.questions_level_nomor_idx;
do $$
begin
  if not exists (select 1 from pg_attribute where attrelid = 'public.questions'::regclass
      and attname = 'kelas' and not attisdropped) then
    alter table public.questions add column kelas text not null default '4A';

    -- sebelum migrasi semua kelas menggunakan bank soal yang sama
    with mapping as materialized (
      select q.id, classes.kelas,
        'legacy-' || encode(sha256(convert_to(char_length(classes.kelas) || ':' || classes.kelas || q.id, 'UTF8')), 'hex') as copy_id
      from public.questions q cross join (select distinct kelas from public.users where kelas <> '4A') classes
    ), copied as (
      insert into public.questions (id, level, nomor, topik, model, jawaban, terima, cards, solutions, kelas, archived)
        select m.copy_id, q.level, q.nomor, q.topik, q.model, q.jawaban, q.terima, q.cards, q.solutions, m.kelas, q.archived
        from mapping m join public.questions q on q.id = m.id
      returning id
    )
    update public.progress p set question_id = m.copy_id
      from mapping m join copied c on c.id = m.copy_id, public.users u
      where p.question_id = m.id and p.student_id = u.id and u.kelas = m.kelas;
  end if;
end
$$;
create unique index if not exists questions_kelas_level_nomor_idx
  on public.questions (kelas, level, nomor) where not archived;
create index if not exists users_kelas_role_id_idx on public.users (kelas, role, id);
create index if not exists progress_solved_idx on public.progress (student_id, solved_at desc, question_id desc)
  where solved_at is not null;
create index if not exists progress_last_wrong_idx on public.progress (student_id, solved_at desc, question_id desc)
  where solved_at is not null and wrong > 0;

-- mengisi salinan percobaan lama dengan isi soal terakhir yang masih tersedia
update public.progress p set snapshot = to_jsonb(q)
  from public.questions q where p.question_id = q.id and p.snapshot is null;
alter table public.progress alter column snapshot set not null;

do $$
begin
  if exists (select 1 from pg_constraint where conrelid = 'public.progress'::regclass
      and conname = 'progress_question_id_fkey' and confdeltype = 'c') then
    alter table public.progress drop constraint progress_question_id_fkey;
    alter table public.progress add constraint progress_question_id_fkey
      foreign key (question_id) references public.questions(id) on delete restrict;
  end if;
end
$$;

-- menyeragamkan masukan jawaban sebelum aturan isian diperiksa
create or replace function public.normalize_answer(value text)
returns text language sql immutable set search_path = ''
as $$
  select regexp_replace(
    regexp_replace(
      regexp_replace(lower(value), '^[[:space:]]+|[[:space:]]+$', '', 'g'),
      '\.[[:space:]]*$', ''),
    '[[:space:]]*\m(kg|km|bagian|buah|liter|meter)[[:space:]]*$|[[:space:]]+$', '', 'g');
$$;

-- memastikan aturan jawaban tetap atau rentang memenuhi format
create or replace function public.answer_rule_valid(value text)
returns boolean language plpgsql immutable set search_path = ''
as $$
declare
  normalized text := public.normalize_answer(value);
  parts text[];
  lower_bound text[];
  upper_bound text[];
  fraction text := '([0-9]+)[[:space:]]*/[[:space:]]*([0-9]+)';
begin
  if starts_with(value, 'antara:') then
    parts := string_to_array(value, ':');
    if array_length(parts, 1) <> 3 then return false; end if;
    lower_bound := regexp_match(public.normalize_answer(parts[2]), '^' || fraction || '$');
    upper_bound := regexp_match(public.normalize_answer(parts[3]), '^' || fraction || '$');
    return coalesce(lower_bound[2]::numeric > 0 and upper_bound[2]::numeric > 0
      and lower_bound[1]::numeric * upper_bound[2]::numeric < upper_bound[1]::numeric * lower_bound[2]::numeric, false);
  end if;
  if coalesce(normalized, '') = '' then return false; end if;
  if normalized ~ ('^' || fraction || '(([[:space:]]*[,;][[:space:]]*|[[:space:]]+)' || fraction || ')*$') then
    return not exists (select 1 from regexp_matches(normalized, fraction, 'g') as matches(pair)
      where matches.pair[2]::numeric = 0);
  end if;
  return true;
end;
$$;

-- memeriksa struktur soal yang tersimpan termasuk solusi dan pilihan jawaban
create or replace function public.question_format_valid(q jsonb)
returns boolean
language plpgsql immutable
set search_path = ''
as $$
declare
  cards jsonb := q->'cards';
  allowed jsonb := q->'terima';
  solutions jsonb := q->'solutions';
  solution jsonb;
  expected_slots int;
begin
  if q is null or q->>'id' is null or q->>'kelas' is null
      or char_length(q->>'kelas') not between 1 and 10 or q->>'kelas' <> btrim(q->>'kelas')
      or coalesce(q->>'model', '') !~ '[^[:space:]]'
      or coalesce(q->>'jawaban', '') !~ '[^[:space:]]'
      or jsonb_typeof(q->'level') is distinct from 'number'
      or q->>'level' !~ '^[1-5]$'
      or jsonb_typeof(q->'nomor') is distinct from 'number'
      or q->>'nomor' !~ '^[1-9][0-9]*$'
      or jsonb_typeof(cards) is distinct from 'array'
      or jsonb_typeof(allowed) is distinct from 'array'
      or jsonb_typeof(solutions) is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(cards) < 3 or jsonb_array_length(allowed) = 0 or jsonb_array_length(solutions) = 0 then
    return false;
  end if;
  if exists (select 1 from jsonb_array_elements(cards || allowed) value
      where jsonb_typeof(value) <> 'string' or value #>> '{}' !~ '[^[:space:]]')
      or (select count(distinct value) from jsonb_array_elements(cards) value) <> jsonb_array_length(cards) then
    return false;
  end if;
  if exists (select 1 from jsonb_array_elements_text(allowed) value where not public.answer_rule_valid(value)) then
    return false;
  end if;
  for solution in select jsonb_array_elements(solutions)
  loop
    if jsonb_typeof(solution) <> 'array' then return false; end if;
    expected_slots := coalesce(expected_slots, jsonb_array_length(solution));
    if expected_slots < 2 or jsonb_array_length(solution) <> expected_slots
        or (select count(distinct value) from jsonb_array_elements(solution) value) <> expected_slots then
      return false;
    end if;
    if exists (select 1 from jsonb_array_elements(solution) value where
        case when jsonb_typeof(value) = 'number' and value::text ~ '^[0-9]+$'
             then value::text::numeric >= jsonb_array_length(cards) else true end) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- menyimpan revisi progres per siswa karena penilaian memakai riwayat masing masing
create or replace function public.save_progress(
  expected_password text, expected_version uuid, next_version uuid, progress_row jsonb
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  item public.progress;
  question public.questions;
  prior_snapshot jsonb;
begin
  -- ubah data json kiriman server menjadi bentuk baris progres
  select * into item from pg_catalog.jsonb_populate_record(null::public.progress, progress_row);

  -- mengizinkan beberapa siswa menjawab secara bersamaan sambil menahan penulisan bank soal
  if item.solved_at is not null then
    perform pg_catalog.pg_advisory_xact_lock_shared(76032, 1);
  end if;

  -- tahan perubahan pada baris soal selama data percobaan dicocokkan
  select * into question from public.questions where id = item.question_id for share;
  if not found then
    return false;
  end if;

  -- pastikan akun siswa masih berasal dari kelas yang benar dan revisi progres masih sesuai
  perform 1 from public.users
    where id = item.student_id and role = 'siswa' and kelas = question.kelas and password = expected_password
      and progress_version is not distinct from expected_version
    for update;
  if not found then
    return false;
  end if;

  -- ambil salinan sebelumnya untuk membedakan percobaan baru dan lanjutan
  select snapshot into prior_snapshot from public.progress
    where student_id = item.student_id and question_id = item.question_id;
  if (prior_snapshot is null and (question.archived or item.snapshot is distinct from to_jsonb(question)))
      or (prior_snapshot is not null and item.snapshot is distinct from prior_snapshot) then
    return false;
  end if;

  -- tambahkan progres baru atau perbarui hasil pada pasangan siswa dan soal yang sama
  insert into public.progress (id, student_id, question_id, wrong, score, base, arranged, susunan, started_at, solved_at, snapshot)
    values (item.id, item.student_id, item.question_id, item.wrong, item.score, item.base,
      item.arranged, item.susunan, item.started_at, item.solved_at, item.snapshot)
    on conflict (student_id, question_id) do update set
      wrong = excluded.wrong, score = excluded.score, base = excluded.base, arranged = excluded.arranged,
      susunan = excluded.susunan, started_at = excluded.started_at, solved_at = excluded.solved_at;
  -- ganti revisi akun setelah penulisan agar permintaan lama dapat dikenali
  update public.users set progress_version = next_version where id = item.student_id;
  return true;
end;
$$;
revoke all on function public.save_progress(text, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_progress(text, uuid, uuid, jsonb) to service_role;

-- membuat akun siswa beserta sesi awal dalam satu transaksi
create or replace function public.register_student(student_row jsonb, session_row jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  student public.users;
  session_data public.sessions;
begin
  select * into student from pg_catalog.jsonb_populate_record(null::public.users, student_row);
  select * into session_data from pg_catalog.jsonb_populate_record(null::public.sessions, session_row);
  insert into public.users (id, role, username, password, nama, kelas, hobi, cita, pelajaran, karakter)
    values (student.id, 'siswa', student.username, student.password, student.nama,
      student.kelas, student.hobi, student.cita, student.pelajaran, student.karakter);
  insert into public.sessions (id, user_id, credential, expires_at)
    values (session_data.id, student.id, session_data.credential, session_data.expires_at);
end;
$$;
revoke all on function public.register_student(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.register_student(jsonb, jsonb) to service_role;

-- menyimpan hitungan percobaan autentikasi lintas proses server
create table if not exists public.auth_rate_limits (
  key text primary key,
  count int not null,
  expires_at timestamptz not null
);
create index if not exists auth_rate_limits_expires_idx on public.auth_rate_limits (expires_at);
alter table public.auth_rate_limits enable row level security;
revoke all on public.auth_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.auth_rate_limits to service_role;

-- mencatat percobaan dan menentukan waktu tunggu berdasarkan aturan yang diberikan server
create or replace function public.take_rate_limits(rules jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  rule record;
  bucket public.auth_rate_limits;
  attempt_time timestamptz;
begin
  -- memproses aturan batas dalam urutan alamat ip lalu pasangan ip dan akun lalu akun
  for rule in select * from pg_catalog.jsonb_to_recordset(rules) as r(key text, "limit" int, seconds int)
  loop
    attempt_time := pg_catalog.clock_timestamp();
    insert into public.auth_rate_limits as current (key, count, expires_at)
      values (rule.key, 1, attempt_time + pg_catalog.make_interval(secs => rule.seconds))
      on conflict (key) do update set
        count = case when current.expires_at <= attempt_time then 1 else least(current.count + 1, 1000) end,
        expires_at = case when current.expires_at <= attempt_time then excluded.expires_at else current.expires_at end
      where current.expires_at <= attempt_time or rule."limit" = 0 or current.count < rule."limit"
    returning * into bucket;

    if not found then
      select * into bucket from public.auth_rate_limits where key = rule.key;
      return pg_catalog.jsonb_build_object('retry_after',
        greatest(1, ceil(extract(epoch from (bucket.expires_at - attempt_time)))::int), 'count', bucket.count);
    end if;
  end loop;
  return pg_catalog.jsonb_build_object('retry_after', 0, 'count', coalesce(bucket.count, 0));
end;
$$;
revoke all on function public.take_rate_limits(jsonb) from public, anon, authenticated;
grant execute on function public.take_rate_limits(jsonb) to service_role;

-- menghapus catatan pembatasan setelah masa hitungnya habis
create or replace function public.prune_rate_limits()
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.auth_rate_limits where key in (
    select key from public.auth_rate_limits where expires_at <= pg_catalog.now()
    order by expires_at limit 5000 for update skip locked
  );
$$;
revoke all on function public.prune_rate_limits() from public, anon, authenticated;
grant execute on function public.prune_rate_limits() to service_role;

-- menambahkan titik awal hitungan soal dan penyimpanan jawaban survei
alter table public.users add column if not exists survey_base int;
alter table public.users add column if not exists survey_answers jsonb not null default '{}';
update public.users u set survey_base = (
  select count(*) from public.progress p where p.student_id = u.id and p.solved_at is not null
) where u.survey_base is null;
alter table public.users alter column survey_base set default 0;
alter table public.users alter column survey_base set not null;

-- menyimpan respons survei dengan pemeriksaan keadaan akun dan progres
create or replace function public.save_survey(
  student text, expected_class text, expected_password text, expected_version uuid,
  checkpoint text, response jsonb
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.users
    set survey_answers = survey_answers || jsonb_build_object(checkpoint, response)
    where id = student and role = 'siswa' and kelas = expected_class and password = expected_password
      and progress_version is not distinct from expected_version and not (survey_answers ? checkpoint);
  return found;
end;
$$;
revoke all on function public.save_survey(text,text,text,uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.save_survey(text,text,text,uuid,text,jsonb) to service_role;

alter table public.users add column if not exists unlocked_level int not null default 0
  check (unlocked_level between 0 and 5);

-- mengambil soal dan progres yang dibutuhkan permainan termasuk ringkasan serta rentetan benar
create or replace function public.game_state(class_name text, student text, target_level int, target_question text)
returns jsonb
language sql stable
set search_path = ''
as $$
  -- mulai dari bank soal aktif kelas untuk memilih soal dan menghitung ringkasan level
  with active as materialized (
    select id, level from public.questions where kelas = class_name and not archived
  ), selected as materialized (
    select q.* from public.questions q join active a on a.id = q.id
      where a.id = target_question or a.level = target_level
  ), levels as (
    select a.level, count(*) as total, count(p.solved_at) as done,
      coalesce(sum(p.score), 0) as skor, coalesce(sum(p.base), 0) as base
    from active a left join public.progress p
      on p.student_id = student and p.question_id = a.id and p.solved_at is not null
    group by a.level
  -- cari kesalahan terakhir untuk menentukan awal rentetan jawaban benar
  ), last_wrong as (
    select solved_at, question_id from public.progress
      where student_id = student and solved_at is not null and wrong > 0
      order by solved_at desc, question_id desc limit 1
  )
  -- kemas ringkasan dan riwayat siswa menjadi satu respons permainan
  select jsonb_build_object(
    'levels', coalesce((select jsonb_agg(l order by level) from levels l), '[]'),
    'questions', coalesce((select jsonb_agg(q) from selected q), '[]'),
    'solved', (select count(*) from public.progress p where p.student_id = student and p.solved_at is not null),
    'unlockedLevel', (select unlocked_level from public.users where id = student),
    'surveyBase', (select survey_base from public.users where id = student),
    'surveyAnswers', (select survey_answers from public.users where id = student),
    'streak', (select count(*) from public.progress p
      where p.student_id = student and p.solved_at is not null and
        (not exists (select 1 from last_wrong) or
          (p.solved_at, p.question_id) > (select solved_at, question_id from last_wrong))),
    'progress', coalesce((select jsonb_agg(p) from public.progress p
      where p.student_id = student and (p.question_id = target_question or p.question_id in (select id from selected))), '[]')
  );
$$;

-- menghasilkan statistik siswa dan peringkat kelas untuk tampilan berpaginasi
create or replace function public.student_stats(class_name text, query_text text, page_offset int,
  page_size int, self_id text, public_board boolean, minimum_solved int)
returns jsonb
language sql stable
set search_path = ''
as $$
  with totals as (
    select u.id, u.nama, u.kelas, u.karakter, count(p.solved_at) as selesai,
      coalesce(sum(p.score), 0) as skor, coalesce(sum(p.wrong), 0) as salah
    from public.users u left join public.progress p on p.student_id = u.id
    where u.role = 'siswa' and (public_board or u.kelas = class_name) group by u.id
  ), eligible as (
    select *, coalesce(round(skor::numeric / nullif(selesai, 0), 1), 0) as rata, (public_board or selesai >= minimum_solved) as layak
    from totals
  ), ranked as materialized (
    select *, row_number() over (order by layak desc, case when layak then rata else 0 end desc,
      selesai desc, rata desc, salah, nama, id) as position
    from eligible
  ), page as materialized (
    select *, case when layak then position end as peringkat from ranked
      where public_board or strpos(lower(nama), query_text) > 0
      order by position offset page_offset limit page_size + 1
  )
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(
      case when public_board then jsonb_build_object('id', id, 'nama', nama, 'karakter', karakter,
        'peringkat', peringkat, 'rata', rata, 'layak', layak)
      else to_jsonb(entries) - 'position' end order by position)
      from (select * from page order by position limit page_size) entries), '[]'),
    'more', (select count(*) > page_size from page),
    'me', (select jsonb_build_object('peringkat', case when layak then position end,
      'selesai', selesai, 'skor', skor, 'rata', rata) from ranked where id = self_id)
  );
$$;

-- menghasilkan statistik percobaan per soal untuk daftar guru
create or replace function public.question_stats(class_name text, level_filter int, page_offset int, page_size int)
returns jsonb
language sql stable
set search_path = ''
as $$
  with page as materialized (
    select * from public.questions where kelas = class_name and not archived
      and (level_filter is null or level = level_filter)
      order by level, nomor, id offset page_offset limit page_size + 1
  ), entries as materialized (
    select * from page order by level, nomor, id limit page_size
  ), wrong_counts as (
    select p.question_id, sum(p.wrong) as salah from entries q
    join public.progress p on p.question_id = q.id
    join public.users u on u.id = p.student_id and u.kelas = class_name and u.role = 'siswa'
    group by p.question_id
  ), results as (
    select q.*, coalesce(w.salah, 0) as salah
    from entries q left join wrong_counts w on w.question_id = q.id
  )
  select jsonb_build_object('rows', coalesce((select jsonb_agg(r order by level, nomor, id) from results r), '[]'),
    'more', (select count(*) > page_size from page),
    'nextNumber', (select case when coalesce(max(nomor), 0) < 2147483647 then coalesce(max(nomor), 0)::bigint + 1 end
      from public.questions where kelas = class_name and level = level_filter and not archived));
$$;

-- menambahkan pilihan teman nomor revisi dan riwayat bintang
alter table public.users add column if not exists mascot text check (mascot in ('cat','chicken','hamster'));
alter table public.users add column if not exists mascot_revision integer not null default 0 check (mascot_revision >= 0);
alter table public.users add column if not exists mascot_stars integer[] not null default array[0,0,0,0,0];

-- menyimpan bintang terbaik tiap level saat bank soal kelas berubah
create or replace function public.credit_mascot_stars(student text, class_name text)
returns void language sql set search_path = '' as $$
  with levels as (
    select q.level, case when count(p.solved_at) <> count(*) then 0
      when sum(p.base) >= 90 * count(*) then 3 when sum(p.base) >= 70 * count(*) then 2 else 1 end as stars
    from public.questions q left join public.progress p on p.student_id = student
      and p.question_id = q.id and p.solved_at is not null
    where q.kelas = class_name and not q.archived group by q.level
  )
  update public.users u set mascot_stars = array(
    select greatest(u.mascot_stars[n], coalesce(l.stars,0)) from generate_series(1,5) n
      left join levels l on l.level = n order by n)
    where u.id = student and exists (select 1 from levels l where l.stars > u.mascot_stars[l.level]);
$$;
-- menjaga level tertinggi yang pernah terbuka dan memakai riwayat lama hanya saat pemulihan awal
create or replace function public.remember_level_access(student text, class_name text, recover boolean)
returns void language sql set search_path = '' as $$
  with levels as (
    select q.level, count(*) = count(p.solved_at) as complete
    from public.questions q left join public.progress p on p.student_id = student
      and p.question_id = q.id and p.solved_at is not null
    where q.kelas = class_name and not q.archived group by q.level
  ), reached as (
    select min(l.level) filter (where not l.complete and not (recover and u.mascot_stars[l.level] > 0)) as first_incomplete,
      max(l.level) as last_level
    from levels l cross join public.users u where u.id = student
  ), started as (
    select max((snapshot->>'level')::int) as level from public.progress
      where recover and student_id = student and started_at is not null
        and snapshot->>'kelas' = class_name and snapshot->>'level' ~ '^[1-5]$'
  ), target as (
    select greatest(coalesce(first_incomplete, last_level, 0), coalesce(started.level, 0)) as level
      from reached cross join started
  )
  update public.users u set unlocked_level = t.level from target t
    where u.id = student and u.kelas = class_name and u.role = 'siswa' and u.unlocked_level < t.level;
$$;

-- mengunci perubahan bank sebelum penguncian baris dengan urutan yang sama seperti penyimpanan progres
create or replace function public.lock_question_bank()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(76032, 1);
  return null;
end $$;
drop trigger if exists question_bank_lock on public.questions;
create trigger question_bank_lock before insert or update or delete on public.questions
  for each statement execute function public.lock_question_bank();

-- mencatat akses siswa sebelum perubahan bank soal memengaruhi ketuntasan level
create or replace function public.remember_before_question_change()
returns trigger language plpgsql set search_path = '' as $$
declare
  class_name text;
begin
  if tg_op = 'UPDATE' and old.level = new.level and old.archived = new.archived then
    return new;
  end if;
  if tg_op = 'DELETE' then
    class_name := old.kelas;
  else
    class_name := new.kelas;
  end if;
  perform public.remember_level_access(id, kelas, false) from public.users
    where kelas = class_name and role = 'siswa' order by id;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists remember_question_access on public.questions;
create trigger remember_question_access before insert or update of archived,level or delete on public.questions
  for each row execute function public.remember_before_question_change();

-- memperbarui bintang dan akses level ketika penyelesaian soal tercatat
create or replace function public.credit_completed_problem()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform public.credit_mascot_stars(new.student_id, (select kelas from public.users where id=new.student_id));
  perform public.remember_level_access(new.student_id, (select kelas from public.users where id=new.student_id), false);
  return new;
end $$;
drop trigger if exists mascot_problem_credit on public.progress;
create trigger mascot_problem_credit after insert or update of solved_at on public.progress
  for each row when (new.solved_at is not null) execute function public.credit_completed_problem();

-- menghitung kembali bintang yang bisa dicatat setelah level soal atau status arsip berubah
create or replace function public.credit_changed_level()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform public.credit_mascot_stars(id, kelas) from public.users where kelas = new.kelas and role = 'siswa' order by id;
  perform public.remember_level_access(id, kelas, false) from public.users where kelas = new.kelas and role = 'siswa' order by id;
  return new;
end $$;
drop trigger if exists mascot_level_credit on public.questions;
create trigger mascot_level_credit after update of archived,level on public.questions for each row
  when (old.archived <> new.archived or old.level <> new.level) execute function public.credit_changed_level();

select public.credit_mascot_stars(id, kelas) from public.users where role='siswa';
select public.remember_level_access(id, kelas, true) from public.users where role='siswa' and unlocked_level=0;
revoke all on function public.remember_level_access(text,text,boolean), public.lock_question_bank(),
  public.remember_before_question_change() from public, anon, authenticated;
grant execute on function public.remember_level_access(text,text,boolean), public.lock_question_bank(),
  public.remember_before_question_change() to service_role;
revoke all on function public.credit_mascot_stars(text,text), public.credit_completed_problem(), public.credit_changed_level()
  from public, anon, authenticated;
grant execute on function public.credit_mascot_stars(text,text), public.credit_completed_problem(), public.credit_changed_level()
  to service_role;

-- siapkan hadiah misi dan reset karakter hanya ketika akun lama pertama kali dimigrasi
alter table public.users add column if not exists reward_revision uuid;
alter table public.users add column if not exists reward_claims text[] not null default array[]::text[];
alter table public.users add column if not exists diamond_balance int not null default 0 check (diamond_balance >= 0);
alter table public.users add column if not exists owned_characters int[] not null default array[1]
  check (owned_characters <@ array[0,1,2,3,4,5,6,7] and 1 = any(owned_characters));
update public.users
  set karakter = case when role = 'siswa' then 1 else karakter end, reward_revision = gen_random_uuid()
  where reward_revision is null;
alter table public.users alter column reward_revision set default gen_random_uuid();
alter table public.users alter column reward_revision set not null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'student_character_owned' and conrelid = 'public.users'::regclass) then
    alter table public.users add constraint student_character_owned check (role <> 'siswa' or karakter = any(owned_characters));
  end if;
end
$$;

-- menyediakan penanda kesiapan dan versi skema untuk pemeriksaan server
create or replace function public.monsakun_ready()
returns boolean language sql stable set search_path = ''
as $$ select true; $$;

create or replace function public.monsakun_ready(schema_version int)
returns boolean language sql stable set search_path = ''
as $$ select schema_version in (2, 3, 4); $$;

revoke all on function public.game_state(text,text,int,text), public.student_stats(text,text,int,int,text,boolean,int),
  public.question_stats(text,int,int,int), public.monsakun_ready(), public.monsakun_ready(int) from public, anon, authenticated;
grant execute on function public.game_state(text,text,int,text), public.student_stats(text,text,int,int,text,boolean,int),
  public.question_stats(text,int,int,int), public.monsakun_ready(), public.monsakun_ready(int) to service_role;

-- memeriksa penulisan baru sebelum memvalidasi baris lama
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

-- memeriksa data lama dan menampilkan identitas baris pertama yang perlu diperbaiki
do $$
declare
  invalid_id text;
begin
  select id into invalid_id from public.users where char_length(kelas) not between 1 and 10
    or karakter not between 0 and 7 or username !~ '[^[:space:]]' or nama !~ '[^[:space:]]'
    or password !~ '^[a-f0-9]{32}:[a-f0-9]{64}$' order by id limit 1;
  if found then raise exception 'Akun tidak valid: %', invalid_id; end if;
  select id into invalid_id from public.questions where not public.question_format_valid(to_jsonb(questions)) order by id limit 1;
  if found then raise exception 'Soal tidak valid: %', invalid_id; end if;
  select p.id into invalid_id from public.progress p
    join public.questions q on q.id = p.question_id join public.users u on u.id = p.student_id
    where not public.question_format_valid(p.snapshot) or p.snapshot->>'id' is distinct from p.question_id
       or p.snapshot->>'kelas' is distinct from q.kelas or u.role <> 'siswa'
       or (p.solved_at is not null and (p.started_at is null or p.solved_at < p.started_at))
       or coalesce(p.started_at, 1) < 1
       or exists (select 1 from jsonb_array_elements(
         case when jsonb_typeof(p.susunan) = 'array' then p.susunan else '[]' end) value
         where jsonb_typeof(value) <> 'number' or value::text !~ '^[0-9]+$')
    order by p.id limit 1;
  if found then raise exception 'Progres tidak valid: %', invalid_id; end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.users'::regclass and conname = 'users_kelas_check') then
    alter table public.users add constraint users_kelas_check check (char_length(kelas) between 1 and 10 and kelas = btrim(kelas));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.users'::regclass and conname = 'users_identity_check') then
    alter table public.users add constraint users_identity_check check (
      username ~ '[^[:space:]]' and nama ~ '[^[:space:]]' and password ~ '^[a-f0-9]{32}:[a-f0-9]{64}$');
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.questions'::regclass
      and conname = 'questions_content_check') then
    alter table public.questions add constraint questions_content_check
      check (public.question_format_valid(to_jsonb(questions)));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.progress'::regclass
      and conname = 'progress_snapshot_check') then
    alter table public.progress add constraint progress_snapshot_check
      check (public.question_format_valid(snapshot) and snapshot->>'id' = question_id
        and (solved_at is null or (started_at is not null and solved_at >= started_at)));
  end if;
end
$$;

alter table public.users validate constraint users_karakter_check;
alter table public.questions validate constraint questions_format_check;
alter table public.progress validate constraint progress_format_check;

-- mengaktifkan pembatasan akses tingkat baris pada tabel utama
alter table public.users enable row level security;
alter table public.questions enable row level security;
alter table public.progress enable row level security;
alter table public.sessions enable row level security;
revoke all on public.users, public.questions, public.progress, public.sessions from public, anon, authenticated;
grant select, insert, update, delete on public.users, public.questions, public.progress, public.sessions to service_role;

commit;
