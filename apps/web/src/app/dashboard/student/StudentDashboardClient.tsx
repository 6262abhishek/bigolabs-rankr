'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  Download,
  FileCode2,
  GraduationCap,
  History,
  LayoutDashboard,
  Monitor,
  PlayCircle,
  Printer,
  User,
} from 'lucide-react';
import type { Database } from '@bigolabs/shared';
import { DashboardShell, type NavItem } from '@/components/DashboardShell';
import { ProfileSettingsCard } from '@/components/ProfileSettingsCard';
import { StatCard } from '@/components/StatCard';
import { apiDownload } from '@/lib/api';
import { createClient } from '@/lib/supabase/client';

type Exam = Database['public']['Tables']['exams']['Row'];
type Session = Database['public']['Tables']['exam_sessions']['Row'];
type Result = Database['public']['Tables']['results']['Row'] & { exams: { title?: string } | null };
type Certificate = Database['public']['Tables']['certificates']['Row'] & { exams: { title?: string } | null };
type Notification = Database['public']['Tables']['notifications']['Row'];
type StudentProfile = Database['public']['Tables']['student_profiles']['Row'];

interface StudentBatch {
  id: string;
  name: string;
  code: string;
  role: string;
  institutionName: string | null;
  courseDegree: string | null;
  department: string | null;
  branch: string | null;
  semesterYear: string | null;
  academicSession: string | null;
  startsOn: string | null;
  endsOn: string | null;
}

interface ReleaseDownload {
  platform: string;
  label: string;
  url: string | null;
  version: string | null;
}

const VALID_TABS = [
  'overview',
  'my-exams',
  'upcoming',
  'my-batch',
  'history',
  'results',
  'certificates',
  'notifications',
  'profile',
  'desktop-app',
];

export function StudentDashboardClient({
  userId,
  userEmail,
  fullName,
  phone,
  avatarUrl,
  studentProfile,
  organizations,
  batches,
  devices,
  submissionCount,
  exams,
  sessions,
  results,
  certificates,
  notifications: initialNotifications,
  releaseDownloads,
}: {
  userId: string;
  userEmail: string;
  fullName: string;
  phone: string;
  avatarUrl: string | null;
  studentProfile: StudentProfile | null;
  organizations: Array<{ name: string; orgType: string }>;
  batches: StudentBatch[];
  devices: Array<{ id: string; osPlatform: string; osVersion: string; appVersion: string; lastVerifiedAt: string }>;
  submissionCount: number;
  exams: Exam[];
  sessions: Session[];
  results: Result[];
  certificates: Certificate[];
  notifications: Notification[];
  releaseDownloads: ReleaseDownload[];
}) {
  const [activeSection, setActiveSection] = useState('overview');
  const [notifications, setNotifications] = useState(initialNotifications);
  const [selectedCert, setSelectedCert] = useState<Certificate | null>(null);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t && VALID_TABS.includes(t)) setActiveSection(t);
  }, []);

  const now = new Date();
  const sessionByExam = new Map(sessions.map((s) => [s.exam_id, s]));
  const availableExams = exams.filter((e) => new Date(e.starts_at) <= now && new Date(e.ends_at) >= now);
  const upcomingExams = exams.filter((e) => new Date(e.starts_at) > now);
  const completedSessions = sessions.filter((s) => s.status === 'submitted' || s.status === 'auto_submitted');

  const avgPercentage =
    results.length > 0
      ? `${(results.reduce((acc, r) => acc + Number(r.percentage), 0) / results.length).toFixed(1)}%`
      : '—';

  const markNotificationRead = async (id: string) => {
    const supabase = createClient();
    await supabase.from('notifications').update({ is_read: true }).eq('id', id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'my-exams', label: 'My Examinations', icon: <PlayCircle className="h-4 w-4" />, badge: availableExams.length },
    { id: 'upcoming', label: 'Upcoming Exams', icon: <CalendarClock className="h-4 w-4" />, badge: upcomingExams.length },
    { id: 'my-batch', label: 'My Batch', icon: <GraduationCap className="h-4 w-4" />, badge: batches.length },
    { id: 'history', label: 'Exam History', icon: <History className="h-4 w-4" />, badge: completedSessions.length },
    { id: 'results', label: 'Results', icon: <Award className="h-4 w-4" />, badge: results.length },
    { id: 'certificates', label: 'Certificates', icon: <CheckCircle2 className="h-4 w-4" />, badge: certificates.length },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" />, badge: notifications.filter((n) => !n.is_read).length },
    { id: 'profile', label: 'Profile', icon: <User className="h-4 w-4" /> },
    { id: 'desktop-app', label: 'Download Desktop App', icon: <Download className="h-4 w-4" /> },
  ];

  const renderExamCard = (exam: Exam) => {
    const sess = sessionByExam.get(exam.id);
    const isOpen = new Date(exam.starts_at) <= now && new Date(exam.ends_at) >= now;
    return (
      <div key={exam.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
            <FileCode2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{exam.title}</span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {exam.duration_minutes} mins • {exam.total_marks} marks
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Window: {new Date(exam.starts_at).toLocaleString()} — {new Date(exam.ends_at).toLocaleString()}
            </div>
          </div>
        </div>
        <div>
          {sess?.status === 'submitted' || sess?.status === 'auto_submitted' ? (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" /> Submitted
            </span>
          ) : isOpen ? (
            <Link href={`/exam/${exam.id}`} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
              {sess ? 'Resume Exam' : 'Start Exam'} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <span className="rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">Scheduled</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <DashboardShell
      title="Candidate Workspace"
      roleLabel="Candidate"
      userEmail={userEmail}
      navItems={navItems}
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      notificationCount={notifications.filter((n) => !n.is_read).length}
      onNotificationClick={() => setActiveSection('notifications')}
      onProfileClick={() => setActiveSection('profile')}
    >
      {activeSection === 'overview' && (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Available Now" value={availableExams.length} hint="Ready to attend" tone="blue" icon={<PlayCircle className="h-5 w-5" />} />
            <StatCard label="Upcoming Exams" value={upcomingExams.length} hint="Scheduled windows" tone="indigo" icon={<CalendarClock className="h-5 w-5" />} />
            <StatCard label="Completed" value={completedSessions.length} hint="Submitted attempts" tone="emerald" icon={<CheckCircle2 className="h-5 w-5" />} />
            <StatCard label="Certificates" value={certificates.length} hint={`Avg Score: ${avgPercentage}`} tone="amber" icon={<Award className="h-5 w-5" />} />
          </div>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="text-base font-bold">Active Examinations</h2>
              <button type="button" onClick={() => setActiveSection('my-exams')} className="text-xs font-semibold text-blue-600 hover:underline">View All</button>
            </div>
            <div className="mt-4 space-y-3">
              {availableExams.length === 0 ? <p className="text-sm text-slate-500">No active examinations right now.</p> : availableExams.map(renderExamCard)}
            </div>
          </section>
        </div>
      )}

      {activeSection === 'my-exams' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">My Examinations ({exams.length})</h2>
          <div className="mt-4 space-y-3">
            {exams.length === 0 ? <p className="text-sm text-slate-500">No examinations assigned yet.</p> : exams.map(renderExamCard)}
          </div>
        </section>
      )}

      {activeSection === 'upcoming' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Upcoming Examinations ({upcomingExams.length})</h2>
          <div className="mt-4 space-y-3">
            {upcomingExams.length === 0 ? <p className="text-sm text-slate-500">No upcoming scheduled examinations.</p> : upcomingExams.map(renderExamCard)}
          </div>
        </section>
      )}

      {activeSection === 'my-batch' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">My Enrolled Batches ({batches.length})</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {batches.length === 0 ? (
              <p className="text-sm text-slate-500">You have not been assigned to a batch yet.</p>
            ) : (
              batches.map((b) => (
                <div key={b.id} className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{b.name}</span>
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{b.code}</span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-500">
                    <div>Institution: <strong className="text-slate-700 dark:text-slate-300">{b.institutionName || '—'}</strong></div>
                    <div>Course: <strong className="text-slate-700 dark:text-slate-300">{b.courseDegree || '—'}</strong></div>
                    <div>Branch: <strong className="text-slate-700 dark:text-slate-300">{b.branch || '—'}</strong></div>
                    <div>Semester: <strong className="text-slate-700 dark:text-slate-300">{b.semesterYear || '—'}</strong></div>
                    <div>Session: <strong className="text-slate-700 dark:text-slate-300">{b.academicSession || '—'}</strong></div>
                    <div>Dates: <strong className="text-slate-700 dark:text-slate-300">{b.startsOn ? `${b.startsOn} → ${b.endsOn ?? ''}` : '—'}</strong></div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {activeSection === 'history' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Examination History ({completedSessions.length})</h2>
          <div className="mt-4 space-y-3">
            {completedSessions.length === 0 ? <p className="text-sm text-slate-500">No completed examination attempts yet.</p> : completedSessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-xl border border-slate-200/80 p-4 text-sm dark:border-slate-800">
                <div>
                  <div className="font-semibold">Session {s.id.slice(0, 8)}</div>
                  <div className="text-xs text-slate-500">Submitted: {s.submitted_at ? new Date(s.submitted_at).toLocaleString() : '—'}</div>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{s.status}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'results' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Published Results ({results.length})</h2>
          <div className="mt-4 space-y-3">
            {results.length === 0 ? <p className="text-sm text-slate-500">No published results yet.</p> : results.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                <div>
                  <div className="font-semibold">{r.exams?.title ?? 'Examination'}</div>
                  <div className="text-xs text-slate-500">Score: {r.total_score}/{r.max_score} ({r.percentage}%) {r.rank ? `• Rank #${r.rank}` : ''}</div>
                </div>
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">Published</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'certificates' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Verified Certificates ({certificates.length})</h2>
          <div className="mt-4 space-y-3">
            {certificates.length === 0 ? <p className="text-sm text-slate-500">No certificates issued yet. Score 50% or higher on published exams to earn one.</p> : certificates.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                <div>
                  <div className="font-semibold">{c.exams?.title ?? 'Certificate'}</div>
                  <div className="font-mono text-xs text-slate-500">Code: {c.certificate_code} • Issued: {new Date(c.issued_at).toLocaleDateString()}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCert(c)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <Award className="h-3.5 w-3.5" /> View
                  </button>
                  <button
                    type="button"
                    onClick={() => apiDownload(`/certificates/${c.id}/pdf`, `${c.certificate_code}.pdf`)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Download className="h-3.5 w-3.5" /> Download PDF
                  </button>
                  <Link
                    href={`/verify/${c.certificate_code}`}
                    target="_blank"
                    className="rounded-xl border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50 dark:border-blue-900 dark:text-blue-300"
                  >
                    Verify
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'notifications' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Notifications ({notifications.length})</h2>
          <div className="mt-4 space-y-3">
            {notifications.length === 0 ? <p className="text-sm text-slate-500">You are all caught up.</p> : notifications.map((n) => (
              <div key={n.id} className={`flex items-start justify-between gap-3 rounded-xl border p-4 ${n.is_read ? 'border-slate-200/80 dark:border-slate-800' : 'border-blue-200 bg-blue-50/40 dark:border-blue-900/60 dark:bg-blue-950/20'}`}>
                <div>
                  <div className="font-semibold text-sm">{n.title}</div>
                  <div className="mt-0.5 text-xs text-slate-500">{n.body}</div>
                </div>
                {!n.is_read && (
                  <button type="button" onClick={() => markNotificationRead(n.id)} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300">
                    <Check className="h-3 w-3" /> Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'profile' && (
        <div className="space-y-6">
          <ProfileSettingsCard
            userId={userId}
            email={userEmail}
            roleLabel="Student / Candidate"
            initialFullName={fullName}
            initialPhone={phone}
            initialAvatarUrl={avatarUrl}
            organizations={organizations}
            batches={batches}
            devices={devices}
            stats={[
              { label: 'Assigned Exams', value: exams.length },
              { label: 'Completed Attempts', value: completedSessions.length },
              { label: 'Code Submissions', value: submissionCount },
              { label: 'Average Score', value: avgPercentage },
              { label: 'Certificates Earned', value: certificates.length },
            ]}
          />
          {studentProfile && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <h3 className="text-base font-bold">Academic Information</h3>
              <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div><div className="text-xs text-slate-500">Roll Number</div><div className="font-medium">{studentProfile.roll_number || '—'}</div></div>
                <div><div className="text-xs text-slate-500">Registration Number</div><div className="font-medium">{studentProfile.registration_number || '—'}</div></div>
                <div><div className="text-xs text-slate-500">School / College</div><div className="font-medium">{studentProfile.institution_name || '—'}</div></div>
                <div><div className="text-xs text-slate-500">University</div><div className="font-medium">{studentProfile.university_name || '—'}</div></div>
                <div><div className="text-xs text-slate-500">Course / Degree</div><div className="font-medium">{studentProfile.course_degree || '—'}</div></div>
                <div><div className="text-xs text-slate-500">Department</div><div className="font-medium">{studentProfile.department || '—'}</div></div>
                <div><div className="text-xs text-slate-500">Branch</div><div className="font-medium">{studentProfile.branch || '—'}</div></div>
                <div><div className="text-xs text-slate-500">Semester / Year</div><div className="font-medium">{studentProfile.semester_year || '—'}</div></div>
              </div>
            </section>
          )}
        </div>
      )}

      {activeSection === 'desktop-app' && (
        <section className="rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/60 p-6 shadow-xs dark:border-blue-900/50 dark:from-blue-950/30 dark:via-slate-900 dark:to-indigo-950/20">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-600/25">
              <Monitor className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">BIGOLABS RANKR Desktop Examination Client</h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                Required for proctored examinations. Supports Windows, macOS, and Linux with automated camera, microphone, and connectivity verification.
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            {releaseDownloads.map((item) =>
              item.url ? (
                <a key={item.platform} href={item.url} download className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                  <Download className="h-3.5 w-3.5" /> {item.label} {item.version ? `v${item.version}` : ''}
                </a>
              ) : (
                <span key={item.platform} className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl border border-slate-300 bg-white/80 px-4 py-2.5 text-xs font-medium text-slate-400 dark:border-slate-700 dark:bg-slate-900/70">
                  <Download className="h-3.5 w-3.5" /> {item.label} (Not uploaded yet)
                </span>
              ),
            )}
          </div>
        </section>
      )}

      {/* Printable Certificate Modal */}
      {selectedCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl border-4 border-blue-600 bg-white p-8 text-center text-slate-900 shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-[0.25em] text-blue-600">BIG-O Labs • BIGOLABS RANKR</div>
            <h3 className="mt-3 text-2xl font-extrabold tracking-tight">Certificate of Achievement</h3>
            <p className="mt-4 text-sm text-slate-600">This certifies that</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{fullName || userEmail}</p>
            <p className="mt-3 text-sm text-slate-600">has successfully completed the coding assessment</p>
            <p className="mt-1 text-lg font-semibold text-blue-700">{selectedCert.exams?.title ?? 'Coding Examination'}</p>
            <div className="mt-6 flex justify-center gap-8 border-t border-slate-200 pt-4 text-xs text-slate-500">
              <span>Certificate Code: <strong className="font-mono text-slate-800">{selectedCert.certificate_code}</strong></span>
              <span>Issued: <strong>{new Date(selectedCert.issued_at).toLocaleDateString()}</strong></span>
            </div>
            <div className="mt-6 flex justify-center gap-3 print:hidden">
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
                <Printer className="h-3.5 w-3.5" /> Print / Save PDF
              </button>
              <button type="button" onClick={() => setSelectedCert(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
