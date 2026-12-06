'use client';

import Editor from '@monaco-editor/react';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Clock, Flag, Play, Send } from 'lucide-react';
import { SUPPORTED_LANGUAGES, type SupportedLanguageId } from '@bigolabs/shared';
import { createClient } from '@/lib/supabase/client';

interface ExamQuestionItem {
  marks: number;
  order_index: number;
  questions: unknown;
}

export function ExamWorkspaceClient({
  exam,
  questions,
  initialSession,
}: {
  exam: { id: string; title: string; duration_minutes: number; total_marks: number };
  questions: ExamQuestionItem[];
  initialSession: { id: string; expires_at: string | null; status: string } | null;
}) {
  const router = useRouter();
  const [sessionId, setSessionId] = useState<string | null>(initialSession?.id ?? null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [language, setLanguage] = useState<SupportedLanguageId>('python');
  const [codeByQuestion, setCodeByQuestion] = useState<Record<string, string>>({});
  const [reviewFlags, setReviewFlags] = useState<Record<string, boolean>>({});
  const [customInput, setCustomInput] = useState('');
  const [outputPanel, setOutputPanel] = useState<string>('Run or submit your code to see sandbox output.');
  const [busy, setBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(exam.duration_minutes * 60);

  const normalizedQuestions = questions.map((eq) => {
    const q = eq.questions as {
      id: string;
      title: string;
      difficulty: string;
      question_versions?: Array<{
        problem_statement: string;
        input_format: string;
        output_format: string;
        constraints_text: string;
      }>;
    };
    return {
      id: q.id,
      title: q.title,
      difficulty: q.difficulty,
      marks: eq.marks,
      version: q.question_versions?.[0],
    };
  });

  const activeQuestion = normalizedQuestions[currentIdx];

  useEffect(() => {
    if (!initialSession?.expires_at) return;
    const interval = setInterval(() => {
      const diff = Math.max(
        0,
        Math.floor((new Date(initialSession.expires_at!).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(diff);
      if (diff === 0 && sessionId) {
        handleFinalSubmit(true);
      }
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSession?.expires_at, sessionId]);

  const getToken = async () => {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? '';
  };

  const ensureSession = async () => {
    if (sessionId) return sessionId;
    const token = await getToken();
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/v1/exams/${exam.id}/sessions/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message ?? 'Could not start session');
    setSessionId(data.id);
    return data.id as string;
  };

  const handleExecute = async (submissionType: 'run' | 'submit') => {
    if (!activeQuestion) return;
    setBusy(true);
    setOutputPanel('Executing in isolated Judge0 sandbox...');
    try {
      const sid = await ensureSession();
      const token = await getToken();
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/v1/execution/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          sessionId: sid,
          questionId: activeQuestion.id,
          language,
          sourceCode: codeByQuestion[activeQuestion.id] ?? '',
          submissionType,
          customInput: submissionType === 'run' && customInput ? customInput : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? 'Execution failed');
      const r = data.result;
      setOutputPanel(
        `Verdict: ${r?.verdict ?? 'unknown'}\nPassed: ${r?.passed_test_cases ?? 0}/${r?.total_test_cases ?? 0}\nScore: ${r?.score ?? 0}\nTime: ${r?.execution_time_ms ?? 0} ms | Memory: ${r?.memory_kb ?? 0} KB\n\n${r?.compile_output || r?.stderr || r?.stdout || ''}`,
      );
    } catch (err) {
      setOutputPanel(err instanceof Error ? err.message : 'Execution error');
    } finally {
      setBusy(false);
    }
  };

  const handleFinalSubmit = async (auto = false) => {
    const sid = sessionId;
    if (!sid) return;
    const token = await getToken();
    await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/v1/exams/sessions/${sid}/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ autoSubmitted: auto }),
    });
    router.push('/dashboard/student');
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <header className="flex h-14 items-center justify-between border-b border-slate-800 bg-slate-900 px-5">
        <div className="flex items-center gap-4">
          <span className="font-bold text-blue-400">BIGOLABS RANKR</span>
          <span className="text-sm font-medium">{exam.title}</span>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 font-mono text-sm text-blue-300">
            <Clock className="h-4 w-4" />
            {mins}:{secs}
          </div>
          <button
            type="button"
            onClick={() => handleFinalSubmit(false)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <CheckCircle2 className="h-4 w-4" />
            Final Submit
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="grid flex-1 overflow-hidden lg:grid-cols-12">
        {/* Left: Question Navigation & Prompt */}
        <div className="flex flex-col overflow-y-auto border-r border-slate-800 bg-slate-900/60 p-5 lg:col-span-5">
          <div className="mb-4 flex flex-wrap gap-2">
            {normalizedQuestions.map((q, idx) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurrentIdx(idx)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  idx === currentIdx
                    ? 'bg-blue-600 text-white'
                    : reviewFlags[q.id]
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Q{idx + 1} ({q.marks}m)
              </button>
            ))}
          </div>

          {activeQuestion ? (
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">{activeQuestion.title}</h2>
                <button
                  type="button"
                  onClick={() =>
                    setReviewFlags((p) => ({
                      ...p,
                      [activeQuestion.id]: !p[activeQuestion.id],
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-xs text-amber-300 hover:bg-slate-800"
                >
                  <Flag className="h-3.5 w-3.5" />
                  {reviewFlags[activeQuestion.id] ? 'Marked' : 'Mark for Review'}
                </button>
              </div>
              <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-300">
                {activeQuestion.version?.problem_statement ?? 'No statement provided.'}
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-400">No questions attached to this exam yet.</p>
          )}
        </div>

        {/* Right: Monaco Editor + Output */}
        <div className="flex flex-col lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-2">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as SupportedLanguageId)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExecute('run')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold hover:bg-slate-700 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 text-blue-400" />
                Run Code
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExecute('submit')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                Submit Code
              </button>
            </div>
          </div>

          <div className="flex-1">
            <Editor
              height="100%"
              theme="vs-dark"
              language={SUPPORTED_LANGUAGES.find((l) => l.id === language)?.monacoId ?? 'python'}
              value={activeQuestion ? (codeByQuestion[activeQuestion.id] ?? '') : ''}
              onChange={(val) => {
                if (!activeQuestion) return;
                setCodeByQuestion((prev) => ({ ...prev, [activeQuestion.id]: val ?? '' }));
              }}
              options={{ fontSize: 14, minimap: { enabled: false }, automaticLayout: true }}
            />
          </div>

          <div className="grid h-44 grid-cols-2 border-t border-slate-800 bg-slate-900">
            <div className="flex flex-col border-r border-slate-800 p-3">
              <span className="mb-1 text-xs font-semibold text-slate-400">Custom Input (stdin)</span>
              <textarea
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="Enter custom test input..."
                className="flex-1 resize-none rounded bg-slate-950 p-2 font-mono text-xs text-slate-200 outline-none"
              />
            </div>
            <div className="flex flex-col overflow-y-auto p-3">
              <span className="mb-1 text-xs font-semibold text-slate-400">Sandbox Output</span>
              <pre className="whitespace-pre-wrap font-mono text-xs text-slate-200">{outputPanel}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
