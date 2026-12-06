import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  Award,
  Bell,
  CalendarClock,
  CheckCircle2,
  Download,
  FileCode2,
  PlayCircle,
  UserCheck,
} from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { createClient } from '@/lib/supabase/server';

export default async function StudentDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/auth/login');

  const [{ data: exams }, { data: sessions }, { data: results }, { data: certificates }, { data: notifications }, { data: releases }] =
    await Promise.all([
      supabase.from('exams').select('*').order('starts_at', { ascending: true }),
      supabase.from('exam_sessions').select('*').eq('user_id', user.id),
      supabase.from('results').select('*, exams(title)').eq('user_id', user.id).eq('status', 'published'),
      supabase.from('certificates').select('*, exams(title)').eq('user_id', user.id),
      supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(5),
      supabase.from('application_releases').select('*').eq('is_latest', true),
    ]);

  const releaseDownloads = await Promise.all(
    [
      { platform: 'windows', label: 'Windows (.exe)' },
      { platform: 'macos', label: 'macOS (.dmg)' },
      { platform: 'linux', label: 'Linux (.AppImage)' },
    ].map(async (item) => {
      const rel = (releases ?? []).find((r) => r.platform === item.platform);
      if (!rel) return { ...item, url: null as string | null, version: null as string | null };
      if (rel.storage_path.startsWith('http')) {
        return { ...item, url: rel.storage_path, version: rel.version };
      }
      const { data: signed } = await supabase.storage
        .from('application-assets')
        .createSignedUrl(rel.storage_path, 3600);
      return { ...item, url: signed?.signedUrl ?? null, version: rel.version };
    }),
  );

  const now = new Date();
  const sessionByExam = new Map((sessions ?? []).map((s) => [s.exam_id, s]));
  const availableExams = (exams ?? []).filter(
    (e) => new Date(e.starts_at) <= now && new Date(e.ends_at) >= now,
  );
  const upcomingExams = (exams ?? []).filter((e) => new Date(e.starts_at) > now);
  const completedSessions = (sessions ?? []).filter(
    (s) => s.status === 'submitted' || s.status === 'auto_submitted',
  );

  const navItems = [
    { label: 'Overview', href: '/dashboard/student', icon: <UserCheck className="h-4 w-4" /> },
    { label: 'Available Exams', href: '#available', icon: <PlayCircle className="h-4 w-4" /> },
    { label: 'Results & Certificates', href: '#results', icon: <Award className="h-4 w-4" /> },
    { label: 'Desktop App', href: '#desktop-download', icon: <Download className="h-4 w-4" /> },
  ];

  return (
    <DashboardShell
      title="Student / Candidate Dashboard"
      roleLabel="Candidate"
      userEmail={user.email ?? ''}
      navItems={navItems}
    >
      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Available Now', value: availableExams.length, icon: <PlayCircle className="h-5 w-5 text-blue-600" /> },
          { label: 'Upcoming Exams', value: upcomingExams.length, icon: <CalendarClock className="h-5 w-5 text-indigo-600" /> },
          { label: 'Completed', value: completedSessions.length, icon: <CheckCircle2 className="h-5 w-5 text-emerald-600" /> },
          { label: 'Certificates', value: (certificates ?? []).length, icon: <Award className="h-5 w-5 text-amber-500" /> },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">{stat.label}</span>
              {stat.icon}
            </div>
            <div className="mt-2 text-2xl font-bold">{stat.value}</div>
          </div>
        ))}
      </div>

      {/* Available & Upcoming Exams */}
      <section id="available" className="mt-8 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
        <h2 className="text-base font-semibold">Assigned Examinations</h2>
        <p className="mt-1 text-sm text-slate-500">
          Launch active assessments in the coding environment or review upcoming schedules.
        </p>

        <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
          {(exams ?? []).length === 0 ? (
            <p className="py-6 text-sm text-slate-500">No examinations are currently assigned to your account or batches.</p>
          ) : (
            (exams ?? []).map((exam) => {
              const sess = sessionByExam.get(exam.id);
              const isOpen = new Date(exam.starts_at) <= now && new Date(exam.ends_at) >= now;
              return (
                <div key={exam.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <FileCode2 className="h-4 w-4 text-blue-600" />
                      <span className="font-semibold">{exam.title}</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-900">
                        {exam.duration_minutes} mins • {exam.total_marks} marks
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Window: {new Date(exam.starts_at).toLocaleString()} — {new Date(exam.ends_at).toLocaleString()}
                    </div>
                  </div>
                  <div>
                    {sess?.status === 'submitted' || sess?.status === 'auto_submitted' ? (
                      <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                        Submitted
                      </span>
                    ) : isOpen ? (
                      <Link
                        href={`/exam/${exam.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        {sess ? 'Resume Exam' : 'Start Exam'}
                      </Link>
                    ) : (
                      <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                        Scheduled
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Results & Certificates + Notifications */}
      <div id="results" className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
          <h2 className="text-base font-semibold">Published Results &amp; Certificates</h2>
          <div className="mt-4 space-y-3">
            {(results ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No published results yet.</p>
            ) : (
              (results ?? []).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3.5 dark:border-slate-800"
                >
                  <div>
                    <div className="text-sm font-semibold">
                      {(r.exams as { title?: string } | null)?.title ?? 'Examination'}
                    </div>
                    <div className="text-xs text-slate-500">
                      Score: {r.total_score}/{r.max_score} ({r.percentage}%) {r.rank ? `• Rank #${r.rank}` : ''}
                    </div>
                  </div>
                  <span className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    Published
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-semibold">Notifications</h2>
          </div>
          <div className="mt-4 space-y-3">
            {(notifications ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">You are all caught up.</p>
            ) : (
              (notifications ?? []).map((n) => (
                <div key={n.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <div className="text-sm font-medium">{n.title}</div>
                  <div className="mt-0.5 text-xs text-slate-500">{n.body}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Desktop App Download */}
      <section
        id="desktop-download"
        className="mt-8 rounded-xl border border-blue-200 bg-blue-50/50 p-6 dark:border-blue-900/50 dark:bg-blue-950/20"
      >
        <h2 className="text-base font-semibold">BIGOLABS RANKR Desktop Examination Client</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Required for proctored examinations. Supports Windows, macOS, and Linux with automated
          camera, microphone, and connectivity verification.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          {releaseDownloads.map((item) =>
            item.url ? (
              <a
                key={item.platform}
                href={item.url}
                download
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
              >
                <Download className="h-3.5 w-3.5" />
                {item.label} {item.version ? `v${item.version}` : ''}
              </a>
            ) : (
              <span
                key={item.platform}
                title="Installer not yet uploaded to application-assets"
                className="inline-flex cursor-not-allowed items-center gap-2 rounded-lg border border-slate-300 bg-white/70 px-4 py-2 text-xs font-medium text-slate-400 dark:border-slate-700 dark:bg-slate-900/70"
              >
                <Download className="h-3.5 w-3.5" />
                {item.label} (Not uploaded yet)
              </span>
            ),
          )}
        </div>
      </section>
    </DashboardShell>
  );
}
