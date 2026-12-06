'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { Database } from '@bigolabs/shared';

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
