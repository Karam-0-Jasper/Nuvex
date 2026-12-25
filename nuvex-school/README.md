# Nuvex School

Run a whole school without paper. One app (and one database) serves any number of schools. Each school's data is walled off from every other school's by the database itself.

Works for **high schools** (Liberian report card: six marking periods + two semester exams) and **universities/colleges** (courses, credit hours, coursework/midterm/final, letter grades, GPA, course sign-up).

## What it does

| Area | What replaces the paper |
| --- | --- |
| Students | Full record per student: details, guardian, photo, status, notes. Student numbers are given automatically. Bulk add by pasting names. CSV export. Listed under their class; a class opens on its students with everything else about it (grades, timetable, papers, fees, attendance) in one place. |
| Classes / programmes | Classes per school year, subjects/courses with their teacher, class sponsor, weekly timetable, promotion (move a whole class). |
| Grades | Grade sheet per subject. Only that subject's teacher, the class sponsor, registrar or admin can type marks. Averages, red marks under the pass mark. Works offline. |
| Attendance | Present / absent / late / excused per day, one tap. Works offline. Totals as CSV. |
| Fees | Fee list per year (all classes or one class), scholarships and extra charges per student, payments (cash, mobile money, bank…), automatic receipt numbers, who-owes list. Payments can't be edited or deleted; an admin can cancel one, and the record stays. |
| Admissions | Public online application form, reference number to check status, accept → becomes a student. |
| Documents | Report card / grade report, transcript, ID card, certificate of enrollment, admission letter, transfer letter, testimonial, certificate of completion, fee statement, clearance form, class list, timetable, letter to parents with reply slip, receipts, payslips, portal PIN slip. Print one or a whole class at once, or "Save as PDF". |
| Fake-proof papers | Official documents get a serial number and a 12-letter check code. Anyone can type the code at `#/verify` to see if the paper is real, or cancelled. |
| Portal | Students and parents sign in with school code + student number + 6-digit PIN and see grades, fees, attendance, timetable, notices and their documents. University students sign up for courses here. Read-only otherwise. |
| Staff & payroll | Staff records (also people with no login), monthly payslips from each salary. |
| Staff leave | Anyone with a login asks for leave under More → My leave (type, dates, reason, who covers); the first request ties their login to their staff record (an untied record with exactly their name, or a new one; the admin can change the tie on the staff record). The admin approves or declines with a note, or records leave for someone without a login. Admin, registrar and bursar see who is away today and coming up, and year totals per person (download as CSV). School days are counted Monday to Friday by the database; two requests for the same person on the same day are refused. Optional annual allowance per person. |
| Library | Books, copies, who borrowed what, late returns. |
| Discipline | Conduct reports per student. Teachers see only their own reports. |
| Health | Blood group, allergies, conditions, emergency contact. Only admin, registrar and nurse can see it. |
| Exams | Exam periods with their papers (class, subject, day, time, room, invigilator). Rooms and seat counts; seats are handed out automatically with classes taking turns so neighbours sit different papers. Prints: full timetable for the staff room, one timetable per class, exam cards (photo, seat, papers, two per page, optionally only for students who have paid all fees), seating & attendance list per room. Downloads a WAEC candidate list (CSV) per class. |
| Home | The school drawn as a building. Its name stands on the roof under a sky that follows the time of day (dark mode is night), then one search box (students, staff, classes, sections, templates). Every class is a door with its number of students. Below, each part of the school (Students, Money, Admissions, Staff, Library, Papers) is a room with its own drawing and real numbers, showing only what your job may open. Notices are on a blackboard and templates come last. |
| Templates | Every printable template (report cards, transcripts, ID cards, letters, certificates, class lists, receipts, payslips, exam papers…) as a picture. Tap one and type right on the paper: the tapped spot comes in close, "next" moves on, and what is left empty prints as a blank for a pen (not saved to the records, no check code). Or have it filled in from the school's records. Every template has 15 designs and 15 colours; an admin can make a look the school's own for that paper, so receipts, payslips and exam papers printed elsewhere use it too. |
| Scanned files | Birth certificates, old report cards, transcripts, WAEC results, ID papers, medical papers (per student); contracts, CVs, diplomas (per staff member). Take a photo of each page or pick a PDF. Photos are shrunk on the phone (about 2000 pixels, a few hundred KB). Student files: admin and registrar; medical papers also the nurse; staff files: admin only. Teachers never see them. |
| Notices | Announcements for everyone, staff only, or students and parents. |
| Logins & roles | Admin, registrar, teacher, bursar, librarian, nurse. People join with a one-time 8-letter code. Audit log of changes to important records. |
| Looks | 1,000 themes (25 colours × 4 letter styles × 5 shapes × light/dark). The school's look also colours its printed documents. |

## Run it on your computer

```
cd nuvex-school
npm install
npm run dev
```

Without a database it shows a "not connected" page. Check that it builds with `npm run build`.

## Connecting the database (Supabase)

1. Create a Supabase project (or use an existing one: everything here lives in its own tables).
2. Open **SQL Editor**, paste all of `supabase/schema.sql`, run it. It is safe to run again after an update.
3. **Authentication → Providers → Email**: keep "Confirm email" on so nobody can sign up with someone else's address.
4. **Authentication → URL Configuration**: set the Site URL to your Vercel address (password-reset links go there).
5. **Storage** is set up by `schema.sql` too (a private bucket called `school-files`, 10 MB per file, pictures and PDFs only). Nothing to click.
6. In Vercel, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Project Settings → API). These two are public by design. **Never** put the `service_role` key in this app.

## Deploying (Vercel)

New project → import this repo → **Root Directory `nuvex-school`** → add the two environment variables → Deploy.

## How privacy is enforced

- Every table has Row Level Security. A signed-in person only reaches rows of schools they belong to, and only in the ways their role allows (see the table at the top of `schema.sql`).
- Rows can only point at rows of the same school (composite foreign keys), so one school can't attach its data to another school's students even by crafting requests.
- Numbers the school must be able to trust (student numbers, receipt numbers, document serials and check codes, who recorded a payment) are set by the database, not by the phone.
- People without a staff login never touch tables. They use a few narrow functions: `school_public`, `submit_application`, `application_status`, `verify_document`, `portal_login`, `portal_data`, `portal_register`, `portal_logout`.
- Staff ask for and take back their own leave only through `request_leave` / `cancel_leave` / `my_leave`; only the admin writes leave rows directly. Who asked, who decided and when, and the day count are set by the database.
- Scanned files sit in a private storage bucket. The phone gets a link that works for 10 minutes, and only if the database's rules say that person may see that file. Each school can use 1 GB by default (`files_quota_mb` on the school; only changeable in SQL, not by school admins). A student or staff member who still has files can't be deleted.
- Portal PINs are stored scrambled (bcrypt). Five wrong PINs lock a student for 15 minutes. More than 50 wrong tries across one school pause that school's new portal sign-ins for 15 minutes (families already signed in stay in). The flip side: someone hammering the sign-in page can keep a school's portal sign-ins paused; staff screens are not affected. A new PIN signs the family out everywhere.

## Limits to know

- Photos and logos are shrunk on the phone and stored in the database (a few KB each). Scanned files go to Supabase Storage, which costs money past the free/included amount: watch the total as schools join.
- Students, parents and applicants can't upload or see scanned files yet (staff only).
- Leave counts Monday to Friday only: public holidays (e.g. 26 July, Christmas) are still counted as leave days. Leave is not yet taken off payslips automatically (unpaid leave has to be entered as a deduction by hand).
- Printing uses the phone's own print / "Save as PDF". Layout was checked in Chrome; other browsers may break pages differently.
- Grading rules are fixed in `src/grades.js` (high school: 3 periods + exam ÷ 4; university: 30/30/40, A≥90 B≥80 C≥70 D≥60). Pass mark is set per school.
- No text messages or WhatsApp sending from the server. Sharing uses WhatsApp links on the phone.
