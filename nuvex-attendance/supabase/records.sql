-- Nuvex Attendance: student records (classes, students, subjects, grades).
-- Run this AFTER schema.sql. Paste all of it into Supabase → SQL Editor → New query → Run. Running it twice is an error, not a problem.
--
-- Who can do what (checked on the server):
--   * School admin: everything in the school (classes, students, subjects, every grade, every report card).
--   * Class sponsor (a teacher put in charge of a class): sees that class's students, all its grades and report cards.
--   * Subject teacher: sees the students of the classes they teach, and enters grades only for their own subjects.
--   * Nobody sees another school.
--
-- Grading: 8 slots per subject per student. 1, 2, 3 = 1st–3rd period, 4 = 1st semester exam,
-- 5, 6, 7 = 4th–6th period, 8 = 2nd semester exam. Scores are whole numbers from 0 to 100.

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  sponsor_id uuid references public.accounts(id) on delete set null,
  created_at timestamptz not null default now()
);
create index classes_school on public.classes(school_id);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid references public.classes(id) on delete set null,
  name text not null,
  student_no text,
  gender text check (gender in ('m', 'f')),
  dob date,
  guardian text,
  phone text,
  created_at timestamptz not null default now()
);
create index students_school on public.students(school_id);
create index students_class on public.students(class_id);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  name text not null,
  teacher_id uuid references public.accounts(id) on delete set null,
  position int not null default 0
);
create index subjects_class on public.subjects(class_id);
create index subjects_teacher on public.subjects(teacher_id);

create table public.scores (
  student_id uuid not null references public.students(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  period smallint not null check (period between 1 and 8),
  score smallint not null check (score between 0 and 100),
  primary key (student_id, subject_id, period)
);
create index scores_subject on public.scores(subject_id);

alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.subjects enable row level security;
alter table public.scores enable row level security;
revoke all on public.classes, public.students, public.subjects, public.scores from public, anon, authenticated;

-- ---------- private helpers ----------

-- How this account relates to a class: 'admin', 'sponsor', 'teacher' (teaches a subject in it) or null (no access).
create function private.class_role(a public.accounts, p_class uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when c.id is null then null
    when a.role = 'admin' then 'admin'
    when c.sponsor_id = a.id then 'sponsor'
    when exists (select 1 from public.subjects s where s.class_id = c.id and s.teacher_id = a.id) then 'teacher'
  end
  from (select 1) one left join public.classes c on c.id = p_class and c.school_id = a.school_id
$$;

create function private.class_list(a public.accounts) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'sponsor', c.sponsor_id, 'sponsorName', sp.name,
      'role', private.class_role(a, c.id),
      'students', (select count(*) from public.students st where st.class_id = c.id),
      'subjects', (select count(*) from public.subjects su where su.class_id = c.id)
    ) order by c.name), '[]'::jsonb)
  from public.classes c left join public.accounts sp on sp.id = c.sponsor_id
  where c.school_id = a.school_id and private.class_role(a, c.id) is not null
$$;

-- An account of this school (or null). Raises if the id belongs to another school.
create function private.school_account(a public.accounts, p_id uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_id is null then return null; end if;
  if not exists (select 1 from public.accounts where id = p_id and school_id = a.school_id) then raise exception 'not_found'; end if;
  return p_id;
end $$;

-- A class of this school. Raises if it isn't.
create function private.school_class(a public.accounts, p_id uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_id is null or not exists (select 1 from public.classes where id = p_id and school_id = a.school_id) then raise exception 'not_found'; end if;
  return p_id;
end $$;

revoke all on all functions in schema private from public, anon, authenticated;

-- ---------- reading ----------

-- The classes this account may open.
create function public.get_classes(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.accounts := private.me(p_token);
begin
  return private.class_list(a);
end $$;

-- One class: its subjects, students and the grades this account may see.
-- Admin and sponsor see every subject's grades; a subject teacher sees only their own subjects.
create function public.get_class(p_token text, p_class uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.accounts := private.me(p_token); r text := private.class_role(a, p_class); c public.classes;
begin
  if r is null then raise exception 'not_found'; end if;
  select * into c from public.classes where id = p_class;
  return jsonb_build_object(
    'id', c.id, 'name', c.name, 'sponsor', c.sponsor_id, 'role', r,
    'subjects', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'teacher', s.teacher_id, 'teacherName', t.name)
                          order by s.position, s.name) from public.subjects s left join public.accounts t on t.id = s.teacher_id
                          where s.class_id = c.id), '[]'::jsonb),
    'students', coalesce((select jsonb_agg(jsonb_build_object('id', st.id, 'name', st.name, 'no', st.student_no, 'gender', st.gender,
                          'dob', st.dob, 'guardian', st.guardian, 'phone', st.phone) order by st.name)
                          from public.students st where st.class_id = c.id), '[]'::jsonb),
    'scores', coalesce((
      select jsonb_object_agg(p.student_id::text || '|' || p.subject_id::text,
        (select jsonb_agg(x.score order by g) from generate_series(1, 8) g
           left join public.scores x on x.student_id = p.student_id and x.subject_id = p.subject_id and x.period = g))
      from (select distinct sc.student_id, sc.subject_id from public.scores sc
              join public.subjects su on su.id = sc.subject_id
              join public.students st on st.id = sc.student_id
            where su.class_id = c.id and st.class_id = c.id and (r <> 'teacher' or su.teacher_id = a.id)) p), '{}'::jsonb)
  );
end $$;

-- ---------- school admin: classes, subjects, students ----------

-- Creates (p_id null) or renames a class and sets its sponsor. Returns the class list.
create function public.save_class(p_token text, p_id uuid, p_name text, p_sponsor uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.accounts := private.me(p_token); n text := private.clean(p_name, 60); sp uuid;
begin
  perform private.admin_only(a);
  if n is null then raise exception 'name_required'; end if;
  sp := private.school_account(a, p_sponsor);
  if p_id is null then
    if (select count(*) from public.classes where school_id = a.school_id) >= 200 then raise exception 'too_many_classes'; end if;
    insert into public.classes (school_id, name, sponsor_id) values (a.school_id, n, sp);
  else
    update public.classes set name = n, sponsor_id = sp where id = private.school_class(a, p_id);
  end if;
  return private.class_list(a);
end $$;

-- Deletes an empty class (no students), its subjects and their grades.
create function public.delete_class(p_token text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.accounts := private.me(p_token);
begin
  perform private.admin_only(a);
  if exists (select 1 from public.students where class_id = p_id) then raise exception 'class_has_students'; end if;
  delete from public.classes where id = private.school_class(a, p_id);
  return private.class_list(a);
end $$;

create function public.save_subject(p_token text, p_id uuid, p_class uuid, p_name text, p_teacher uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.accounts := private.me(p_token); n text := private.clean(p_name, 60); t uuid;
begin
  perform private.admin_only(a);
  if n is null then raise exception 'name_required'; end if;
  t := private.school_account(a, p_teacher);
  if p_id is null then
    perform private.school_class(a, p_class);
    if (select count(*) from public.subjects where class_id = p_class) >= 30 then raise exception 'too_many_subjects'; end if;
    insert into public.subjects (class_id, name, teacher_id, position)
      values (p_class, n, t, (select coalesce(max(position), 0) + 1 from public.subjects where class_id = p_class));
  else
    update public.subjects s set name = n, teacher_id = t
      where s.id = p_id and exists (select 1 from public.classes c where c.id = s.class_id and c.school_id = a.school_id);
    if not found then raise exception 'not_found'; end if;
  end if;
end $$;

-- Deletes a subject and every grade in it.
create function public.delete_subject(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.accounts := private.me(p_token);
begin
  perform private.admin_only(a);
  delete from public.subjects s using public.classes c where s.id = p_id and c.id = s.class_id and c.school_id = a.school_id;
  if not found then raise exception 'not_found'; end if;
end $$;

-- Adds several students to a class by name (one name per line on the phone).
create function public.add_students(p_token text, p_class uuid, p_names jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.accounts := private.me(p_token);
begin
  perform private.admin_only(a);
  perform private.school_class(a, p_class);
  if jsonb_typeof(p_names) <> 'array' or jsonb_array_length(p_names) > 300 then raise exception 'bad_names'; end if;
  if (select count(*) from public.students where school_id = a.school_id) + jsonb_array_length(p_names) > 5000 then raise exception 'too_many_students'; end if;
  insert into public.students (school_id, class_id, name)
    select a.school_id, p_class, private.clean(x, 80) from jsonb_array_elements_text(p_names) x where private.clean(x, 80) is not null;
end $$;

-- Saves one student's details, including moving them to another class.
create function public.save_student(p_token text, p_id uuid, p_class uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.accounts := private.me(p_token); n text := private.clean(p->>'name', 80); g text := nullif(p->>'gender', ''); d date;
begin
  perform private.admin_only(a);
  if n is null then raise exception 'name_required'; end if;
  if g is not null and g not in ('m', 'f') then raise exception 'bad_gender'; end if;
  begin d := nullif(p->>'dob', '')::date; exception when others then raise exception 'bad_date'; end;
  if d is not null and (d < date '1950-01-01' or d > current_date) then raise exception 'bad_date'; end if;
  update public.students set
    class_id = private.school_class(a, p_class), name = n, student_no = private.clean(p->>'no', 30), gender = g, dob = d,
    guardian = private.clean(p->>'guardian', 80), phone = private.clean(p->>'phone', 30)
    where id = p_id and school_id = a.school_id;
  if not found then raise exception 'not_found'; end if;
end $$;

-- Deletes a student and all their grades.
create function public.delete_student(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.accounts := private.me(p_token);
begin
  perform private.admin_only(a);
  delete from public.students where id = p_id and school_id = a.school_id;
  if not found then raise exception 'not_found'; end if;
end $$;

-- ---------- grades (teachers) ----------

-- Grade changes made on the phone, in order: [{st: student id, sub: subject id, per: 1–8, v: 0–100 or null to clear}].
-- Allowed for the admin, or the teacher of that subject. Changes that aren't allowed are skipped (their index is returned).
create function public.save_scores(p_token text, p_ops jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.accounts := private.me(p_token); op jsonb; i int := -1; skipped int[] := '{}'; st uuid; sub uuid; per int; v int;
begin
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 1000 then raise exception 'bad_ops'; end if;
  for op in select value from jsonb_array_elements(p_ops) loop
    i := i + 1;
    begin
      st := (op->>'st')::uuid; sub := (op->>'sub')::uuid; per := (op->>'per')::int; v := (op->>'v')::int;
      if not exists (
        select 1 from public.subjects su join public.classes c on c.id = su.class_id join public.students s on s.class_id = su.class_id
        where su.id = sub and s.id = st and c.school_id = a.school_id and (a.role = 'admin' or su.teacher_id = a.id)
      ) then raise exception 'not_allowed'; end if;
      if v is null then
        delete from public.scores where student_id = st and subject_id = sub and period = per;
      else
        insert into public.scores (student_id, subject_id, period, score) values (st, sub, per, v)
          on conflict (student_id, subject_id, period) do update set score = excluded.score;
      end if;
    exception when others then
      skipped := skipped || i;
    end;
  end loop;
  return jsonb_build_object('done', i + 1, 'skipped', to_jsonb(skipped));
end $$;

revoke all on function public.get_classes, public.get_class, public.save_class, public.delete_class, public.save_subject,
  public.delete_subject, public.add_students, public.save_student, public.delete_student, public.save_scores from public;
grant execute on function public.get_classes, public.get_class, public.save_class, public.delete_class, public.save_subject,
  public.delete_subject, public.add_students, public.save_student, public.delete_student, public.save_scores to anon, authenticated;
