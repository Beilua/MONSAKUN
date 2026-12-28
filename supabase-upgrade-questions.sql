-- pasang fungsi ini setelah skema utama dan sebelum menjalankan perintah pembaruan soal
-- membandingkan soal kelas dengan versi bawaan lalu melaporkan perubahan atau menerapkannya sesuai mode
create or replace function public.upgrade_question_bank(class_name text, revisions jsonb, apply_changes boolean)
returns jsonb language plpgsql set search_path = '' as $$
declare
  revision jsonb;
  old_question jsonb;
  new_question jsonb;
  saved public.questions%rowtype;
  status text;
  report jsonb := '[]'::jsonb;
begin
  if apply_changes then
    perform pg_catalog.pg_advisory_xact_lock(76032, 1);
  else
    perform pg_catalog.pg_advisory_xact_lock_shared(76032, 1);
  end if;

  for revision in select value from pg_catalog.jsonb_array_elements(revisions)
  loop
    old_question := revision->'previous';
    new_question := revision->'next';
    select * into saved from public.questions
      where id = new_question->>'id' and kelas = class_name;
    if not found then
      status := 'missing';
    elsif saved.archived then
      status := 'archived';
    elsif to_jsonb(saved) - 'kelas' - 'archived' = new_question then
      status := 'current';
    elsif not exists (
      select 1 from jsonb_array_elements(old_question) as version(value)
      where jsonb_strip_nulls(to_jsonb(saved) - 'kelas' - 'archived') = version.value
    ) then
      status := 'edited';
    elsif apply_changes then
      update public.questions
        set topik = new_question->>'topik', model = new_question->>'model',
            jawaban = new_question->>'jawaban', terima = new_question->'terima',
            cards = new_question->'cards', solutions = new_question->'solutions',
            pilihan = new_question->'pilihan', umpan_balik = new_question->>'umpan_balik'
        where questions.id = saved.id and kelas = class_name
          and to_jsonb(questions) = to_jsonb(saved);
      status := case when found then 'updated' else 'edited' end;
    else
      status := 'ready';
    end if;
    report := report || jsonb_build_object('id', old_question->>'id', 'status', status);
  end loop;
  return report;
end $$;
revoke all on function public.upgrade_question_bank(text,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.upgrade_question_bank(text,jsonb,boolean) to service_role;
