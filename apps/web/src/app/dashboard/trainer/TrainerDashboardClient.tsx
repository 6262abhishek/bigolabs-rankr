'use client';

import { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckSquare,
  Code2,
  Eye,
  GraduationCap,
  Layers,
  PlusCircle,
  Send,
  User,
} from 'lucide-react';
import type { Database } from '@bigolabs/shared';
import { DashboardShell, type NavItem } from '@/components/DashboardShell';
import { ProfileSettingsCard } from '@/components/ProfileSettingsCard';
import { StatCard } from '@/components/StatCard';
import { apiRequest } from '@/lib/api';
import { createClient } from '@/lib/supabase/client';

type Question = Database['public']['Tables']['questions']['Row'];
type Exam = Database['public']['Tables']['exams']['Row'];
type Batch = Database['public']['Tables']['batches']['Row'];
type ProctoringEvent = Database['public']['Tables']['proctoring_events']['Row'];

interface StudentRow {
  id: string;
  fullName: string;
  email: string;
  status: string;
}

interface SubmissionRow {
  id: string;
  language: string;
  submission_type: string;
  status: string;
  created_at: string;
  questions: { title?: string } | null;
  profiles: { full_name?: string; email?: string } | null;
}

interface ResultRow {
  id: string;
  total_score: number;
  max_score: number;
  percentage: number;
  rank: number | null;
  status: string;
  exams: { title?: string } | null;
  profiles: { full_name?: string; email?: string } | null;
}

interface PreviewResponse {
  examId: string;
  examTitle: string;
  totalMarks: number;
  resultsPublished: boolean;
  candidates: Array<{
    sessionId: string;
    userId: string;
    fullName: string;
    email: string;
    totalScore: number;
    maxScore: number;
    percentage: number;
    rank: number;
    status: string;
  }>;
}

const VALID_TABS = [
  'overview',
  'batches',
  'students',
  'question-bank',
  'create-exam',
  'scheduled-exams',
  'live-monitoring',
  'submissions',
  'results',
  'publish-results',
  'analytics',
  'profile',
];

export function TrainerDashboardClient({
  userId,
  userEmail,
  fullName,
  phone,
  avatarUrl,
  organizations,
  trainerBatches,
  organizationId,
  initialQuestions,
  initialExams,
  initialBatches,
  initialEvents,
  initialStudents,
  initialSubmissions,
  initialResults,
}: {
  userId: string;
  userEmail: string;
  fullName: string;
  phone: string;
  avatarUrl: string | null;
  organizations: Array<{ name: string; orgType: string }>;
  trainerBatches: Array<{ name: string; code: string; role: string }>;
  organizationId: string | null;
  initialQuestions: Question[];
  initialExams: Exam[];
  initialBatches: Batch[];
  initialEvents: ProctoringEvent[];
  initialStudents: StudentRow[];
  initialSubmissions: SubmissionRow[];
  initialResults: ResultRow[];
}) {
  const [activeSection, setActiveSection] = useState('overview');
  const [questions, setQuestions] = useState(initialQuestions);
  const [exams, setExams] = useState(initialExams);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add Question
  const [qTitle, setQTitle] = useState('');
  const [qDifficulty, setQDifficulty] = useState<'easy' | 'medium' | 'hard'>('easy');
  const [qMarks, setQMarks] = useState(20);
  const [qStatement, setQStatement] = useState('');
  const [sampleIn, setSampleIn] = useState('');
  const [sampleOut, setSampleOut] = useState('');
  const [hiddenIn, setHiddenIn] = useState('');
  const [hiddenOut, setHiddenOut] = useState('');
  const [qSearch, setQSearch] = useState('');

  // Create Exam
  const [eTitle, setETitle] = useState('');
  const [eDuration, setEDuration] = useState(90);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [assignBatchId, setAssignBatchId] = useState(initialBatches[0]?.id ?? '');

  // Publish Results
  const [publishBatchId, setPublishBatchId] = useState('');
  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);
  const [confirmPublishExam, setConfirmPublishExam] = useState<Exam | null>(null);
  const [resultBusy, setResultBusy] = useState(false);

  // Student search
  const [studentSearch, setStudentSearch] = useState('');

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t && VALID_TABS.includes(t)) setActiveSection(t);
  }, []);

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: <Layers className="h-4 w-4" /> },
    { id: 'batches', label: 'My Batches', icon: <CheckSquare className="h-4 w-4" />, badge: initialBatches.length },
    { id: 'students', label: 'Students', icon: <GraduationCap className="h-4 w-4" />, badge: initialStudents.length },
    { id: 'question-bank', label: 'Question Bank', icon: <BookOpen className="h-4 w-4" />, badge: questions.length },
    { id: 'create-exam', label: 'Create Exam', icon: <PlusCircle className="h-4 w-4" /> },
    { id: 'scheduled-exams', label: 'Scheduled Exams', icon: <CalendarClock className="h-4 w-4" />, badge: exams.length },
    { id: 'live-monitoring', label: 'Live Monitoring', icon: <Eye className="h-4 w-4" />, badge: initialEvents.length },
    { id: 'submissions', label: 'Submissions', icon: <Code2 className="h-4 w-4" /> },
    { id: 'results', label: 'Results', icon: <Award className="h-4 w-4" /> },
    { id: 'publish-results', label: 'Publish Results', icon: <Send className="h-4 w-4" /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'profile', label: 'Profile', icon: <User className="h-4 w-4" /> },
  ];

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationId) {
      setStatusMsg({ type: 'error', text: 'No active organization membership found.' });
      return;
    }
    const supabase = createClient();
    const slug = `${qTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;
    const { data: q, error: qErr } = await supabase
      .from('questions')
      .insert({ organization_id: organizationId, title: qTitle, slug, difficulty: qDifficulty, default_marks: qMarks, is_published: true })
      .select('*')
      .single();

    if (qErr || !q) {
      setStatusMsg({ type: 'error', text: qErr?.message ?? 'Failed to create question' });
      return;
    }

    await supabase.from('question_versions').insert({ question_id: q.id, version_number: 1, problem_statement: qStatement });

    const testCasesToInsert = [];
    if (sampleIn || sampleOut) {
      testCasesToInsert.push({ question_id: q.id, input_data: sampleIn, expected_output: sampleOut, is_hidden: false, order_index: 0 });
    }
    if (hiddenIn || hiddenOut) {
      testCasesToInsert.push({ question_id: q.id, input_data: hiddenIn, expected_output: hiddenOut, is_hidden: true, order_index: 1 });
    }
    if (testCasesToInsert.length > 0) await supabase.from('test_cases').insert(testCasesToInsert);

    setQuestions([q, ...questions]);
    setQTitle('');
    setQStatement('');
    setSampleIn('');
    setSampleOut('');
    setHiddenIn('');
    setHiddenOut('');
    setStatusMsg({ type: 'success', text: `Question "${q.title}" created with sample & hidden test cases.` });
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationId || selectedQuestionIds.length === 0) {
      setStatusMsg({ type: 'error', text: 'Select an organization and at least one question.' });
      return;
    }
    const supabase = createClient();
    const startsAt = new Date();
    const endsAt = new Date(startsAt.getTime() + 7 * 24 * 60 * 60 * 1000);
    const chosen = questions.filter((q) => selectedQuestionIds.includes(q.id));
    const totalMarks = chosen.reduce((acc, q) => acc + q.default_marks, 0);

    const { data: exam, error: exErr } = await supabase
      .from('exams')
      .insert({
        organization_id: organizationId,
        title: eTitle,
        duration_minutes: eDuration,
        total_marks: totalMarks,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        status: 'active',
      })
      .select('*')
      .single();

    if (exErr || !exam) {
      setStatusMsg({ type: 'error', text: exErr?.message ?? 'Failed to create exam' });
      return;
    }

    await supabase.from('exam_questions').insert(
      chosen.map((q, idx) => ({ exam_id: exam.id, question_id: q.id, marks: q.default_marks, order_index: idx })),
    );

    if (assignBatchId) {
      await supabase.from('exam_assignments').insert({ exam_id: exam.id, organization_id: organizationId, batch_id: assignBatchId });
    }

    setExams([exam, ...exams]);
    setETitle('');
    setSelectedQuestionIds([]);
    setStatusMsg({ type: 'success', text: `Examination "${exam.title}" (${totalMarks} marks) created and scheduled.` });
    setActiveSection('scheduled-exams');
  };

  const handlePreviewResults = async (examId: string) => {
    setResultBusy(true);
    setStatusMsg(null);
    try {
      const q = publishBatchId ? `?batchId=${encodeURIComponent(publishBatchId)}` : '';
      const data = await apiRequest<PreviewResponse>(`/results/exams/${examId}/preview${q}`);
      setPreviewData(data);
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to preview results' });
    } finally {
      setResultBusy(false);
    }
  };

  const handlePublishResults = async () => {
    if (!confirmPublishExam) return;
    setResultBusy(true);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ publishedCount: number }>(`/results/exams/${confirmPublishExam.id}/publish`, {
        method: 'POST',
        body: publishBatchId ? { batchId: publishBatchId } : {},
      });
      if (!publishBatchId) {
        setExams((prev) => prev.map((ex) => (ex.id === confirmPublishExam.id ? { ...ex, results_published: true } : ex)));
      }
      setStatusMsg({
        type: 'success',
        text: `Published results for ${res.publishedCount} candidate(s) in "${confirmPublishExam.title}" (audit log recorded).`,
      });
      setConfirmPublishExam(null);
      if (previewData?.examId === confirmPublishExam.id) await handlePreviewResults(confirmPublishExam.id);
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Publish failed' });
    } finally {
      setResultBusy(false);
    }
  };

  return (
    <DashboardShell
      title="Trainer Studio"
      roleLabel="Trainer"
      userEmail={userEmail}
      navItems={navItems}
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      onNotificationClick={() => setActiveSection('live-monitoring')}
      onProfileClick={() => setActiveSection('profile')}
    >
      {statusMsg && (
        <div className={`mb-6 rounded-xl border px-4 py-3 text-sm ${statusMsg.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200' : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'}`}>
          {statusMsg.text}
        </div>
      )}

      {activeSection === 'overview' && (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="My Batches" value={initialBatches.length} hint="Assigned cohorts" tone="blue" icon={<CheckSquare className="h-5 w-5" />} />
            <StatCard label="Question Bank" value={questions.length} hint="Coding challenges" tone="indigo" icon={<BookOpen className="h-5 w-5" />} />
            <StatCard label="Examinations" value={exams.length} hint="Scheduled & active" tone="emerald" icon={<CalendarClock className="h-5 w-5" />} />
            <StatCard label="Proctoring Events" value={initialEvents.length} hint="Timeline flags" tone="amber" icon={<Eye className="h-5 w-5" />} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <button type="button" onClick={() => setActiveSection('question-bank')} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-sm font-bold text-blue-600">+ Add Coding Question</div>
              <div className="mt-1 text-xs text-slate-500">Include sample &amp; hidden test cases</div>
            </button>
            <button type="button" onClick={() => setActiveSection('create-exam')} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-sm font-bold text-blue-600">+ Create Examination</div>
              <div className="mt-1 text-xs text-slate-500">Default Easy 20 / Med 30 / Hard 50</div>
            </button>
            <button type="button" onClick={() => setActiveSection('publish-results')} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-sm font-bold text-blue-600">Preview &amp; Publish Results</div>
              <div className="mt-1 text-xs text-slate-500">Release scores &amp; certificates</div>
            </button>
          </div>
        </div>
      )}

      {activeSection === 'batches' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">My Batches ({initialBatches.length})</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {initialBatches.map((b) => (
              <div key={b.id} className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{b.name}</span>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{b.code}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{b.description || 'Active cohort'}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'students' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold">Students ({initialStudents.length})</h2>
            <input type="text" placeholder="Search students..." value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {initialStudents.filter((s) => !studentSearch.trim() || s.fullName.toLowerCase().includes(studentSearch.toLowerCase()) || s.email.toLowerCase().includes(studentSearch.toLowerCase())).map((s) => (
              <div key={s.id} className="flex items-center justify-between py-3 text-sm">
                <div><div className="font-medium">{s.fullName || '—'}</div><div className="text-xs text-slate-500">{s.email}</div></div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{s.status}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'question-bank' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <h2 className="text-base font-bold">Add Coding Question</h2>
            <p className="mt-1 text-xs text-slate-500">Default marks: Easy (20), Medium (30), Hard (50).</p>
            <form onSubmit={handleCreateQuestion} className="mt-4 space-y-3">
              <input type="text" required placeholder="Question Title" value={qTitle} onChange={(e) => setQTitle(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <div className="grid grid-cols-2 gap-3">
                <select value={qDifficulty} onChange={(e) => { const d = e.target.value as 'easy' | 'medium' | 'hard'; setQDifficulty(d); setQMarks(d === 'easy' ? 20 : d === 'medium' ? 30 : 50); }} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                  <option value="easy">Easy (20m)</option><option value="medium">Medium (30m)</option><option value="hard">Hard (50m)</option>
                </select>
                <input type="number" min={1} value={qMarks} onChange={(e) => setQMarks(Number(e.target.value))} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              </div>
              <textarea required rows={3} placeholder="Problem statement..." value={qStatement} onChange={(e) => setQStatement(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <div className="grid grid-cols-2 gap-3">
                <input type="text" placeholder="Sample Input" value={sampleIn} onChange={(e) => setSampleIn(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" placeholder="Sample Output" value={sampleOut} onChange={(e) => setSampleOut(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" placeholder="Hidden Input (Server-Only)" value={hiddenIn} onChange={(e) => setHiddenIn(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" placeholder="Hidden Output" value={hiddenOut} onChange={(e) => setHiddenOut(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950" />
              </div>
              <button type="submit" className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">Save Question</button>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold">Existing Questions ({questions.length})</h2>
              <input type="text" placeholder="Search..." value={qSearch} onChange={(e) => setQSearch(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-1 text-xs dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div className="mt-4 max-h-96 space-y-2 overflow-y-auto">
              {questions.filter((q) => !qSearch.trim() || q.title.toLowerCase().includes(qSearch.toLowerCase())).map((q) => (
                <div key={q.id} className="flex items-center justify-between rounded-xl border border-slate-200/80 p-3 text-sm dark:border-slate-800">
                  <span className="font-medium">{q.title}</span>
                  <span className="text-xs text-slate-500 capitalize">{q.difficulty} • {q.default_marks}m</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {activeSection === 'create-exam' && (
        <section className="max-w-2xl rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Create &amp; Assign Examination</h2>
          <form onSubmit={handleCreateExam} className="mt-4 space-y-3.5">
            <input type="text" required placeholder="Exam Title" value={eTitle} onChange={(e) => setETitle(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            <div className="grid grid-cols-2 gap-3">
              <input type="number" min={10} value={eDuration} onChange={(e) => setEDuration(Number(e.target.value))} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <select value={assignBatchId} onChange={(e) => setAssignBatchId(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                <option value="">No batch selected</option>
                {initialBatches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
              </select>
            </div>
            <div className="max-h-52 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500">Select Questions:</div>
              {questions.map((q) => (
                <label key={q.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={selectedQuestionIds.includes(q.id)} onChange={(e) => setSelectedQuestionIds((prev) => e.target.checked ? [...prev, q.id] : prev.filter((id) => id !== q.id))} />
                  <span>{q.title}</span>
                  <span className="ml-auto text-xs text-slate-500">{q.difficulty} • {q.default_marks}m</span>
                </label>
              ))}
            </div>
            <button type="submit" className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">Create &amp; Schedule Exam</button>
          </form>
        </section>
      )}

      {activeSection === 'scheduled-exams' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Scheduled &amp; Active Examinations ({exams.length})</h2>
          <div className="mt-4 space-y-2.5">
            {exams.map((ex) => (
              <div key={ex.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-4 text-sm dark:border-slate-800">
                <div>
                  <div className="font-semibold">{ex.title}</div>
                  <div className="text-xs text-slate-500">{ex.duration_minutes} mins • {ex.total_marks} marks</div>
                </div>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{ex.status}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'live-monitoring' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Live Proctoring Event Timeline</h2>
          <p className="mt-1 text-xs text-slate-500">Automated flags require human review and never auto-convict candidates.</p>
          <div className="mt-4 space-y-2.5">
            {initialEvents.length === 0 ? <p className="text-sm text-slate-500">No proctoring events recorded yet.</p> : initialEvents.map((ev) => (
              <div key={ev.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-3.5 text-xs dark:border-slate-800">
                <div>
                  <span className="font-semibold">{ev.event_type}</span>
                  <span className="ml-2 text-slate-500">Session: {ev.session_id.slice(0, 8)} • {new Date(ev.occurred_at).toLocaleString()}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">{ev.severity}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiRequest('/proctoring/review', {
                          method: 'POST',
                          body: { sessionId: ev.session_id, eventId: ev.id, decision: 'cleared', reviewerNotes: 'Cleared by trainer' },
                        });
                        setStatusMsg({ type: 'success', text: `Event ${ev.id.slice(0, 8)} marked as cleared.` });
                      } catch (err) {
                        setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Review failed' });
                      }
                    }}
                    className="rounded-lg border border-emerald-200 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-300"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiRequest('/proctoring/review', {
                          method: 'POST',
                          body: { sessionId: ev.session_id, eventId: ev.id, decision: 'warning_issued', reviewerNotes: 'Warning issued by trainer' },
                        });
                        setStatusMsg({ type: 'success', text: `Warning issued for event ${ev.id.slice(0, 8)}.` });
                      } catch (err) {
                        setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Review failed' });
                      }
                    }}
                    className="rounded-lg border border-amber-200 px-2.5 py-1 font-semibold text-amber-700 hover:bg-amber-50 dark:border-amber-900 dark:text-amber-300"
                  >
                    Warn
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'submissions' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Recent Code Submissions ({initialSubmissions.length})</h2>
          <div className="mt-4 space-y-2.5">
            {initialSubmissions.length === 0 ? <p className="text-sm text-slate-500">No code submissions yet.</p> : initialSubmissions.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-xl border border-slate-200/80 p-3.5 text-xs dark:border-slate-800">
                <div>
                  <div className="font-semibold">{s.profiles?.full_name || s.profiles?.email} — {s.questions?.title}</div>
                  <div className="text-slate-500">{s.language} • {s.submission_type} • {new Date(s.created_at).toLocaleString()}</div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold dark:bg-slate-800">{s.status}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'results' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Candidate Results ({initialResults.length})</h2>
          <div className="mt-4 space-y-2.5">
            {initialResults.length === 0 ? <p className="text-sm text-slate-500">No results evaluated yet.</p> : initialResults.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-xl border border-slate-200/80 p-3.5 text-sm dark:border-slate-800">
                <div>
                  <div className="font-semibold">{r.profiles?.full_name || r.profiles?.email}</div>
                  <div className="text-xs text-slate-500">{r.exams?.title} • {r.total_score}/{r.max_score} ({r.percentage}%)</div>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{r.status}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'publish-results' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold">Exam Results &amp; Publication</h2>
              <p className="mt-1 text-xs text-slate-500">Preview scores before publishing. Publication is recorded in audit logs.</p>
            </div>
            <select value={publishBatchId} onChange={(e) => setPublishBatchId(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950">
              <option value="">Scope: Entire Examination</option>
              {initialBatches.map((b) => <option key={b.id} value={b.id}>Batch: {b.name} ({b.code})</option>)}
            </select>
          </div>
          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {exams.map((ex) => (
              <div key={ex.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{ex.title}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ex.results_published ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
                      {ex.results_published ? 'Published' : 'Unpublished'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">{ex.duration_minutes} mins • {ex.total_marks} marks</div>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" disabled={resultBusy} onClick={() => handlePreviewResults(ex.id)} className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Preview Results</button>
                  <button type="button" disabled={resultBusy} onClick={() => setConfirmPublishExam(ex)} className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700">Publish Results</button>
                </div>
              </div>
            ))}
          </div>
          {previewData && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Preview: {previewData.examTitle} ({previewData.candidates.length} submitted)</h3>
                <button type="button" onClick={() => setPreviewData(null)} className="text-xs text-slate-500 hover:underline">Close</button>
              </div>
              {previewData.candidates.length === 0 ? <p className="mt-2 text-xs text-slate-500">No submitted attempts found.</p> : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                      <tr><th className="py-2 pr-3">Rank</th><th className="py-2 pr-3">Candidate</th><th className="py-2 pr-3">Email</th><th className="py-2 pr-3">Score</th><th className="py-2 pr-3">%</th><th className="py-2">Status</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {previewData.candidates.map((c) => (
                        <tr key={c.sessionId}><td className="py-2 pr-3 font-semibold">#{c.rank}</td><td className="py-2 pr-3">{c.fullName || '—'}</td><td className="py-2 pr-3 text-slate-500">{c.email}</td><td className="py-2 pr-3">{c.totalScore}/{c.maxScore}</td><td className="py-2 pr-3">{c.percentage}%</td><td className="py-2">{c.status}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {activeSection === 'analytics' && (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <h2 className="text-base font-bold">Question Difficulty Mix</h2>
            <div className="mt-4 space-y-3 text-sm">
              {['easy', 'medium', 'hard'].map((d) => (
                <div key={d} className="flex justify-between capitalize"><span>{d}</span><span className="font-bold">{questions.filter((q) => q.difficulty === d).length}</span></div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <h2 className="text-base font-bold">Exam Publication Summary</h2>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between"><span>Published Exams</span><span className="font-bold">{exams.filter((e) => e.results_published).length}</span></div>
              <div className="flex justify-between"><span>Unpublished Exams</span><span className="font-bold">{exams.filter((e) => !e.results_published).length}</span></div>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'profile' && (
        <ProfileSettingsCard
          userId={userId}
          email={userEmail}
          roleLabel="Trainer"
          initialFullName={fullName}
          initialPhone={phone}
          initialAvatarUrl={avatarUrl}
          organizations={organizations}
          batches={trainerBatches}
          stats={[
            { label: 'Questions Authored', value: questions.length },
            { label: 'Exams Created', value: exams.length },
            { label: 'Published Exams', value: exams.filter((e) => e.results_published).length },
            { label: 'Students Managed', value: initialStudents.length },
          ]}
        />
      )}

      {confirmPublishExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950">
            <h3 className="text-base font-bold">Confirm Result Publication</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Publish results for <strong>{confirmPublishExam.title}</strong>? Candidates will immediately see their scores, ranks, and certificates.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmPublishExam(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700">Cancel</button>
              <button type="button" disabled={resultBusy} onClick={handlePublishResults} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">{resultBusy ? 'Publishing...' : 'Confirm & Publish'}</button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
