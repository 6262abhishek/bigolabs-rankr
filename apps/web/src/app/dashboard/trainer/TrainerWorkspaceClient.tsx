'use client';

import { useState } from 'react';
import { apiRequest } from '@/lib/api';
import { createClient } from '@/lib/supabase/client';
import type { Database } from '@bigolabs/shared';

interface PreviewCandidate {
  sessionId: string;
  userId: string;
  fullName: string;
  email: string;
  totalScore: number;
  maxScore: number;
  percentage: number;
  rank: number;
  status: string;
}

interface PreviewResponse {
  examId: string;
  examTitle: string;
  totalMarks: number;
  resultsPublished: boolean;
  candidates: PreviewCandidate[];
}

type Question = Database['public']['Tables']['questions']['Row'];
type Exam = Database['public']['Tables']['exams']['Row'];
type Batch = Database['public']['Tables']['batches']['Row'];
type ProctoringEvent = Database['public']['Tables']['proctoring_events']['Row'];

export function TrainerWorkspaceClient({
  organizationId,
  initialQuestions,
  initialExams,
  initialBatches,
  initialEvents,
}: {
  organizationId: string | null;
  initialQuestions: Question[];
  initialExams: Exam[];
  initialBatches: Batch[];
  initialEvents: ProctoringEvent[];
}) {
  const [questions, setQuestions] = useState(initialQuestions);
  const [exams, setExams] = useState(initialExams);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // New Question Form
  const [qTitle, setQTitle] = useState('');
  const [qDifficulty, setQDifficulty] = useState<'easy' | 'medium' | 'hard'>('easy');
  const [qMarks, setQMarks] = useState(20);
  const [qStatement, setQStatement] = useState('');
  const [sampleIn, setSampleIn] = useState('');
  const [sampleOut, setSampleOut] = useState('');
  const [hiddenIn, setHiddenIn] = useState('');
  const [hiddenOut, setHiddenOut] = useState('');

  // New Exam Form
  const [eTitle, setETitle] = useState('');
  const [eDuration, setEDuration] = useState(90);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [assignBatchId, setAssignBatchId] = useState(initialBatches[0]?.id ?? '');

  // Results Preview & Publication
  const [publishBatchId, setPublishBatchId] = useState('');
  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);
  const [confirmPublishExam, setConfirmPublishExam] = useState<Exam | null>(null);
  const [resultBusy, setResultBusy] = useState(false);

  const handlePreviewResults = async (examId: string) => {
    setResultBusy(true);
    setStatusMsg(null);
    try {
      const q = publishBatchId ? `?batchId=${encodeURIComponent(publishBatchId)}` : '';
      const data = await apiRequest<PreviewResponse>(`/results/exams/${examId}/preview${q}`);
      setPreviewData(data);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to load result preview');
    } finally {
      setResultBusy(false);
    }
  };

  const handlePublishResults = async () => {
    if (!confirmPublishExam) return;
    setResultBusy(true);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ publishedCount: number }>(
        `/results/exams/${confirmPublishExam.id}/publish`,
        {
          method: 'POST',
          body: publishBatchId ? { batchId: publishBatchId } : {},
        },
      );
      if (!publishBatchId) {
        setExams((prev) =>
          prev.map((ex) =>
            ex.id === confirmPublishExam.id ? { ...ex, results_published: true } : ex,
          ),
        );
      }
      setStatusMsg(
        `Published results for ${res.publishedCount} candidate(s) in "${confirmPublishExam.title}" (audit log recorded).`,
      );
      setConfirmPublishExam(null);
      if (previewData?.examId === confirmPublishExam.id) {
        await handlePreviewResults(confirmPublishExam.id);
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to publish results');
    } finally {
      setResultBusy(false);
    }
  };

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationId) {
      setStatusMsg('No active organization membership found for your account.');
      return;
    }

    const supabase = createClient();
    const slug = `${qTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;

    const { data: q, error: qErr } = await supabase
      .from('questions')
      .insert({
        organization_id: organizationId,
        title: qTitle,
        slug,
        difficulty: qDifficulty,
        default_marks: qMarks,
        is_published: true,
      })
      .select('*')
      .single();

    if (qErr || !q) {
      setStatusMsg(qErr?.message ?? 'Failed to create question');
      return;
    }

    await supabase.from('question_versions').insert({
      question_id: q.id,
      version_number: 1,
      problem_statement: qStatement,
    });

    const testCasesToInsert = [];
    if (sampleIn || sampleOut) {
      testCasesToInsert.push({
        question_id: q.id,
        input_data: sampleIn,
        expected_output: sampleOut,
        is_hidden: false,
        order_index: 0,
      });
    }
    if (hiddenIn || hiddenOut) {
      testCasesToInsert.push({
        question_id: q.id,
        input_data: hiddenIn,
        expected_output: hiddenOut,
        is_hidden: true,
        order_index: 1,
      });
    }
    if (testCasesToInsert.length > 0) {
      await supabase.from('test_cases').insert(testCasesToInsert);
    }

    setQuestions([q, ...questions]);
    setQTitle('');
    setQStatement('');
    setSampleIn('');
    setSampleOut('');
    setHiddenIn('');
    setHiddenOut('');
    setStatusMsg(`Question "${q.title}" created with sample & hidden test cases.`);
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationId) {
      setStatusMsg('No active organization membership found.');
      return;
    }
    if (selectedQuestionIds.length === 0) {
      setStatusMsg('Select at least one question for the examination.');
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
      setStatusMsg(exErr?.message ?? 'Failed to create exam');
      return;
    }

    await supabase.from('exam_questions').insert(
      chosen.map((q, idx) => ({
        exam_id: exam.id,
        question_id: q.id,
        marks: q.default_marks,
        order_index: idx,
      })),
    );

    if (assignBatchId) {
      await supabase.from('exam_assignments').insert({
        exam_id: exam.id,
        organization_id: organizationId,
        batch_id: assignBatchId,
      });
    }

    setExams([exam, ...exams]);
    setETitle('');
    setSelectedQuestionIds([]);
    setStatusMsg(`Examination "${exam.title}" (${totalMarks} marks) created and scheduled.`);
  };

  return (
    <div className="mt-8 space-y-8">
      {statusMsg && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200">
          {statusMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Create Question */}
        <section id="questions" className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
          <h2 className="text-base font-semibold">Add Coding Question</h2>
          <p className="mt-1 text-xs text-slate-500">
            Default distribution: Easy (20), Medium (30), Hard (50) = 100 marks.
          </p>
          <form onSubmit={handleCreateQuestion} className="mt-4 space-y-3">
            <input
              type="text"
              required
              placeholder="Question Title (e.g., Two Sum)"
              value={qTitle}
              onChange={(e) => setQTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={qDifficulty}
                onChange={(e) => {
                  const d = e.target.value as 'easy' | 'medium' | 'hard';
                  setQDifficulty(d);
                  setQMarks(d === 'easy' ? 20 : d === 'medium' ? 30 : 50);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="easy">Easy (20 marks)</option>
                <option value="medium">Medium (30 marks)</option>
                <option value="hard">Hard (50 marks)</option>
              </select>
              <input
                type="number"
                min={1}
                value={qMarks}
                onChange={(e) => setQMarks(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <textarea
              required
              rows={3}
              placeholder="Problem statement..."
              value={qStatement}
              onChange={(e) => setQStatement(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Sample Input"
                value={sampleIn}
                onChange={(e) => setSampleIn(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="text"
                placeholder="Sample Expected Output"
                value={sampleOut}
                onChange={(e) => setSampleOut(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="text"
                placeholder="Hidden Input (Server-Only)"
                value={hiddenIn}
                onChange={(e) => setHiddenIn(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="text"
                placeholder="Hidden Expected Output"
                value={hiddenOut}
                onChange={(e) => setHiddenOut(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Save Question
            </button>
          </form>
        </section>

        {/* Create Exam */}
        <section id="exams" className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
          <h2 className="text-base font-semibold">Create &amp; Assign Examination</h2>
          <form onSubmit={handleCreateExam} className="mt-4 space-y-3">
            <input
              type="text"
              required
              placeholder="Exam Title (e.g., Data Structures Mid-Term)"
              value={eTitle}
              onChange={(e) => setETitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={10}
                value={eDuration}
                onChange={(e) => setEDuration(Number(e.target.value))}
                placeholder="Duration (mins)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <select
                value={assignBatchId}
                onChange={(e) => setAssignBatchId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">No batch selected</option>
                {initialBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500">Select Questions:</div>
              {questions.map((q) => (
                <label key={q.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedQuestionIds.includes(q.id)}
                    onChange={(e) => {
                      setSelectedQuestionIds((prev) =>
                        e.target.checked ? [...prev, q.id] : prev.filter((id) => id !== q.id),
                      );
                    }}
                  />
                  <span>{q.title}</span>
                  <span className="ml-auto text-xs text-slate-500">
                    {q.difficulty} • {q.default_marks}m
                  </span>
                </label>
              ))}
            </div>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Create &amp; Publish Exam
            </button>
          </form>
        </section>
      </div>

      {/* Exam Results & Publication */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Exam Results &amp; Publication</h2>
            <p className="mt-1 text-xs text-slate-500">
              Students can view scores and certificates only after authorized publication (logged in audit logs).
            </p>
          </div>
          <select
            value={publishBatchId}
            onChange={(e) => setPublishBatchId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Scope: Entire Examination</option>
            {initialBatches.map((b) => (
              <option key={b.id} value={b.id}>
                Batch: {b.name} ({b.code})
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
          {exams.length === 0 ? (
            <p className="py-4 text-sm text-slate-500">No examinations created yet.</p>
          ) : (
            exams.map((ex) => (
              <div key={ex.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm">{ex.title}</span>
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-semibold ${
                        ex.results_published
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-400'
                      }`}
                    >
                      {ex.results_published ? 'Published' : 'Unpublished'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {ex.duration_minutes} mins • {ex.total_marks} marks
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={resultBusy}
                    onClick={() => handlePreviewResults(ex.id)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-900"
                  >
                    Preview Results
                  </button>
                  <button
                    type="button"
                    disabled={resultBusy}
                    onClick={() => setConfirmPublishExam(ex)}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    Publish Results
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {previewData && (
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                Preview: {previewData.examTitle} ({previewData.candidates.length} submitted)
              </h3>
              <button
                type="button"
                onClick={() => setPreviewData(null)}
                className="text-xs text-slate-500 hover:underline"
              >
                Close Preview
              </button>
            </div>
            {previewData.candidates.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No submitted attempts found for this selection.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-3">Rank</th>
                      <th className="py-2 pr-3">Candidate</th>
                      <th className="py-2 pr-3">Email</th>
                      <th className="py-2 pr-3">Score</th>
                      <th className="py-2 pr-3">%</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {previewData.candidates.map((c) => (
                      <tr key={c.sessionId}>
                        <td className="py-2 pr-3 font-semibold">#{c.rank}</td>
                        <td className="py-2 pr-3">{c.fullName || '—'}</td>
                        <td className="py-2 pr-3 text-slate-500">{c.email}</td>
                        <td className="py-2 pr-3">
                          {c.totalScore}/{c.maxScore}
                        </td>
                        <td className="py-2 pr-3">{c.percentage}%</td>
                        <td className="py-2">{c.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Publish Confirmation Dialog */}
      {confirmPublishExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950">
            <h3 className="text-base font-bold">Confirm Result Publication</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Are you sure you want to publish results for{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {confirmPublishExam.title}
              </span>
              {publishBatchId ? ' (selected batch only)' : ' (entire examination)'}? Candidates will
              immediately see their scores, ranks, and certificates.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPublishExam(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resultBusy}
                onClick={handlePublishResults}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {resultBusy ? 'Publishing...' : 'Confirm & Publish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Proctoring Timeline */}
      <section id="monitoring" className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
        <h2 className="text-base font-semibold">Live Proctoring Event Timeline</h2>
        <p className="mt-1 text-xs text-slate-500">
          Automated flags require human review and never automatically disqualify a candidate.
        </p>
        <div className="mt-4 space-y-2">
          {initialEvents.length === 0 ? (
            <p className="text-sm text-slate-500">No proctoring events recorded yet.</p>
          ) : (
            initialEvents.map((ev) => (
              <div key={ev.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
                <div>
                  <span className="font-semibold">{ev.event_type}</span>
                  <span className="ml-2 text-slate-500">Session: {ev.session_id.slice(0, 8)}</span>
                </div>
                <span className="rounded bg-amber-50 px-2 py-0.5 font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                  {ev.severity}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
