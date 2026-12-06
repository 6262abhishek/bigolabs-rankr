import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowRight,
  Award,
  Bell,
  CalendarClock,
  CheckCircle2,
  Download,
  FileCode2,
  Monitor,
  PlayCircle,
  UserCheck,
} from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { StatCard } from '@/components/StatCard';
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
      title="Candidate Workspace"
      roleLabel="Candidate"
      userEmail={user.email ?? ''}
      navItems={navItems}
    >
      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Available Now"
          value={availableExams.length}
          hint="Ready to attend"
          tone="blue"
          icon={<PlayCircle className="h-5 w-5" />}
        />
        <StatCard
          label="Upcoming Exams"
          value={upcomingExams.length}
          hint="Scheduled windows"
          tone="indigo"
          icon={<CalendarClock className="h-5 w-5" />}
        />
        <StatCard
          label="Completed"
          value={completedSessions.length}
          hint="Submitted attempts"
          tone="emerald"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          label="Certificates"
          value={(certificates ?? []).length}
          hint="Verified credentials"
          tone="amber"
          icon={<Award className="h-5 w-5" />}
        />
      </div>

      {/* Assigned Examinations */}
      <section
        id="available"
        className="mt-8 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold tracking-tight">Assigned Examinations</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Launch active coding assessments in the Monaco workspace or review upcoming schedules.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {(exams ?? []).length} Total
          </span>
        </div>

        <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          {(exams ?? []).length === 0 ? (
            <div className="py-10 text-center">
              <FileCode2 className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-700" />
              <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-400">
                No examinations are currently assigned to your account or batches.
              </p>
            </div>
          ) : (
            (exams ?? []).map((exam) => {
              const sess = sessionByExam.get(exam.id);
              const isOpen = new Date(exam.starts_at) <= now && new Date(exam.ends_at) >= now;
              return (
                <div
                  key={exam.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-4 transition hover:bg-slate-50/60 dark:hover:bg-slate-800/30 rounded-xl px-2 -mx-2"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                      <FileCode2 className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {exam.title}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {exam.duration_minutes} mins • {exam.total_marks} marks
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Window: {new Date(exam.starts_at).toLocaleString()} —{' '}
                        {new Date(exam.ends_at).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <div>
                    {sess?.status === 'submitted' || sess?.status === 'auto_submitted' ? (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-900">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Submitted
                      </span>
                    ) : isOpen ? (
                      <Link
                        href={`/exam/${exam.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700"
                      >
                        {sess ? 'Resume Exam' : 'Start Exam'}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      <span className="rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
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

      {/* Results & Notifications */}
      <div id="results" className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <Award className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-bold tracking-tight">Published Results &amp; Certificates</h2>
          </div>
          <div className="mt-4 space-y-3">
            {(results ?? []).length === 0 ? (
              <p className="py-4 text-sm text-slate-500">No published results yet.</p>
            ) : (
              (results ?? []).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div>
                    <div className="text-sm font-semibold">
                      {(r.exams as { title?: string } | null)?.title ?? 'Examination'}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      Score: {r.total_score}/{r.max_score} ({r.percentage}%)
                      {r.rank ? ` • Rank #${r.rank}` : ''}
                    </div>
                  </div>
                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:ring-blue-800">
                    Published
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <Bell className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-bold tracking-tight">Notifications</h2>
          </div>
          <div className="mt-4 space-y-3">
            {(notifications ?? []).length === 0 ? (
              <p className="py-4 text-sm text-slate-500">You are all caught up.</p>
            ) : (
              (notifications ?? []).map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="text-sm font-semibold">{n.title}</div>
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
        className="mt-8 rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/60 p-6 shadow-xs dark:border-blue-900/50 dark:from-blue-950/30 dark:via-slate-900 dark:to-indigo-950/20"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-600/25">
              <Monitor className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">
                BIGOLABS RANKR Desktop Examination Client
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                Required for proctored examinations. Supports Windows, macOS, and Linux with
                automated camera, microphone, and connectivity verification.
              </p>
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          {releaseDownloads.map((item) =>
            item.url ? (
              <a
                key={item.platform}
                href={item.url}
                download
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700"
              >
                <Download className="h-3.5 w-3.5" />
                {item.label} {item.version ? `v${item.version}` : ''}
              </a>
            ) : (
              <span
                key={item.platform}
                title="Installer not yet uploaded to application-assets"
                className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl border border-slate-300 bg-white/80 px-4 py-2.5 text-xs font-medium text-slate-400 dark:border-slate-700 dark:bg-slate-900/70"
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
