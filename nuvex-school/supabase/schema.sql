-- Nuvex School: one database for every school.
-- Run this whole file once in the Supabase SQL Editor. It is safe to run again after an update.
--
-- How privacy works:
--   * Every row carries a school_id. Row Level Security only lets a signed-in person touch rows of a
--     school they are a member of, and only in the ways their role allows.
--   * Rows can only point at other rows of the SAME school (composite foreign keys), so one school
--     can never attach its data to another school's students.
--   * People without a staff login (applicants, students, parents, anyone checking a document) never
--     touch tables. They go through a few narrow functions at the bottom of this file.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;

-- ───────────────────────────── Tables ─────────────────────────────

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9][a-z0-9-]{2,29}$'),
  name text not null check (char_length(name) between 2 and 120),
  kind text not null default 'high' check (kind in ('high', 'university')),
  theme int not null default 0 check (theme between 0 and 999),
  motto text check (char_length(motto) <= 160),
  address text check (char_length(address) <= 240),
  phone text check (char_length(phone) <= 40),
  email text check (char_length(email) <= 120),
  logo text check (char_length(logo) <= 120000),
  head_name text check (char_length(head_name) <= 120),
  pass_mark int not null default 70 check (pass_mark between 1 and 100),
  currency text not null default 'USD' check (currency in ('USD', 'LRD')),
  admissions_on boolean not null default true,
  portal_on boolean not null default true,
  student_seq int not null default 0,
  receipt_seq int not null default 0,
  doc_seq int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  school_id uuid not null references public.schools on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('admin', 'registrar', 'teacher', 'bursar', 'librarian', 'nurse')),
  name text not null check (char_length(name) between 1 and 120),
  created_at timestamptz not null default now(),
  primary key (school_id, user_id)
);
create index if not exists members_user on public.members (user_id);

create table if not exists public.join_codes (
  code text primary key,
  school_id uuid not null references public.schools on delete cascade,
  role text not null check (role in ('admin', 'registrar', 'teacher', 'bursar', 'librarian', 'nurse')),
  name text not null,
  created_by uuid,
  expires_at timestamptz not null default now() + interval '14 days',
  used_by uuid
);
create index if not exists join_codes_school on public.join_codes (school_id);

create table if not exists public.years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  unique (school_id, id)
);
create index if not exists years_school on public.years (school_id);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  year_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  sponsor_id uuid,
  position int not null default 0,
  unique (school_id, id),
  foreign key (school_id, year_id) references public.years (school_id, id) on delete cascade,
  foreign key (school_id, sponsor_id) references public.members (school_id, user_id) on delete set null (sponsor_id)
);
create index if not exists classes_school on public.classes (school_id, year_id);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  class_id uuid,
  student_no text check (char_length(student_no) <= 30),
  name text not null check (char_length(name) between 1 and 120),
  gender text check (gender in ('m', 'f')),
  dob date,
  address text check (char_length(address) <= 240),
  phone text check (char_length(phone) <= 40),
  email text check (char_length(email) <= 120),
  nationality text check (char_length(nationality) <= 60),
  guardian text check (char_length(guardian) <= 120),
  guardian_relation text check (char_length(guardian_relation) <= 40),
  guardian_phone text check (char_length(guardian_phone) <= 40),
  prev_school text check (char_length(prev_school) <= 160),
  admitted_on date not null default current_date,
  status text not null default 'active' check (status in ('active', 'graduated', 'left', 'suspended')),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, student_no),
  -- A class that still has students cannot be deleted: move them first.
  foreign key (school_id, class_id) references public.classes (school_id, id) on delete restrict
);
create index if not exists students_class on public.students (school_id, class_id);

create table if not exists public.student_photos (
  student_id uuid primary key,
  school_id uuid not null references public.schools on delete cascade,
  data text not null check (char_length(data) <= 60000),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
create index if not exists student_photos_school on public.student_photos (school_id);

create table if not exists public.student_health (
  student_id uuid primary key,
  school_id uuid not null references public.schools on delete cascade,
  blood_group text check (char_length(blood_group) <= 10),
  allergies text check (char_length(allergies) <= 500),
  conditions text check (char_length(conditions) <= 1000),
  emergency_contact text check (char_length(emergency_contact) <= 160),
  notes text check (char_length(notes) <= 2000),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
create index if not exists student_health_school on public.student_health (school_id);

create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  title text check (char_length(title) <= 80),
  department text check (char_length(department) <= 80),
  employee_no text check (char_length(employee_no) <= 30),
  gender text check (gender in ('m', 'f')),
  phone text check (char_length(phone) <= 40),
  email text check (char_length(email) <= 120),
  hired_on date,
  salary numeric(12, 2) check (salary >= 0),
  status text not null default 'active' check (status in ('active', 'left')),
  notes text check (char_length(notes) <= 2000),
  unique (school_id, id)
);
create index if not exists staff_school on public.staff (school_id);

create table if not exists public.payslips (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  staff_id uuid not null,
  month date not null check (extract(day from month) = 1),
  gross numeric(12, 2) not null check (gross >= 0),
  deductions numeric(12, 2) not null default 0 check (deductions >= 0),
  note text check (char_length(note) <= 300),
  paid_on date,
  unique (staff_id, month),
  foreign key (school_id, staff_id) references public.staff (school_id, id) on delete cascade
);
create index if not exists payslips_school on public.payslips (school_id, month);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  class_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  teacher_id uuid,
  credits numeric(4, 1) not null default 1 check (credits > 0 and credits <= 30),
  position int not null default 0,
  unique (school_id, id),
  foreign key (school_id, class_id) references public.classes (school_id, id) on delete cascade,
  foreign key (school_id, teacher_id) references public.members (school_id, user_id) on delete set null (teacher_id)
);
create index if not exists subjects_class on public.subjects (school_id, class_id);
create index if not exists subjects_teacher on public.subjects (teacher_id);

-- Periods 1 to 8. High school: 1-3 marking periods, 4 first semester exam, 5-7 marking periods, 8 second semester exam.
-- University: 1 coursework, 2 midterm, 3 final exam.
create table if not exists public.scores (
  school_id uuid not null references public.schools on delete cascade,
  student_id uuid not null,
  subject_id uuid not null,
  period smallint not null check (period between 1 and 8),
  score smallint not null check (score between 0 and 100),
  primary key (student_id, subject_id, period),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, subject_id) references public.subjects (school_id, id) on delete cascade
);
create index if not exists scores_subject on public.scores (school_id, subject_id);

-- University only: which courses a student has signed up for.
create table if not exists public.course_regs (
  school_id uuid not null references public.schools on delete cascade,
  student_id uuid not null,
  subject_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (student_id, subject_id),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, subject_id) references public.subjects (school_id, id) on delete cascade
);
create index if not exists course_regs_subject on public.course_regs (school_id, subject_id);

create table if not exists public.attendance (
  school_id uuid not null references public.schools on delete cascade,
  student_id uuid not null,
  day date not null,
  status text not null check (status in ('p', 'a', 'l', 'e')),  -- present, absent, late, excused
  class_id uuid,
  primary key (student_id, day),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, class_id) references public.classes (school_id, id) on delete set null (class_id)
);
create index if not exists attendance_class_day on public.attendance (school_id, class_id, day);

create table if not exists public.fee_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  year_id uuid not null,
  class_id uuid,  -- empty means every class
  name text not null check (char_length(name) between 1 and 80),
  amount numeric(12, 2) not null check (amount > 0),
  foreign key (school_id, year_id) references public.years (school_id, id) on delete cascade,
  foreign key (school_id, class_id) references public.classes (school_id, id) on delete cascade
);
create index if not exists fee_items_school on public.fee_items (school_id, year_id);

-- Per-student change to what they owe: a scholarship (negative) or an extra charge (positive).
create table if not exists public.fee_adjustments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  student_id uuid not null,
  year_id uuid not null,
  amount numeric(12, 2) not null check (amount <> 0),
  reason text not null check (char_length(reason) between 1 and 160),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, year_id) references public.years (school_id, id) on delete cascade
);
create index if not exists fee_adjustments_student on public.fee_adjustments (school_id, student_id);

-- Payments are never deleted. A wrong one is marked as voided, with a reason, by an admin.
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  student_id uuid not null,
  year_id uuid not null,
  amount numeric(12, 2) not null check (amount > 0),
  method text not null default 'cash' check (method in ('cash', 'mobile money', 'bank', 'cheque', 'other')),
  reference text check (char_length(reference) <= 80),
  note text check (char_length(note) <= 300),
  paid_on date not null default current_date,
  receipt_no int,
  voided boolean not null default false,
  void_reason text check (char_length(void_reason) <= 300),
  recorded_by uuid,
  created_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete restrict,
  foreign key (school_id, year_id) references public.years (school_id, id) on delete restrict
);
create index if not exists payments_student on public.payments (school_id, student_id);
create index if not exists payments_day on public.payments (school_id, paid_on);

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  ref text not null,
  name text not null check (char_length(name) between 2 and 120),
  gender text check (gender in ('m', 'f')),
  dob date,
  applying_for text check (char_length(applying_for) <= 80),
  guardian text check (char_length(guardian) <= 120),
  guardian_phone text check (char_length(guardian_phone) <= 40),
  phone text check (char_length(phone) <= 40),
  address text check (char_length(address) <= 240),
  prev_school text check (char_length(prev_school) <= 160),
  note text check (char_length(note) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  student_id uuid,
  created_at timestamptz not null default now(),
  unique (school_id, ref)
);
create index if not exists applications_school on public.applications (school_id, status, created_at);

-- Every official paper the school issues. The code lets anyone check that a paper is real.
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  type text not null check (char_length(type) <= 40),
  title text not null check (char_length(title) <= 160),
  person text not null check (char_length(person) <= 120),
  student_id uuid,
  serial int,
  code text unique,
  revoked boolean not null default false,
  issued_by uuid,
  issued_at timestamptz not null default now(),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete set null (student_id)
);
create index if not exists documents_school on public.documents (school_id, issued_at);
create index if not exists documents_student on public.documents (student_id);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 4000),
  audience text not null default 'all' check (audience in ('all', 'staff', 'students')),
  created_at timestamptz not null default now()
);
create index if not exists announcements_school on public.announcements (school_id, created_at);

create table if not exists public.timetable (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  class_id uuid not null,
  dow smallint not null check (dow between 1 and 7),  -- 1 Monday
  starts time not null,
  ends time not null,
  subject_id uuid,
  label text check (char_length(label) <= 80),
  foreign key (school_id, class_id) references public.classes (school_id, id) on delete cascade,
  foreign key (school_id, subject_id) references public.subjects (school_id, id) on delete cascade
);
create index if not exists timetable_class on public.timetable (school_id, class_id);

create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  author text check (char_length(author) <= 120),
  shelf text check (char_length(shelf) <= 40),
  copies int not null default 1 check (copies between 0 and 100000),
  unique (school_id, id)
);
create index if not exists books_school on public.books (school_id);

create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  book_id uuid not null,
  student_id uuid not null,
  out_on date not null default current_date,
  due_on date,
  returned_on date,
  foreign key (school_id, book_id) references public.books (school_id, id) on delete cascade,
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
create index if not exists loans_school on public.loans (school_id, returned_on);

create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  student_id uuid not null,
  day date not null default current_date,
  kind text not null check (char_length(kind) between 1 and 80),
  details text check (char_length(details) <= 2000),
  action text check (char_length(action) <= 500),
  reported_by uuid,
  created_at timestamptz not null default now(),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
create index if not exists incidents_student on public.incidents (school_id, student_id);

-- Exams: one exam period (e.g. "First semester exam") with its rooms, and its papers (which class sits which subject when).
-- Rooms are a short list [{"name": "Hall A", "seats": 60}, …]; seats are handed out by the app from that list.
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  year_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  starts date,
  ends date,
  rooms jsonb not null default '[]' check (jsonb_typeof(rooms) = 'array' and jsonb_array_length(rooms) <= 100),
  rules text check (char_length(rules) <= 1000),
  created_at timestamptz not null default now(),
  unique (school_id, id),
  check (ends is null or starts is null or ends >= starts),
  foreign key (school_id, year_id) references public.years (school_id, id) on delete cascade
);
create index if not exists exams_school on public.exams (school_id, year_id);

create table if not exists public.exam_papers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  exam_id uuid not null,
  class_id uuid not null,
  subject_id uuid,
  label text check (char_length(label) <= 80),
  day date not null,
  starts time not null,
  ends time not null,
  room text check (char_length(room) <= 80),
  invigilator text check (char_length(invigilator) <= 120),
  check (ends > starts),
  check (subject_id is not null or label is not null),
  foreign key (school_id, exam_id) references public.exams (school_id, id) on delete cascade,
  foreign key (school_id, class_id) references public.classes (school_id, id) on delete cascade,
  foreign key (school_id, subject_id) references public.subjects (school_id, id) on delete cascade
);
create index if not exists exam_papers_exam on public.exam_papers (school_id, exam_id);

-- How much file storage each school may use. Only the people running Nuvex change it (in SQL), not school admins.
alter table public.schools add column if not exists files_quota_mb int not null default 1024 check (files_quota_mb >= 0);

-- Which of the 15 print designs (src/designs.js) the school uses for each kind of paper, e.g. {"report_card": 8}.
-- A missing entry means the original design (0). Admins change it (see the column grant on schools below).
alter table public.schools add column if not exists doc_designs jsonb not null default '{}'::jsonb;
alter table public.schools drop constraint if exists schools_doc_designs_ok;
alter table public.schools add constraint schools_doc_designs_ok check (
  jsonb_typeof(doc_designs) = 'object' and pg_column_size(doc_designs) < 4000
  and not jsonb_path_exists(doc_designs, '$.* ? (@.type() != "number" || @ < 0 || @ > 14 || @ != @.floor())'));

-- Scanned papers and other files: birth certificates, old report cards, contracts, diplomas…
-- The file itself sits in Supabase Storage (private bucket "school-files", at "<school id>/<random id>.<ext>").
-- This row says whose it is, so the same privacy rules decide who may open it. Each file belongs to exactly one
-- student or one staff member. A student or staff member who still has files can't be deleted (no lost papers).
create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  student_id uuid,
  staff_id uuid,
  kind text not null check (kind in ('birth_certificate', 'past_results', 'transcript', 'transfer_letter', 'exam_result',
    'id_document', 'medical', 'photo', 'letter', 'cv', 'qualification', 'contract', 'other')),
  title text not null check (char_length(title) between 1 and 160),
  path text not null unique check (
    split_part(path, '/', 1) = school_id::text
    and path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'),
  mime text check (char_length(mime) <= 80),
  bytes bigint not null default 0 check (bytes >= 0),
  uploaded_by uuid,
  created_at timestamptz not null default now(),
  check ((student_id is null) <> (staff_id is null)),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete restrict,
  foreign key (school_id, staff_id) references public.staff (school_id, id) on delete restrict
);
create index if not exists files_student on public.files (school_id, student_id);
create index if not exists files_staff on public.files (school_id, staff_id);

-- Staff leave. A staff record can be tied to one login (user_id), so a teacher can ask for leave for themself.
-- leave_days is how many school days of annual leave the person gets each calendar year (empty = not set).
alter table public.staff add column if not exists user_id uuid;
alter table public.staff add column if not exists leave_days int check (leave_days between 0 and 366);
create unique index if not exists staff_login on public.staff (school_id, user_id) where user_id is not null;

-- One leave request. days (school days, Monday to Friday), who asked, who decided and when are set by the database.
create table if not exists public.staff_leave (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  staff_id uuid not null,
  kind text not null check (kind in ('annual', 'sick', 'maternity', 'paternity', 'compassionate', 'study', 'unpaid', 'other')),
  starts date not null,
  ends date not null,
  days int not null default 0,
  reason text check (char_length(reason) <= 1000),
  cover text check (char_length(cover) <= 200),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'cancelled')),
  note text check (char_length(note) <= 500),
  requested_by uuid,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends >= starts and ends - starts <= 366),
  foreign key (school_id, staff_id) references public.staff (school_id, id) on delete cascade
);
create index if not exists staff_leave_school on public.staff_leave (school_id, starts);
create index if not exists staff_leave_staff on public.staff_leave (staff_id, starts);

-- ── Teacher's gradebook ──
-- One box a teacher fills in for a marking period: "Quiz 1, out of 15". The points in a period's boxes are added up and
-- turned into that period's mark out of 100 by the database (private.book_total), which lands in public.scores, so the
-- averages, report cards and transcripts follow by themselves.
create table if not exists public.grade_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  subject_id uuid not null,
  period smallint not null check (period between 1 and 8),
  kind text not null default 'other' check (kind in ('attendance', 'participation', 'assignment', 'quiz', 'presentation', 'project', 'test', 'exam', 'other')),
  title text not null check (char_length(title) between 1 and 40),
  out_of numeric(6, 2) not null default 10 check (out_of > 0 and out_of <= 1000),
  position int not null default 0,
  created_at timestamptz not null default now(),
  unique (school_id, id, subject_id),
  foreign key (school_id, subject_id) references public.subjects (school_id, id) on delete cascade
);
create index if not exists grade_items_subject on public.grade_items (school_id, subject_id, period);

-- What one student got in one box. No row = not given yet (it does not count against them); 0 = got nothing.
create table if not exists public.grade_marks (
  item_id uuid not null,
  student_id uuid not null,
  school_id uuid not null references public.schools on delete cascade,
  subject_id uuid not null,
  points numeric(6, 2) not null check (points >= 0),
  primary key (item_id, student_id),
  foreign key (school_id, item_id, subject_id) references public.grade_items (school_id, id, subject_id) on delete cascade,
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
create index if not exists grade_marks_subject on public.grade_marks (school_id, subject_id);
create index if not exists grade_marks_student on public.grade_marks (school_id, student_id);

-- May teachers start their own class and write their students' names in? The admin can switch it off in Settings.
alter table public.schools add column if not exists teachers_build boolean not null default true;

-- ── Each login's own profile ──
-- Name and role are the school's (the admin sets them); the rest the person fills in. The picture has its own table so
-- lists of people stay small on slow data.
alter table public.members add column if not exists title text check (char_length(title) <= 80);
alter table public.members add column if not exists phone text check (char_length(phone) <= 40);
alter table public.members add column if not exists about text check (char_length(about) <= 600);
create table if not exists public.member_photos (
  school_id uuid not null,
  user_id uuid not null,
  data text not null check (char_length(data) <= 60000 and data like 'data:image/%'),
  primary key (school_id, user_id),
  foreign key (school_id, user_id) references public.members (school_id, user_id) on delete cascade
);
-- What the school already knows about a person when it makes their code. direct = they sign in with the code itself.
alter table public.join_codes add column if not exists title text check (char_length(title) <= 80);
alter table public.join_codes add column if not exists phone text check (char_length(phone) <= 40);
alter table public.join_codes add column if not exists direct boolean not null default false;

-- Half-written templates, one per person and kind of paper, so they can carry on later or on another phone.
create table if not exists public.paper_drafts (
  school_id uuid not null,
  user_id uuid not null default auth.uid(),
  type text not null check (char_length(type) between 1 and 40),
  data jsonb not null check (octet_length(data::text) <= 300000),
  primary key (school_id, user_id, type),
  foreign key (school_id, user_id) references public.members (school_id, user_id) on delete cascade
);

-- Student / parent portal sign-in. No policies: only the portal functions below can read these.
create table if not exists public.portal_access (
  student_id uuid primary key,
  school_id uuid not null references public.schools on delete cascade,
  pin_hash text not null,
  fails int not null default 0,
  locked_until timestamptz,
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
create table if not exists public.portal_sessions (
  token_hash text primary key,
  student_id uuid not null references public.students on delete cascade,
  expires_at timestamptz not null default now() + interval '30 days'
);
create index if not exists portal_sessions_student on public.portal_sessions (student_id);

-- Who changed important records, and when.
create table if not exists public.audit (
  id bigint generated always as identity primary key,
  school_id uuid not null references public.schools on delete cascade,
  user_id uuid,
  tbl text not null,
  op text not null,
  row_id text,
  at timestamptz not null default now()
);
create index if not exists audit_school on public.audit (school_id, at);

-- ───────────────────────────── Helpers ─────────────────────────────

-- The schools the signed-in person belongs to, optionally only where they hold one of the given roles.
create or replace function private.mine(variadic roles text[] default '{}')
returns setof uuid language sql stable security definer set search_path = '' as $$
  select school_id from public.members
  where user_id = (select auth.uid()) and (cardinality(roles) = 0 or role = any (roles));
$$;

create or replace function private.need(p_school uuid, variadic roles text[] default '{}')
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.mine(variadic roles) s where s = p_school) then
    raise exception 'not_allowed';
  end if;
end $$;

create or replace function private.short_code(n int)
returns text language sql volatile set search_path = '' as $$
  -- Letters and digits that are hard to mix up when read off paper (no 0/O, 1/I).
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 32), 1), '')
  from (select extensions.gen_random_bytes(n) as b) x, generate_series(0, n - 1) i;
$$;

-- Fills in numbers the server must own: student number, receipt number, document serial + check code.
create or replace function private.stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if tg_table_name = 'students' then
    if coalesce(btrim(new.student_no), '') = '' then
      update public.schools set student_seq = student_seq + 1 where id = new.school_id returning student_seq into n;
      new.student_no := to_char(now(), 'YY') || '-' || lpad(n::text, 4, '0');
    end if;
  elsif tg_table_name = 'payments' then
    update public.schools set receipt_seq = receipt_seq + 1 where id = new.school_id returning receipt_seq into n;
    new.receipt_no := n;
    new.recorded_by := (select auth.uid());
    new.voided := false;
    new.void_reason := null;
  elsif tg_table_name = 'documents' then
    update public.schools set doc_seq = doc_seq + 1 where id = new.school_id returning doc_seq into n;
    new.serial := n;
    new.code := private.short_code(12);
    new.issued_by := (select auth.uid());
    new.revoked := false;
  elsif tg_table_name = 'incidents' then
    new.reported_by := (select auth.uid());
  elsif tg_table_name = 'files' then
    new.uploaded_by := (select auth.uid());
    new.created_at := now();
    -- Size and type come from what was really uploaded, not from what the phone says.
    new.bytes := coalesce((select (o.metadata ->> 'size')::bigint from storage.objects o
                           where o.bucket_id = 'school-files' and o.name = new.path), new.bytes);
    new.mime := coalesce((select o.metadata ->> 'mimetype' from storage.objects o
                          where o.bucket_id = 'school-files' and o.name = new.path), new.mime);
    -- Lock the school row so two uploads at the same moment can't both slip under the limit.
    perform 1 from public.schools where id = new.school_id for update;
    if (select coalesce(sum(bytes), 0) from public.files where school_id = new.school_id) + new.bytes
       > (select files_quota_mb from public.schools where id = new.school_id)::bigint * 1048576 then
      raise exception 'storage_full';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists stamp on public.students;
create trigger stamp before insert on public.students for each row execute function private.stamp();
drop trigger if exists stamp on public.payments;
create trigger stamp before insert on public.payments for each row execute function private.stamp();
drop trigger if exists stamp on public.documents;
create trigger stamp before insert on public.documents for each row execute function private.stamp();
drop trigger if exists stamp on public.incidents;
create trigger stamp before insert on public.incidents for each row execute function private.stamp();
drop trigger if exists stamp on public.files;
create trigger stamp before insert on public.files for each row execute function private.stamp();

create or replace function private.log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  -- Skip when the whole school is being removed.
  if exists (select 1 from public.schools where id = r.school_id) then
    insert into public.audit (school_id, user_id, tbl, op, row_id)
    values (r.school_id, (select auth.uid()), tg_table_name, lower(tg_op),
            coalesce(to_jsonb(r) ->> 'id', to_jsonb(r) ->> 'user_id'));
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['students', 'payments', 'documents', 'members', 'staff', 'fee_items', 'fee_adjustments', 'files', 'staff_leave'] loop
    execute format('drop trigger if exists log on public.%I', t);
    execute format('create trigger log after insert or update or delete on public.%I for each row execute function private.log()', t);
  end loop;
end $$;

-- A staff record may only be tied to a login of the same school. When that login is removed, the tie goes too.
create or replace function private.staff_login() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is not null
     and not exists (select 1 from public.members where school_id = new.school_id and user_id = new.user_id) then
    raise exception 'not_a_login';
  end if;
  return new;
end $$;
drop trigger if exists login on public.staff;
create trigger login before insert or update of user_id on public.staff for each row execute function private.staff_login();

create or replace function private.member_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Skip when the whole school is being removed.
  if exists (select 1 from public.schools where id = old.school_id) then
    update public.staff set user_id = null where school_id = old.school_id and user_id = old.user_id;
  end if;
  return null;
end $$;
drop trigger if exists unlink on public.members;
create trigger unlink after delete on public.members for each row execute function private.member_gone();

-- School days (Monday to Friday) from a to b, both counted.
create or replace function private.weekdays(a date, b date)
returns int language sql immutable set search_path = '' as $$
  select count(*)::int from generate_series(a, b, interval '1 day') d where extract(isodow from d) < 6;
$$;

-- Leave: the database counts the days, records who asked and who decided, and refuses two requests
-- for the same person that cover the same day.
create or replace function private.leave_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.requested_by := (select auth.uid());
    new.created_at := now();
  else
    new.staff_id := old.staff_id;
    new.requested_by := old.requested_by;
    new.created_at := old.created_at;
  end if;
  if tg_op = 'UPDATE' and new.status = old.status then
    new.decided_by := old.decided_by; new.decided_at := old.decided_at;
  elsif new.status = 'pending' then
    new.decided_by := null; new.decided_at := null;
  else
    new.decided_by := (select auth.uid()); new.decided_at := now();
  end if;
  new.days := private.weekdays(new.starts, new.ends);
  if new.status in ('pending', 'approved') then
    -- Lock the person so two requests sent at the same moment can't both slip through.
    perform 1 from public.staff where id = new.staff_id for update;
    if exists (select 1 from public.staff_leave l
               where l.staff_id = new.staff_id and l.id <> new.id and l.status in ('pending', 'approved')
                 and l.starts <= new.ends and l.ends >= new.starts) then
      raise exception 'leave_overlap';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists rules on public.staff_leave;
create trigger rules before insert or update on public.staff_leave for each row execute function private.leave_rules();

-- Gradebook: a period's mark = points earned ÷ points possible, out of 100, over the boxes this student has points in.
-- When the last points are taken away the mark goes too. Nothing happens while the student or subject itself is being removed.
create or replace function private.book_total(p_school uuid, p_subject uuid, p_period int, p_student uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare m int;
begin
  if not exists (select 1 from public.subjects where id = p_subject) or not exists (select 1 from public.students where id = p_student) then return; end if;
  -- One at a time per subject, so two marks saved at the same moment are both counted.
  perform pg_advisory_xact_lock(hashtextextended(p_subject::text, 0));
  select round(100 * sum(k.points) / sum(i.out_of)) into m
  from public.grade_marks k join public.grade_items i on i.id = k.item_id
  where i.subject_id = p_subject and i.period = p_period and k.student_id = p_student;
  if m is null then
    delete from public.scores where subject_id = p_subject and student_id = p_student and period = p_period;
  else
    insert into public.scores (school_id, student_id, subject_id, period, score) values (p_school, p_student, p_subject, p_period, m)
    on conflict (student_id, subject_id, period) do update set score = excluded.score where public.scores.score <> excluded.score;
  end if;
end $$;

create or replace function private.book_mark() returns trigger
language plpgsql security definer set search_path = '' as $$
declare i public.grade_items; r public.grade_marks;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  select * into i from public.grade_items where id = r.item_id;
  if not found then return null; end if;
  if tg_op <> 'DELETE' and r.points > i.out_of then raise exception 'too_many_points'; end if;
  perform private.book_total(r.school_id, r.subject_id, i.period, r.student_id);
  return null;
end $$;
drop trigger if exists total on public.grade_marks;
create trigger total after insert or update or delete on public.grade_marks for each row execute function private.book_mark();

create or replace function private.book_item() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s uuid;
begin
  if tg_op = 'DELETE' then
    delete from public.grade_marks where item_id = old.id; -- each one works its student's mark out again
    return old;
  end if;
  if tg_op = 'INSERT' then
    if (select count(*) from public.grade_items where subject_id = new.subject_id and period = new.period) >= 30 then raise exception 'too_many_boxes'; end if;
    return new;
  end if;
  if new.out_of <> old.out_of then
    if exists (select 1 from public.grade_marks where item_id = new.id and points > new.out_of) then raise exception 'too_many_points'; end if;
    for s in select student_id from public.grade_marks where item_id = new.id loop
      perform private.book_total(new.school_id, new.subject_id, new.period, s);
    end loop;
  end if;
  return null;
end $$;
drop trigger if exists rules on public.grade_items;
create trigger rules before insert or delete on public.grade_items for each row execute function private.book_item();
drop trigger if exists total on public.grade_items;
create trigger total after update on public.grade_items for each row execute function private.book_item();

-- ───────────────────────────── Row Level Security ─────────────────────────────

do $$
declare
  t text; r record;
  spec text[][] := array[
    -- table,            who can read,                   who can add / change / delete   ('' = any member of the school)
    ['years',            '',                             'admin,registrar'],
    ['classes',          '',                             'admin,registrar'],
    ['students',         '',                             'admin,registrar'],
    ['student_photos',   '',                             'admin,registrar'],
    ['student_health',   'admin,registrar,nurse',        'admin,registrar,nurse'],
    ['staff',            'admin,registrar,bursar',       'admin'],
    ['payslips',         'admin,bursar',                 'admin,bursar'],
    ['subjects',         '',                             'admin,registrar'],
    ['course_regs',      '',                             'admin,registrar'],
    ['attendance',       '',                             'admin,registrar,teacher'],
    ['fee_items',        '',                             'admin,bursar'],
    ['fee_adjustments',  'admin,bursar,registrar',       'admin,bursar'],
    ['applications',     'admin,registrar',              'admin,registrar'],
    ['announcements',    '',                             'admin,registrar'],
    ['timetable',        '',                             'admin,registrar'],
    ['books',            '',                             'admin,librarian'],
    ['loans',            '',                             'admin,librarian'],
    ['exams',            '',                             'admin,registrar'],
    ['exam_papers',      '',                             'admin,registrar']
  ];
  i int; rd text; wr text;
begin
  -- Lock everything first.
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
    execute format('revoke all on public.%I from anon, authenticated, public', r.tablename);
  end loop;
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;

  for i in 1 .. array_length(spec, 1) loop
    t := spec[i][1];
    rd := 'school_id in (select private.mine(variadic ' || quote_literal(string_to_array(nullif(spec[i][2], ''), ',')::text) || '::text[]))';
    wr := 'school_id in (select private.mine(variadic ' || quote_literal(string_to_array(spec[i][3], ',')::text) || '::text[]))';
    if spec[i][2] = '' then rd := 'school_id in (select private.mine())'; end if;
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy read on public.%I for select to authenticated using (%s)', t, rd);
    execute format('create policy add on public.%I for insert to authenticated with check (%s)', t, wr);
    execute format('create policy change on public.%I for update to authenticated using (%s) with check (%s)', t, wr, wr);
    execute format('create policy remove on public.%I for delete to authenticated using (%s)', t, wr);
  end loop;
end $$;

-- Schools: members read; admins edit the profile columns only (never the counters).
grant select on public.schools to authenticated;
grant update (code, name, kind, theme, motto, address, phone, email, logo, head_name, pass_mark, currency, admissions_on, portal_on, doc_designs, teachers_build)
  on public.schools to authenticated;
create policy read on public.schools for select to authenticated using (id in (select private.mine()));
create policy change on public.schools for update to authenticated
  using (id in (select private.mine('admin'))) with check (id in (select private.mine('admin')));

-- Members: everyone in the school sees the team; an admin changes or removes OTHER people (never themself,
-- so a school cannot end up with no admin by accident).
grant select, delete on public.members to authenticated;
grant update (role, name, title, phone) on public.members to authenticated;
create policy read on public.members for select to authenticated using (school_id in (select private.mine()));
create policy change on public.members for update to authenticated
  using (school_id in (select private.mine('admin')) and user_id <> (select auth.uid()))
  with check (school_id in (select private.mine('admin')));
create policy remove on public.members for delete to authenticated
  using (school_id in (select private.mine('admin')) and user_id <> (select auth.uid()));

grant select, delete on public.join_codes to authenticated;
create policy read on public.join_codes for select to authenticated using (school_id in (select private.mine('admin')));
create policy remove on public.join_codes for delete to authenticated using (school_id in (select private.mine('admin')));

-- Scores: any staff member reads. Admin and registrar write all; a teacher writes only their own subjects,
-- and a class sponsor writes for their class.
grant select, insert, update, delete on public.scores to authenticated;
create policy read on public.scores for select to authenticated using (school_id in (select private.mine()));
create or replace function private.can_grade(p_school uuid, p_subject uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.mine('admin', 'registrar') s where s = p_school)
      or exists (
        select 1 from public.subjects su join public.classes c on c.id = su.class_id
        where su.id = p_subject and su.school_id = p_school
          and (su.teacher_id = (select auth.uid()) or c.sponsor_id = (select auth.uid()))
          and exists (select 1 from private.mine() s where s = p_school));
$$;
create policy add on public.scores for insert to authenticated with check (private.can_grade(school_id, subject_id));
create policy change on public.scores for update to authenticated
  using (private.can_grade(school_id, subject_id)) with check (private.can_grade(school_id, subject_id));
create policy remove on public.scores for delete to authenticated using (private.can_grade(school_id, subject_id));

-- Gradebook: the same people who may type marks; admin, registrar and teachers can look. A box never moves to another
-- subject or period, and points never move to another student.
grant select, insert, delete on public.grade_items to authenticated;
grant update (kind, title, out_of, position) on public.grade_items to authenticated;
grant select, insert, update, delete on public.grade_marks to authenticated;
do $$
declare t text;
begin
  foreach t in array array['grade_items', 'grade_marks'] loop
    execute format('create policy read on public.%I for select to authenticated using (school_id in (select private.mine(''admin'', ''registrar'', ''teacher'')) or private.can_grade(school_id, subject_id))', t);
    execute format('create policy add on public.%I for insert to authenticated with check (private.can_grade(school_id, subject_id))', t);
    execute format('create policy change on public.%I for update to authenticated using (private.can_grade(school_id, subject_id)) with check (private.can_grade(school_id, subject_id))', t);
    execute format('create policy remove on public.%I for delete to authenticated using (private.can_grade(school_id, subject_id))', t);
  end loop;
end $$;

-- Profile pictures: everyone at the school sees them; each person sets their own.
grant select, insert, update, delete on public.member_photos to authenticated;
create policy read on public.member_photos for select to authenticated using (school_id in (select private.mine()));
create policy own on public.member_photos for all to authenticated
  using (user_id = (select auth.uid()) and school_id in (select private.mine()))
  with check (user_id = (select auth.uid()) and school_id in (select private.mine()));

-- Half-written papers: only the person writing them, not even the admin.
grant select, insert, update, delete on public.paper_drafts to authenticated;
create policy own on public.paper_drafts for all to authenticated
  using (user_id = (select auth.uid()) and school_id in (select private.mine()))
  with check (user_id = (select auth.uid()) and school_id in (select private.mine()));

-- Payments: add only. Admin can void.
grant select, insert on public.payments to authenticated;
grant update (voided, void_reason) on public.payments to authenticated;
create policy read on public.payments for select to authenticated
  using (school_id in (select private.mine('admin', 'bursar', 'registrar')));
create policy add on public.payments for insert to authenticated
  with check (school_id in (select private.mine('admin', 'bursar')));
create policy change on public.payments for update to authenticated
  using (school_id in (select private.mine('admin'))) with check (school_id in (select private.mine('admin')));

-- Documents: staff issue; nobody deletes; admin or registrar can cancel (revoke) one.
grant select, insert on public.documents to authenticated;
grant update (revoked) on public.documents to authenticated;
create policy read on public.documents for select to authenticated using (school_id in (select private.mine()));
create policy add on public.documents for insert to authenticated
  with check (school_id in (select private.mine('admin', 'registrar', 'bursar', 'teacher')));
create policy change on public.documents for update to authenticated
  using (school_id in (select private.mine('admin', 'registrar')))
  with check (school_id in (select private.mine('admin', 'registrar')));

-- Discipline: teachers report and see their own reports; admin and registrar see and manage all.
grant select, insert, update, delete on public.incidents to authenticated;
create policy read on public.incidents for select to authenticated
  using (school_id in (select private.mine('admin', 'registrar'))
         or (reported_by = (select auth.uid()) and school_id in (select private.mine())));
create policy add on public.incidents for insert to authenticated
  with check (school_id in (select private.mine('admin', 'registrar', 'teacher')));
create policy change on public.incidents for update to authenticated
  using (school_id in (select private.mine('admin', 'registrar')))
  with check (school_id in (select private.mine('admin', 'registrar')));
create policy remove on public.incidents for delete to authenticated
  using (school_id in (select private.mine('admin', 'registrar')));

-- Files: student papers → admin and registrar; medical papers → also the nurse; staff papers → admin only.
-- Teachers never see scanned files.
create or replace function private.file_ok(p_school uuid, p_staff uuid, p_kind text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.mine(variadic case
      when p_staff is not null then array['admin']
      when p_kind = 'medical' then array['admin', 'registrar', 'nurse']
      else array['admin', 'registrar'] end) s where s = p_school);
$$;
-- True when the signed-in person uploaded this storage object themself.
create or replace function private.file_uploaded(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from storage.objects o
                 where o.bucket_id = 'school-files' and o.name = p_path and o.owner_id = (select auth.uid())::text);
$$;
-- True when a storage object already has its row in public.files (whoever may see it).
create or replace function private.file_linked(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.files where path = p_path);
$$;
grant select, insert, delete on public.files to authenticated;
grant update (title, kind) on public.files to authenticated;
create policy read on public.files for select to authenticated using (private.file_ok(school_id, staff_id, kind));
create policy add on public.files for insert to authenticated
  with check (private.file_ok(school_id, staff_id, kind) and private.file_uploaded(path));
create policy change on public.files for update to authenticated
  using (private.file_ok(school_id, staff_id, kind)) with check (private.file_ok(school_id, staff_id, kind));
create policy remove on public.files for delete to authenticated using (private.file_ok(school_id, staff_id, kind));

-- The storage bucket: private, 10 MB per file, pictures and PDFs only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('school-files', 'school-files', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Upload: only into a folder named after a school where you are admin, registrar or nurse.
-- Open / delete: files whose row you are allowed to see, plus your own upload that never got its row
-- (so the app can clean up after a failed save).
drop policy if exists "school files: upload" on storage.objects;
create policy "school files: upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'school-files'
              and (storage.foldername(name))[1] in (select s::text from private.mine('admin', 'registrar', 'nurse') s));
drop policy if exists "school files: open" on storage.objects;
create policy "school files: open" on storage.objects for select to authenticated
  using (bucket_id = 'school-files'
         and (name in (select f.path from public.files f)
              or (owner_id = (select auth.uid())::text and not private.file_linked(name))));
drop policy if exists "school files: remove" on storage.objects;
create policy "school files: remove" on storage.objects for delete to authenticated
  using (bucket_id = 'school-files'
         and (name in (select f.path from public.files f)
              or (owner_id = (select auth.uid())::text and not private.file_linked(name))));

-- Leave: admin, registrar (to plan cover) and bursar (unpaid leave) see everyone's; anyone sees their own.
-- Only the admin records, approves or declines; staff ask and cancel through request_leave / cancel_leave below.
create or replace function private.my_staff()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select id from public.staff where user_id = (select auth.uid());
$$;
grant select, insert, update, delete on public.staff_leave to authenticated;
create policy read on public.staff_leave for select to authenticated
  using (school_id in (select private.mine('admin', 'registrar', 'bursar')) or staff_id in (select private.my_staff()));
create policy add on public.staff_leave for insert to authenticated with check (school_id in (select private.mine('admin')));
create policy change on public.staff_leave for update to authenticated
  using (school_id in (select private.mine('admin'))) with check (school_id in (select private.mine('admin')));
create policy remove on public.staff_leave for delete to authenticated using (school_id in (select private.mine('admin')));

grant select on public.audit to authenticated;
create policy read on public.audit for select to authenticated using (school_id in (select private.mine('admin')));

grant usage on schema private to authenticated;
grant execute on function private.mine(text[]), private.can_grade(uuid, uuid), private.file_ok(uuid, uuid, text),
  private.file_uploaded(text), private.file_linked(text), private.my_staff() to authenticated;

-- ───────────────────────────── Functions for signed-in staff ─────────────────────────────

create or replace function public.create_school(p_name text, p_code text, p_kind text, p_my_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); s uuid; y int := extract(year from now()); m int := extract(month from now());
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if (select count(*) from public.members where user_id = me and role = 'admin') >= 5 then raise exception 'too_many_schools'; end if;
  p_code := lower(btrim(p_code));
  if exists (select 1 from public.schools where code = p_code) then raise exception 'code_taken'; end if;
  insert into public.schools (name, code, kind) values (btrim(p_name), p_code, p_kind) returning id into s;
  insert into public.members (school_id, user_id, role, name) values (s, me, 'admin', btrim(p_my_name));
  insert into public.years (school_id, name, is_current)
  values (s, case when m >= 7 then y || '/' || (y + 1) else (y - 1) || '/' || y end, true);
  return s;
end $$;

drop function if exists public.make_join_code(uuid, text, text); -- replaced by the one below, which also takes the profile
create or replace function public.make_join_code(p_school uuid, p_role text, p_name text, p_title text default null, p_phone text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare c text := private.short_code(8);
begin
  perform private.need(p_school, 'admin');
  if (select count(*) from public.join_codes where school_id = p_school and used_by is null) >= 200 then raise exception 'too_many_codes'; end if;
  insert into public.join_codes (code, school_id, role, name, title, phone, created_by)
  values (c, p_school, p_role, btrim(p_name), nullif(btrim(p_title), ''), nullif(btrim(p_phone), ''), (select auth.uid()));
  return c;
end $$;

create or replace function private.join_as(p_code text, p_user uuid, p_direct boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare j public.join_codes;
begin
  select * into j from public.join_codes
  where code = upper(btrim(p_code)) and used_by is null and expires_at > now() for update;
  if not found then raise exception 'bad_code'; end if;
  if exists (select 1 from public.members where school_id = j.school_id and user_id = p_user) then raise exception 'already_member'; end if;
  insert into public.members (school_id, user_id, role, name, title, phone) values (j.school_id, p_user, j.role, j.name, j.title, j.phone);
  update public.join_codes set used_by = p_user, direct = p_direct where code = j.code;
  return j.school_id;
end $$;

create or replace function public.join_school(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in'; end if;
  return private.join_as(p_code, (select auth.uid()), false);
end $$;

-- The same for someone who signs in with the code itself (no email). Only the edge function supabase/functions/staff-login
-- may call it, right after it made that person's login.
create or replace function public.join_with_code(p_code text, p_user uuid)
returns uuid language sql security definer set search_path = '' as $$
  select private.join_as(p_code, p_user, true);
$$;

-- Your own profile. The name is the school's to set, so only an admin may change their own here.
create or replace function public.save_my_profile(p_school uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(p_school);
  update public.members set
    title = nullif(btrim(p ->> 'title'), ''), phone = nullif(btrim(p ->> 'phone'), ''), about = nullif(btrim(p ->> 'about'), ''),
    name = case when role = 'admin' then coalesce(nullif(btrim(p ->> 'name'), ''), name) else name end
  where school_id = p_school and user_id = (select auth.uid());
end $$;

-- ── Teachers setting up their own class ──
-- May this person write names into this class? Admin and registrar always; a teacher only in a class they teach in or
-- sponsor, and only while the school allows it (schools.teachers_build).
create or replace function private.may_fill(p_school uuid, p_class uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.mine('admin', 'registrar') s where s = p_school)
      or (exists (select 1 from private.mine('teacher') s where s = p_school)
          and (select teachers_build from public.schools where id = p_school)
          and (exists (select 1 from public.classes where id = p_class and school_id = p_school and sponsor_id = (select auth.uid()))
               or exists (select 1 from public.subjects where class_id = p_class and school_id = p_school and teacher_id = (select auth.uid()))));
$$;

-- Write names into the class of one subject. Names already in the class are left alone, so sending a list twice is safe.
-- Returns how many were new. At a university everyone on the list is also signed up for the course.
create or replace function public.add_names(p_subject uuid, p_names text[])
returns int language plpgsql security definer set search_path = '' as $$
declare su public.subjects; x text; n int := 0;
begin
  select * into su from public.subjects where id = p_subject;
  if not found then raise exception 'not_found'; end if;
  if not private.may_fill(su.school_id, su.class_id) then raise exception 'not_allowed'; end if;
  if cardinality(p_names) > 300 then raise exception 'too_many_names'; end if;
  perform 1 from public.classes where id = su.class_id for update;
  foreach x in array coalesce(p_names, '{}') loop
    x := btrim(regexp_replace(x, '\s+', ' ', 'g'));
    continue when x = '' or exists (select 1 from public.students where class_id = su.class_id and lower(name) = lower(x));
    insert into public.students (school_id, class_id, name) values (su.school_id, su.class_id, x);
    n := n + 1;
  end loop;
  if (select kind from public.schools where id = su.school_id) = 'university' then
    insert into public.course_regs (school_id, student_id, subject_id)
    select su.school_id, st.id, su.id from public.students st
    where st.class_id = su.class_id and lower(st.name) in (select lower(btrim(regexp_replace(y, '\s+', ' ', 'g'))) from unnest(p_names) y)
    on conflict do nothing;
  end if;
  return n;
end $$;

-- The usual boxes for one marking period (100 points in all), or the same boxes as the nearest earlier period that has any.
create or replace function public.usual_boxes(p_subject uuid, p_period int)
returns int language plpgsql security definer set search_path = '' as $$
declare su public.subjects; exam boolean; src int; n int;
begin
  select * into su from public.subjects where id = p_subject;
  if not found then raise exception 'not_found'; end if;
  if not private.can_grade(su.school_id, su.id) then raise exception 'not_allowed'; end if;
  if exists (select 1 from public.grade_items where subject_id = su.id and period = p_period) then return 0; end if;
  exam := case when (select kind from public.schools where id = su.school_id) = 'university' then p_period > 1 else p_period in (4, 8) end;
  if exam then
    insert into public.grade_items (school_id, subject_id, period, kind, title, out_of) values (su.school_id, su.id, p_period, 'exam', 'Exam', 100);
    return 1;
  end if;
  select max(period) into src from public.grade_items where subject_id = su.id and period < p_period and period not in (4, 8);
  if src is not null then
    insert into public.grade_items (school_id, subject_id, period, kind, title, out_of, position)
    select school_id, subject_id, p_period, kind, title, out_of, position from public.grade_items where subject_id = su.id and period = src;
  else
    insert into public.grade_items (school_id, subject_id, period, kind, title, out_of, position)
    select su.school_id, su.id, p_period, v.kind, v.title, v.out_of, v.i
    from (values ('attendance', 'Attendance', 5, 0), ('participation', 'Participation', 10, 1), ('assignment', 'Assignment', 10, 2),
                 ('quiz', 'Quiz', 15, 3), ('presentation', 'Presentation', 10, 4), ('test', 'Test', 20, 5), ('exam', 'Exam', 30, 6)) v (kind, title, out_of, i);
  end if;
  get diagnostics n = row_count;
  return n;
end $$;

-- A teacher opens their class: the class (this year's class of that name if there is one), their subject in it with their
-- name on it, the students' names, and the first period's boxes. Returns the subject.
create or replace function public.start_class(p_school uuid, p_class text, p_subject text, p_names text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); y uuid; c uuid; su public.subjects; cn text := btrim(regexp_replace(p_class, '\s+', ' ', 'g')); sn text := btrim(regexp_replace(p_subject, '\s+', ' ', 'g'));
begin
  perform private.need(p_school, 'admin', 'registrar', 'teacher');
  if not exists (select 1 from private.mine('admin', 'registrar') s where s = p_school)
     and not (select teachers_build from public.schools where id = p_school) then raise exception 'not_allowed'; end if;
  if coalesce(cn, '') = '' or coalesce(sn, '') = '' then raise exception 'class_needed'; end if;
  select id into y from public.years where school_id = p_school and is_current limit 1 for update; -- also stops a double tap making two
  if y is null then raise exception 'not_found'; end if;
  select id into c from public.classes where school_id = p_school and year_id = y and lower(name) = lower(cn) order by position limit 1;
  if c is null then
    if (select count(*) from public.classes where school_id = p_school and year_id = y) >= 300 then raise exception 'too_many_classes'; end if;
    insert into public.classes (school_id, year_id, name, position)
    values (p_school, y, cn, (select coalesce(max(position), -1) + 1 from public.classes where school_id = p_school and year_id = y)) returning id into c;
  end if;
  select * into su from public.subjects where class_id = c and lower(name) = lower(sn) order by position limit 1;
  if found then
    if su.teacher_id is not null and su.teacher_id <> me then raise exception 'subject_taken'; end if;
    -- A subject nobody teaches yet may already hold marks: then only the office can hand it over.
    if su.teacher_id is null then
      if exists (select 1 from public.scores where subject_id = su.id) and not exists (select 1 from private.mine('admin', 'registrar') s where s = p_school) then raise exception 'subject_taken'; end if;
      update public.subjects set teacher_id = me where id = su.id;
    end if;
  else
    insert into public.subjects (school_id, class_id, name, teacher_id, position, credits)
    values (p_school, c, sn, me, (select coalesce(max(position), -1) + 1 from public.subjects where class_id = c),
            case when (select kind from public.schools where id = p_school) = 'university' then 3 else 1 end) returning * into su;
  end if;
  perform public.add_names(su.id, p_names);
  perform public.usual_boxes(su.id, 1);
  return su.id;
end $$;

-- Start a new school year and (optionally) copy last year's classes and subjects into it, without students.
create or replace function public.new_year(p_school uuid, p_name text, p_copy boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare old_y uuid; y uuid; c record; nc uuid;
begin
  perform private.need(p_school, 'admin', 'registrar');
  select id into old_y from public.years where school_id = p_school and is_current limit 1;
  update public.years set is_current = false where school_id = p_school;
  insert into public.years (school_id, name, is_current) values (p_school, btrim(p_name), true) returning id into y;
  if p_copy and old_y is not null then
    for c in select * from public.classes where school_id = p_school and year_id = old_y loop
      insert into public.classes (school_id, year_id, name, sponsor_id, position)
      values (p_school, y, c.name, c.sponsor_id, c.position) returning id into nc;
      insert into public.subjects (school_id, class_id, name, teacher_id, credits, position)
      select p_school, nc, name, teacher_id, credits, position from public.subjects where class_id = c.id;
    end loop;
  end if;
  return y;
end $$;

create or replace function public.accept_application(p_id uuid, p_class uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.applications; st uuid;
begin
  select * into a from public.applications where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  perform private.need(a.school_id, 'admin', 'registrar');
  if a.status = 'accepted' then raise exception 'already_accepted'; end if;
  insert into public.students (school_id, class_id, name, gender, dob, address, phone, guardian, guardian_phone, prev_school)
  values (a.school_id, p_class, a.name, a.gender, a.dob, a.address, a.phone, a.guardian, a.guardian_phone, a.prev_school)
  returning id into st;
  update public.applications set status = 'accepted', student_id = st where id = p_id;
  return st;
end $$;

-- What each student has been billed and has paid in one school year.
create or replace function public.fee_balances(p_school uuid, p_year uuid)
returns table (student_id uuid, billed numeric, paid numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need(p_school, 'admin', 'bursar', 'registrar');
  return query
  select s.id,
    coalesce((select sum(f.amount) from public.fee_items f
              where f.school_id = p_school and f.year_id = p_year and c.year_id = p_year
                and (f.class_id is null or f.class_id = s.class_id)), 0)
    + coalesce((select sum(a.amount) from public.fee_adjustments a where a.student_id = s.id and a.year_id = p_year), 0),
    coalesce((select sum(p.amount) from public.payments p where p.student_id = s.id and p.year_id = p_year and not p.voided), 0)
  from public.students s left join public.classes c on c.id = s.class_id
  where s.school_id = p_school;
end $$;

create or replace function public.school_stats(p_school uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
declare y uuid; money boolean;
begin
  perform private.need(p_school);
  select id into y from public.years where school_id = p_school and is_current limit 1;
  money := exists (select 1 from private.mine('admin', 'bursar') s where s = p_school);
  return json_build_object(
    'students', (select count(*) from public.students where school_id = p_school and status = 'active'),
    'classes', (select count(*) from public.classes where school_id = p_school and year_id = y),
    'team', (select count(*) from public.members where school_id = p_school),
    'pending', (select count(*) from public.applications where school_id = p_school and status = 'pending'),
    'present', (select count(*) from public.attendance where school_id = p_school and day = current_date and status in ('p', 'l')),
    'absent', (select count(*) from public.attendance where school_id = p_school and day = current_date and status = 'a'),
    'loans', (select count(*) from public.loans where school_id = p_school and returned_on is null),
    'leave_waiting', case when exists (select 1 from private.mine('admin') s where s = p_school)
       then (select count(*) from public.staff_leave where school_id = p_school and status = 'pending') end,
    'paid_month', case when money then (select coalesce(sum(amount), 0) from public.payments
       where school_id = p_school and not voided and paid_on >= date_trunc('month', now())::date) end);
end $$;

-- Fill an empty school year with a ready-made set of classes and their subjects, all at once.
-- p is [{"name": "Grade 7", "subjects": [{"name": "English", "credits": 1}, ...]}, ...] (built by the app
-- from src/starters.js). Only when the current year has no classes yet, so it can never make duplicates.
create or replace function public.apply_starter(p_school uuid, p jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare y uuid; c jsonb; su jsonb; nc uuid; i int := 0; j int;
begin
  perform private.need(p_school, 'admin', 'registrar');
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) = 0 or jsonb_array_length(p) > 40 then raise exception 'bad_starter'; end if;
  select id into y from public.years where school_id = p_school and is_current limit 1;
  if y is null then raise exception 'not_found'; end if;
  if exists (select 1 from public.classes where school_id = p_school and year_id = y) then raise exception 'has_classes'; end if;
  for c in select * from jsonb_array_elements(p) loop
    if jsonb_array_length(coalesce(c -> 'subjects', '[]')) > 30 then raise exception 'bad_starter'; end if;
    insert into public.classes (school_id, year_id, name, position) values (p_school, y, btrim(c ->> 'name'), i) returning id into nc;
    j := 0;
    for su in select * from jsonb_array_elements(coalesce(c -> 'subjects', '[]')) loop
      insert into public.subjects (school_id, class_id, name, credits, position)
      values (p_school, nc, btrim(su ->> 'name'), coalesce((su ->> 'credits')::numeric, 1), j);
      j := j + 1;
    end loop;
    i := i + 1;
  end loop;
  return i;
end $$;

-- Give a student (and their parent) a fresh 6-digit portal PIN. It is shown once; only a scrambled copy is kept.
create or replace function public.set_portal_pin(p_student uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare s public.students; pin text;
begin
  select * into s from public.students where id = p_student;
  if not found then raise exception 'not_found'; end if;
  perform private.need(s.school_id, 'admin', 'registrar');
  pin := lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
  insert into public.portal_access (student_id, school_id, pin_hash)
  values (s.id, s.school_id, extensions.crypt(pin, extensions.gen_salt('bf', 8)))
  on conflict (student_id) do update set pin_hash = excluded.pin_hash, fails = 0, locked_until = null;
  delete from public.portal_sessions where student_id = s.id;
  return pin;
end $$;

-- The staff record of the signed-in person in this school. The first time, their login is tied to an untied
-- record with exactly their name if there is just one, otherwise a new record is made (the admin can fix it later).
create or replace function private.link_me(p_school uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); m public.members; st uuid; n int;
begin
  select id into st from public.staff where school_id = p_school and user_id = me;
  if found then return st; end if;
  select * into m from public.members where school_id = p_school and user_id = me;
  if not found then raise exception 'not_allowed'; end if;
  select count(*), min(id::text)::uuid into n, st from public.staff
  where school_id = p_school and user_id is null and status = 'active' and lower(btrim(name)) = lower(btrim(m.name));
  if n = 1 then
    update public.staff set user_id = me where id = st;
  else
    insert into public.staff (school_id, name, title, user_id)
    values (p_school, m.name, case m.role when 'admin' then 'Administrator' else initcap(m.role) end, me)
    returning id into st;
  end if;
  return st;
end $$;

-- A signed-in staff member asks for leave for themself. It waits for the admin.
create or replace function public.request_leave(p_school uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare r uuid;
begin
  perform private.need(p_school);
  insert into public.staff_leave (school_id, staff_id, kind, starts, ends, reason, cover)
  values (p_school, private.link_me(p_school), p ->> 'kind', (p ->> 'starts')::date, (p ->> 'ends')::date,
          nullif(btrim(p ->> 'reason'), ''), nullif(btrim(p ->> 'cover'), ''))
  returning id into r;
  return r;
end $$;

-- Take back your own request: any time while it waits, or before the first day once approved.
create or replace function public.cancel_leave(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare l public.staff_leave;
begin
  select * into l from public.staff_leave where id = p_id for update;
  if not found or l.staff_id not in (select private.my_staff()) then raise exception 'not_found'; end if;
  perform private.need(l.school_id);
  if not (l.status = 'pending' or (l.status = 'approved' and l.starts > current_date)) then raise exception 'too_late'; end if;
  update public.staff_leave set status = 'cancelled' where id = p_id;
end $$;

-- Your own leave in this school: your yearly allowance and your last 100 requests.
create or replace function public.my_leave(p_school uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
declare st public.staff;
begin
  perform private.need(p_school);
  select * into st from public.staff where school_id = p_school and user_id = (select auth.uid());
  if not found then return json_build_object('staff', null, 'rows', '[]'::json); end if;
  return json_build_object(
    'staff', json_build_object('id', st.id, 'name', st.name, 'leave_days', st.leave_days),
    'rows', coalesce((select json_agg(x) from (select * from public.staff_leave where staff_id = st.id
                                               order by starts desc limit 100) x), '[]'::json));
end $$;

-- ───────────────────────────── Functions for people with no staff login ─────────────────────────────

create or replace function public.school_public(p_code text)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('name', s.name, 'code', s.code, 'kind', s.kind, 'theme', s.theme, 'logo', s.logo,
    'motto', s.motto, 'admissions_on', s.admissions_on, 'portal_on', s.portal_on,
    'levels', (select coalesce(json_agg(c.name order by c.position, c.name), '[]'::json)
               from public.classes c join public.years y on y.id = c.year_id and y.is_current where c.school_id = s.id))
  from public.schools s where s.code = lower(btrim(p_code));
$$;

create or replace function public.submit_application(p_code text, p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare s public.schools; r text := private.short_code(8);
begin
  select * into s from public.schools where code = lower(btrim(p_code));
  if not found or not s.admissions_on then raise exception 'closed'; end if;
  -- A simple brake so nobody can flood a school with fake applications.
  if (select count(*) from public.applications where school_id = s.id and created_at > now() - interval '1 day') >= 500 then
    raise exception 'busy';
  end if;
  if char_length(btrim(coalesce(p ->> 'name', ''))) < 2 then raise exception 'name_needed'; end if;
  insert into public.applications (school_id, ref, name, gender, dob, applying_for, guardian, guardian_phone, phone, address, prev_school, note)
  values (s.id, r, btrim(p ->> 'name'), nullif(p ->> 'gender', ''), nullif(p ->> 'dob', '')::date, nullif(p ->> 'applying_for', ''),
          nullif(p ->> 'guardian', ''), nullif(p ->> 'guardian_phone', ''), nullif(p ->> 'phone', ''), nullif(p ->> 'address', ''),
          nullif(p ->> 'prev_school', ''), nullif(p ->> 'note', ''));
  return r;
end $$;

create or replace function public.application_status(p_code text, p_ref text)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('name', a.name, 'status', a.status, 'applied', a.created_at::date)
  from public.applications a join public.schools s on s.id = a.school_id
  where s.code = lower(btrim(p_code)) and a.ref = upper(btrim(p_ref));
$$;

create or replace function public.verify_document(p_code text)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('school', s.name, 'type', d.type, 'title', d.title, 'person', d.person,
    'serial', d.serial, 'issued', d.issued_at::date, 'revoked', d.revoked)
  from public.documents d join public.schools s on s.id = d.school_id
  where d.code = upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'));
$$;

-- School-wide brake on portal sign-ins. Student numbers are easy to guess, so trying one or two PINs on
-- every student would slip past the per-student lock. More than 50 wrong tries in 15 minutes across one
-- school pauses that school's portal sign-ins until the 15 minutes are up. Families already signed in stay in.
-- No grants: only portal_login (security definer) touches it.
create table if not exists private.portal_throttle (
  school_id uuid primary key references public.schools on delete cascade,
  fails int not null default 0,
  window_start timestamptz not null default now()
);

-- Count one wrong portal try against a school (a fresh 15-minute window once the old one is over).
create or replace function private.portal_fail(p_school uuid)
returns void language sql security definer set search_path = '' as $$
  insert into private.portal_throttle as t (school_id, fails, window_start)
  select p_school, 1, now() where p_school is not null
  on conflict (school_id) do update set
    fails = case when t.window_start > now() - interval '15 minutes' then t.fails + 1 else 1 end,
    window_start = case when t.window_start > now() - interval '15 minutes' then t.window_start else now() end;
$$;

-- Portal sign-in: school code + student number + PIN. Five wrong PINs lock the student out for 15 minutes.
-- Returns a session key, or nothing when the details are wrong (the same answer for every kind of wrong).
create or replace function public.portal_login(p_code text, p_no text, p_pin text)
returns text language plpgsql security definer set search_path = '' as $$
declare a public.portal_access; tok text; sid uuid;
begin
  select id into sid from public.schools where code = lower(btrim(p_code)) and portal_on;
  if sid is not null and exists (select 1 from private.portal_throttle
      where school_id = sid and fails >= 50 and window_start > now() - interval '15 minutes') then
    perform extensions.crypt(coalesce(p_pin, ''), extensions.gen_salt('bf', 8));
    return null;
  end if;
  select pa.* into a from public.portal_access pa
    join public.students st on st.id = pa.student_id
    join public.schools s on s.id = st.school_id
  where s.code = lower(btrim(p_code)) and s.portal_on and upper(st.student_no) = upper(btrim(p_no))
  for update of pa;
  if not found then
    perform extensions.crypt(coalesce(p_pin, ''), extensions.gen_salt('bf', 8));  -- spend the same time either way
    perform private.portal_fail(sid);
    return null;
  end if;
  if a.locked_until is not null and a.locked_until > now() then return null; end if;
  if a.pin_hash <> extensions.crypt(coalesce(p_pin, ''), a.pin_hash) then
    perform private.portal_fail(sid);
    update public.portal_access set fails = case when fails >= 4 then 0 else fails + 1 end,
      locked_until = case when fails >= 4 then now() + interval '15 minutes' end
    where student_id = a.student_id;
    return null;
  end if;
  update public.portal_access set fails = 0, locked_until = null where student_id = a.student_id;
  delete from public.portal_sessions where expires_at < now();
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.portal_sessions (token_hash, student_id) values (encode(sha256(tok::bytea), 'hex'), a.student_id);
  return tok;
end $$;

create or replace function private.portal_student(p_token text)
returns uuid language sql stable security definer set search_path = '' as $$
  select student_id from public.portal_sessions
  where token_hash = encode(sha256(coalesce(p_token, '')::bytea), 'hex') and expires_at > now();
$$;

create or replace function public.portal_logout(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from public.portal_sessions where token_hash = encode(sha256(coalesce(p_token, '')::bytea), 'hex');
$$;

-- Everything the student / parent portal shows, in one trip (good for slow connections). Read only.
create or replace function public.portal_data(p_token text)
returns json language plpgsql stable security definer set search_path = '' as $$
declare st public.students; s public.schools; y uuid;
begin
  select * into st from public.students where id = private.portal_student(p_token);
  if not found then return null; end if;
  select * into s from public.schools where id = st.school_id;
  if not s.portal_on then return null; end if;
  select year_id into y from public.classes where id = st.class_id;
  return json_build_object(
    'school', json_build_object('name', s.name, 'code', s.code, 'kind', s.kind, 'theme', s.theme, 'logo', s.logo,
      'motto', s.motto, 'pass_mark', s.pass_mark, 'currency', s.currency),
    'student', json_build_object('id', st.id, 'name', st.name, 'no', st.student_no, 'gender', st.gender, 'dob', st.dob,
      'guardian', st.guardian, 'status', st.status),
    'class', (select json_build_object('id', c.id, 'name', c.name, 'year', yr.name)
              from public.classes c join public.years yr on yr.id = c.year_id where c.id = st.class_id),
    'subjects', (select coalesce(json_agg(json_build_object('id', su.id, 'name', su.name, 'credits', su.credits,
        'teacher', (select m.name from public.members m where m.school_id = su.school_id and m.user_id = su.teacher_id),
        'registered', exists (select 1 from public.course_regs r where r.student_id = st.id and r.subject_id = su.id))
        order by su.position, su.name), '[]'::json)
      from public.subjects su where su.class_id = st.class_id),
    'scores', (select coalesce(json_agg(json_build_object('sub', sc.subject_id, 'per', sc.period, 'v', sc.score)), '[]'::json)
      from public.scores sc join public.subjects su on su.id = sc.subject_id
      where sc.student_id = st.id and su.class_id = st.class_id),
    'attendance', (select json_build_object(
        'p', count(*) filter (where status = 'p'), 'a', count(*) filter (where status = 'a'),
        'l', count(*) filter (where status = 'l'), 'e', count(*) filter (where status = 'e'),
        'missed', coalesce(json_agg(json_build_object('day', day, 'status', status) order by day desc)
                           filter (where status in ('a', 'l')), '[]'::json))
      from public.attendance where student_id = st.id and class_id = st.class_id),
    'fees', json_build_object(
      'items', (select coalesce(json_agg(json_build_object('name', f.name, 'amount', f.amount) order by f.name), '[]'::json)
        from public.fee_items f where f.school_id = s.id and f.year_id = y and (f.class_id is null or f.class_id = st.class_id)),
      'adjustments', (select coalesce(json_agg(json_build_object('name', a.reason, 'amount', a.amount)), '[]'::json)
        from public.fee_adjustments a where a.student_id = st.id and a.year_id = y),
      'payments', (select coalesce(json_agg(json_build_object('amount', p.amount, 'day', p.paid_on, 'receipt', p.receipt_no,
          'method', p.method) order by p.paid_on desc), '[]'::json)
        from public.payments p where p.student_id = st.id and p.year_id = y and not p.voided)),
    'notices', (select coalesce(json_agg(json_build_object('title', n.title, 'body', n.body, 'day', n.created_at::date)
        order by n.created_at desc), '[]'::json)
      from (select * from public.announcements where school_id = s.id and audience in ('all', 'students')
            order by created_at desc limit 20) n),
    'timetable', (select coalesce(json_agg(json_build_object('dow', t.dow, 'starts', to_char(t.starts, 'HH24:MI'),
        'ends', to_char(t.ends, 'HH24:MI'),
        'what', coalesce((select su.name from public.subjects su where su.id = t.subject_id), t.label)) order by t.dow, t.starts), '[]'::json)
      from public.timetable t where t.class_id = st.class_id),
    'documents', (select coalesce(json_agg(json_build_object('title', d.title, 'code', d.code, 'day', d.issued_at::date)
        order by d.issued_at desc), '[]'::json)
      from public.documents d where d.student_id = st.id and not d.revoked));
end $$;

-- University: a student signs up for, or drops, a course offered to their programme.
create or replace function public.portal_register(p_token text, p_subject uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare st public.students;
begin
  select * into st from public.students where id = private.portal_student(p_token);
  if not found then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from public.schools where id = st.school_id and kind = 'university' and portal_on) then raise exception 'not_allowed'; end if;
  if not exists (select 1 from public.subjects where id = p_subject and class_id = st.class_id) then raise exception 'not_found'; end if;
  if p_on then
    insert into public.course_regs (school_id, student_id, subject_id) values (st.school_id, st.id, p_subject) on conflict do nothing;
  else
    if exists (select 1 from public.scores where student_id = st.id and subject_id = p_subject) then raise exception 'has_grades'; end if;
    delete from public.course_regs where student_id = st.id and subject_id = p_subject;
  end if;
end $$;

-- Who may call what.
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.create_school(text, text, text, text), public.make_join_code(uuid, text, text, text, text), public.join_school(text),
  public.save_my_profile(uuid, jsonb), public.start_class(uuid, text, text, text[]), public.add_names(uuid, text[]), public.usual_boxes(uuid, int),
  public.new_year(uuid, text, boolean), public.accept_application(uuid, uuid), public.fee_balances(uuid, uuid),
  public.school_stats(uuid), public.set_portal_pin(uuid), public.apply_starter(uuid, jsonb),
  public.request_leave(uuid, jsonb), public.cancel_leave(uuid), public.my_leave(uuid)
  to authenticated;
grant execute on function
  public.school_public(text), public.submit_application(text, jsonb), public.application_status(text, text),
  public.verify_document(text), public.portal_login(text, text, text), public.portal_logout(text),
  public.portal_data(text), public.portal_register(text, uuid, boolean)
  to anon, authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.join_with_code(text, uuid) to service_role;
  end if;
end $$;

-- Helpers in the private schema: only the ones used inside row rules are callable; everything else
-- (portal sessions, the sign-in brake) runs only from inside the functions above. Done last so it
-- also covers helpers created further down on a first run.
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.mine(text[]), private.can_grade(uuid, uuid), private.file_ok(uuid, uuid, text),
  private.file_uploaded(text), private.file_linked(text), private.my_staff() to authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
