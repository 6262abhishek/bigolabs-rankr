'use client';

import Editor from '@monaco-editor/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Flag,
  Lightbulb,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Send,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, type SupportedLanguageId } from '@bigolabs/shared';
import {
  DataStructureVisualizer,
  MarkdownMathRenderer,
  type MediaAsset,
  type VisualizerConfig,
} from '@/components/MarkdownMathRenderer';
import { getApiBaseUrl } from '@/lib/api';
import { createClient } from '@/lib/supabase/client';

interface VisibleTestCase {
  id: string;
  input_data: string;
  expected_output: string;
  explanation: string | null;
  order_index: number;
}

interface ExamQuestionItem {
  marks: number;
  order_index: number;
  questions: {
    id: string;
    title: string;
    difficulty: string;
    execution_mode?: string;
    company_name?: string | null;
    company_tags?: string[];
    tags?: string[];
    allowed_languages?: string[];
    visualizer_config?: VisualizerConfig | null;
    question_versions?: Array<{
      problem_statement: string;
      input_format: string;
      output_format: string;
      constraints_text: string;
      sample_explanation?: string | null;
      starter_code?: Record<string, string>;
      time_limit_ms?: number;
      memory_limit_kb?: number;
    }>;
    question_examples?: Array<{
      id: string;
      example_number: number;
      input_text: string;
      output_text: string;
      explanation?: string | null;
    }>;
    question_hints?: Array<{
      id: string;
      hint_number: number;
      content_markdown: string;
    }>;
    question_media?: MediaAsset[];
    test_cases?: VisibleTestCase[];
  };
}

interface SubmissionHistoryRow {
  id: string;
  question_id: string;
  language: string;
  submission_type: string;
  status: string;
  created_at: string;
  execution_results?: {
    verdict?: string;
    passed_test_cases?: number;
    total_test_cases?: number;
    execution_time_ms?: number | null;
    memory_kb?: number | null;
  } | null;
}

interface SampleCaseResult {
  index: number;
  passed: boolean;
  verdict: string;
  actualOutput: string | null;
  expectedOutput: string;
  timeMs: number | null;
}

interface ExecutionResultPayload {
  verdict?: string;
  passed_test_cases?: number;
  total_test_cases?: number;
  execution_time_ms?: number | null;
  memory_kb?: number | null;
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  sample_case_results?: SampleCaseResult[];
}

const DEFAULT_TEMPLATES: Record<SupportedLanguageId, string> = {
  c: '#include <stdio.h>\n\nint main() {\n    return 0;\n}\n',
  cpp: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    return 0;\n}\n',
  java: 'public class Main {\n    public static void main(String[] args) {\n    }\n}\n',
  python: 'def solve():\n    pass\n\nif __name__ == "__main__":\n    solve()\n',
  javascript: 'function solve() {\n}\nsolve();\n',
};

export function ExamWorkspaceClient({
  exam,
  questions,
  initialSession,
  initialSubmissions = [],
}: {
  exam: { id: string; title: string; duration_minutes: number; total_marks: number };
  questions: ExamQuestionItem[];
  initialSession: { id: string; expires_at: string | null; status: string } | null;
  initialSubmissions?: SubmissionHistoryRow[];
}) {
  const router = useRouter();
  const [sessionId, setSessionId] = useState<string | null>(initialSession?.id ?? null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [language, setLanguage] = useState<SupportedLanguageId>('python');
  const [codeByKey, setCodeByKey] = useState<Record<string, string>>({});
  const [reviewFlags, setReviewFlags] = useState<Record<string, boolean>>({});
  const [customInput, setCustomInput] = useState('');
  const [useCustomInput, setUseCustomInput] = useState(false);
  const [consoleTab, setConsoleTab] = useState<'results' | 'custom' | 'history'>('results');
  const [lastResult, setLastResult] = useState<ExecutionResultPayload | null>(null);
  const [outputError, setOutputError] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionHistoryRow[]>(initialSubmissions);
  const [busy, setBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(exam.duration_minutes * 60);
  const [leftWidthPct, setLeftWidthPct] = useState(44);
  const [fullscreenEditor, setFullscreenEditor] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<string>('');
  const draggingRef = useRef(false);

  const normalizedQuestions = useMemo(
    () =>
      questions.map((eq) => ({
        id: eq.questions.id,
        title: eq.questions.title,
        difficulty: eq.questions.difficulty,
        executionMode: eq.questions.execution_mode ?? 'STANDARD_INPUT_OUTPUT',
        companyName: eq.questions.company_name ?? null,
        companyTags: eq.questions.company_tags ?? [],
        tags: eq.questions.tags ?? [],
        allowedLanguages: eq.questions.allowed_languages ?? ['c', 'cpp', 'java', 'python', 'javascript'],
        visualizerConfig: eq.questions.visualizer_config ?? null,
        marks: eq.marks,
        version: eq.questions.question_versions?.[0],
        examples: eq.questions.question_examples ?? [],
        hints: eq.questions.question_hints ?? [],
        media: eq.questions.question_media ?? [],
        samples: (eq.questions.test_cases ?? []).sort((a, b) => a.order_index - b.order_index),
      })),
    [questions],
  );

  const activeQuestion = normalizedQuestions[currentIdx];

  const getStarter = (qId: string, lang: SupportedLanguageId) => {
    const q = normalizedQuestions.find((item) => item.id === qId);
    const starterMap = q?.version?.starter_code ?? {};
    if (starterMap[lang]) return starterMap[lang];
    return DEFAULT_TEMPLATES[lang] ?? '';
  };

  const editorKey = activeQuestion ? `${activeQuestion.id}:${language}` : '';
  const currentCode =
    activeQuestion && codeByKey[editorKey] !== undefined
      ? codeByKey[editorKey]
      : activeQuestion
        ? getStarter(activeQuestion.id, language)
        : '';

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

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingRef.current) return;
      const pct = Math.min(70, Math.max(25, (e.clientX / window.innerWidth) * 100));
      setLeftWidthPct(pct);
    };
    const onUp = () => {
      draggingRef.current = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const getToken = async () => {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? '';
  };

  const ensureSession = async () => {
    if (sessionId) return sessionId;
    const token = await getToken();
    const baseUrl = getApiBaseUrl();
    const res = await fetch(`${baseUrl}/api/v1/exams/${exam.id}/sessions/start`, {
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

  const handleAutosave = async (source: string) => {
    if (!sessionId || !activeQuestion) return;
    try {
      const token = await getToken();
      const baseUrl = getApiBaseUrl();
      await fetch(`${baseUrl}/api/v1/exams/sessions/${sessionId}/autosave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          questionId: activeQuestion.id,
          language,
          sourceCode: source,
          markedForReview: Boolean(reviewFlags[activeQuestion.id]),
        }),
      });
      setAutosaveStatus(`Saved ${new Date().toLocaleTimeString()}`);
    } catch {
      // silent autosave fallback
    }
  };

  const handleExecute = async (submissionType: 'run' | 'submit') => {
    if (!activeQuestion) return;
    setBusy(true);
    setOutputError(null);
    setConsoleTab('results');
    try {
      const sid = await ensureSession();
      const token = await getToken();
      const baseUrl = getApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/v1/execution/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          sessionId: sid,
          questionId: activeQuestion.id,
          language,
          sourceCode: currentCode,
          submissionType,
          customInput: submissionType === 'run' && useCustomInput ? customInput : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? 'Execution failed');
      const r = data.result as ExecutionResultPayload | null;
      setLastResult(r);
      if (data.submission) {
        setSubmissions((prev) => [
          {
            ...data.submission,
            execution_results: r ?? undefined,
          },
          ...prev,
        ]);
      }
    } catch (err) {
      setOutputError(err instanceof Error ? err.message : 'Execution failed');
    } finally {
      setBusy(false);
    }
  };

  const handleFinalSubmit = async (autoSubmitted = false) => {
    setBusy(true);
    try {
      const sid = await ensureSession();
      const token = await getToken();
      const baseUrl = getApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/v1/exams/sessions/${sid}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ autoSubmitted }),
      });
      if (res.ok) {
        router.push('/dashboard/student?tab=results');
      }
    } finally {
      setBusy(false);
    }
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-100">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <span className="font-bold text-blue-400">BIGOLABS RANKR</span>
          <span className="text-xs text-slate-400">{exam.title}</span>
          <div className="hidden items-center gap-1 md:flex">
            {normalizedQuestions.map((q, idx) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurrentIdx(idx)}
                className={`h-7 min-w-7 rounded-lg px-2 text-xs font-semibold ${
                  idx === currentIdx
                    ? 'bg-blue-600 text-white'
                    : reviewFlags[q.id]
                      ? 'bg-amber-600/30 text-amber-300'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {autosaveStatus && <span className="text-[11px] text-slate-400">{autosaveStatus}</span>}
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1 font-mono text-xs text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {mins}:{secs}
          </div>
          <button
            type="button"
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            className="rounded-lg border border-slate-700 p-1.5 text-xs disabled:opacity-40"
            title="Previous Question"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={currentIdx >= normalizedQuestions.length - 1}
            onClick={() => setCurrentIdx((i) => Math.min(normalizedQuestions.length - 1, i + 1))}
            className="rounded-lg border border-slate-700 p-1.5 text-xs disabled:opacity-40"
            title="Next Question"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => handleFinalSubmit(false)}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Finish Exam
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {!fullscreenEditor && (
          <aside
            style={{ width: `${leftWidthPct}%` }}
            className="overflow-y-auto border-r border-slate-800 bg-slate-900/50 p-5"
          >
            {activeQuestion && (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold">
                      {currentIdx + 1}. {activeQuestion.title}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                          activeQuestion.difficulty === 'easy'
                            ? 'bg-emerald-950 text-emerald-300'
                            : activeQuestion.difficulty === 'medium'
                              ? 'bg-amber-950 text-amber-300'
                              : 'bg-red-950 text-red-300'
                        }`}
                      >
                        {activeQuestion.difficulty}
                      </span>
                      <span className="rounded-full bg-blue-950 px-2.5 py-0.5 font-semibold text-blue-300">
                        {activeQuestion.marks} marks
                      </span>
                      <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-slate-300">
                        {activeQuestion.executionMode === 'FUNCTION_BASED' ? 'Function Mode' : 'Standard I/O'}
                      </span>
                      {activeQuestion.companyName && (
                        <span className="rounded-full bg-indigo-950 px-2.5 py-0.5 text-indigo-300">
                          {activeQuestion.companyName}
                        </span>
                      )}
                      {activeQuestion.tags.map((t) => (
                        <span key={t} className="rounded-full bg-slate-800 px-2 py-0.5 text-slate-400">
                          #{t}
                        </span>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setReviewFlags((p) => ({ ...p, [activeQuestion.id]: !p[activeQuestion.id] }))
                    }
                    className={`flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs ${
                      reviewFlags[activeQuestion.id]
                        ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                        : 'border-slate-700 text-slate-400'
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    {reviewFlags[activeQuestion.id] ? 'Flagged' : 'Review'}
                  </button>
                </div>

                <div className="text-slate-200">
                  <MarkdownMathRenderer
                    content={activeQuestion.version?.problem_statement ?? ''}
                    media={activeQuestion.media}
                  />
                </div>

                <DataStructureVisualizer config={activeQuestion.visualizerConfig} />

                {activeQuestion.version?.input_format && (
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Input Format</div>
                    <p className="mt-1 whitespace-pre-wrap text-xs text-slate-300">{activeQuestion.version.input_format}</p>
                  </div>
                )}

                {activeQuestion.version?.output_format && (
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Output Format</div>
                    <p className="mt-1 whitespace-pre-wrap text-xs text-slate-300">{activeQuestion.version.output_format}</p>
                  </div>
                )}

                {(activeQuestion.examples.length > 0 || activeQuestion.samples.length > 0) && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Examples</div>
                    {activeQuestion.examples.length > 0
                      ? activeQuestion.examples.map((ex, idx) => (
                          <div key={ex.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs">
                            <div className="mb-1 text-[11px] font-semibold text-slate-400">Example {ex.example_number || idx + 1}</div>
                            <div className="text-slate-300"><span className="text-slate-500">Input:</span> {ex.input_text}</div>
                            <div className="mt-1 text-emerald-300"><span className="text-slate-500">Output:</span> {ex.output_text}</div>
                            {ex.explanation && <div className="mt-1 font-sans text-slate-400">{ex.explanation}</div>}
                          </div>
                        ))
                      : activeQuestion.samples.map((tc, idx) => (
                          <div key={tc.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs">
                            <div className="mb-1 text-[11px] font-semibold text-slate-400">Example {idx + 1}</div>
                            <div className="text-slate-300"><span className="text-slate-500">Input:</span> {tc.input_data}</div>
                            <div className="mt-1 text-emerald-300"><span className="text-slate-500">Output:</span> {tc.expected_output}</div>
                            {tc.explanation && <div className="mt-1 font-sans text-slate-400">{tc.explanation}</div>}
                          </div>
                        ))}
                  </div>
                )}

                {activeQuestion.hints.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
                      <Lightbulb className="h-3.5 w-3.5" /> Hints ({activeQuestion.hints.length})
                    </div>
                    {activeQuestion.hints.map((h) => (
                      <details key={h.id} className="rounded-xl border border-slate-800 bg-slate-950 p-2.5 text-xs">
                        <summary className="cursor-pointer font-semibold text-slate-300">Hint {h.hint_number}</summary>
                        <div className="mt-2 text-slate-400">{h.content_markdown}</div>
                      </details>
                    ))}
                  </div>
                )}

                {activeQuestion.version?.sample_explanation && (
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Explanation</div>
                    <p className="mt-1 whitespace-pre-wrap text-xs text-slate-300">{activeQuestion.version.sample_explanation}</p>
                  </div>
                )}

                {activeQuestion.version?.constraints_text && (
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Constraints</div>
                    <pre className="mt-1 whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-slate-300">
                      {activeQuestion.version.constraints_text}
                    </pre>
                  </div>
                )}

                <div className="text-[11px] text-slate-500">
                  Time Limit: {activeQuestion.version?.time_limit_ms ?? 2000} ms • Memory Limit:{' '}
                  {Math.round((activeQuestion.version?.memory_limit_kb ?? 262144) / 1024)} MB
                </div>
              </div>
            )}
          </aside>
        )}

        {!fullscreenEditor && (
          <div
            onMouseDown={() => {
              draggingRef.current = true;
            }}
            className="w-1.5 cursor-col-resize bg-slate-800 hover:bg-blue-600"
            title="Drag to resize panels"
          />
        )}

        <main className="flex flex-1 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-4 py-2">
            <div className="flex items-center gap-2">
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguageId)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100"
              >
                {SUPPORTED_LANGUAGES.filter(
                  (l) => !activeQuestion || activeQuestion.allowedLanguages.includes(l.id),
                ).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!activeQuestion) return;
                  setCodeByKey((p) => ({
                    ...p,
                    [editorKey]: getStarter(activeQuestion.id, language),
                  }));
                }}
                className="flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                title="Reset starter code"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(currentCode)}
                className="flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                title="Copy code"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
              <button
                type="button"
                onClick={() => setFullscreenEditor((v) => !v)}
                className="flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                title="Toggle Fullscreen Editor"
              >
                {fullscreenEditor ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExecute('run')}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium hover:bg-slate-700 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 text-emerald-400" />
                Run Code
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExecute('submit')}
                className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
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
              language={language === 'cpp' || language === 'c' ? 'cpp' : language}
              value={currentCode}
              onChange={(val) => {
                const next = val ?? '';
                setCodeByKey((prev) => ({ ...prev, [editorKey]: next }));
                if (sessionId) void handleAutosave(next);
              }}
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                automaticLayout: true,
                scrollBeyondLastLine: false,
              }}
            />
          </div>

          <div className="border-t border-slate-800 bg-slate-900">
            <div className="flex items-center gap-4 border-b border-slate-800 px-4 py-1.5 text-xs">
              <button
                type="button"
                onClick={() => setConsoleTab('results')}
                className={`font-semibold ${consoleTab === 'results' ? 'text-blue-400' : 'text-slate-400'}`}
              >
                Test Results
              </button>
              <button
                type="button"
                onClick={() => setConsoleTab('custom')}
                className={`font-semibold ${consoleTab === 'custom' ? 'text-blue-400' : 'text-slate-400'}`}
              >
                Custom Input
              </button>
              <button
                type="button"
                onClick={() => setConsoleTab('history')}
                className={`font-semibold ${consoleTab === 'history' ? 'text-blue-400' : 'text-slate-400'}`}
              >
                Submissions ({submissions.filter((s) => s.question_id === activeQuestion?.id).length})
              </button>
            </div>

            <div className="h-44 overflow-y-auto p-3 text-xs">
              {consoleTab === 'custom' && (
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-slate-300">
                    <input
                      type="checkbox"
                      checked={useCustomInput}
                      onChange={(e) => setUseCustomInput(e.target.checked)}
                    />
                    Run with custom stdin instead of sample test cases
                  </label>
                  <textarea
                    rows={4}
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder="Enter custom input..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2 font-mono text-xs text-slate-200"
                  />
                </div>
              )}

              {consoleTab === 'results' && (
                <div className="space-y-2 font-mono">
                  {outputError && <div className="rounded-lg bg-red-950/60 p-2.5 text-red-300">{outputError}</div>}
                  {!outputError && !lastResult && (
                    <div className="text-slate-400">Run or submit your code to view sandbox results.</div>
                  )}
                  {lastResult && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-semibold uppercase ${
                            lastResult.verdict === 'accepted'
                              ? 'bg-emerald-950 text-emerald-300'
                              : 'bg-red-950 text-red-300'
                          }`}
                        >
                          {lastResult.verdict}
                        </span>
                        <span>Passed: {lastResult.passed_test_cases}/{lastResult.total_test_cases}</span>
                        <span>Time: {lastResult.execution_time_ms ?? 0} ms</span>
                        <span>Memory: {lastResult.memory_kb ?? 0} KB</span>
                      </div>
                      {lastResult.compile_output && (
                        <pre className="whitespace-pre-wrap rounded-lg bg-red-950/50 p-2 text-red-300">
                          Compile Error: {lastResult.compile_output}
                        </pre>
                      )}
                      {lastResult.stderr && (
                        <pre className="whitespace-pre-wrap rounded-lg bg-amber-950/50 p-2 text-amber-300">
                          Runtime Error: {lastResult.stderr}
                        </pre>
                      )}
                      {lastResult.stdout && (
                        <pre className="whitespace-pre-wrap rounded-lg bg-slate-950 p-2 text-slate-200">
                          Stdout: {lastResult.stdout}
                        </pre>
                      )}
                      {(lastResult.sample_case_results ?? []).map((sc) => (
                        <div key={sc.index} className="rounded-lg border border-slate-800 bg-slate-950 p-2">
                          <span className={sc.passed ? 'text-emerald-400' : 'text-red-400'}>
                            Case #{sc.index}: {sc.verdict}
                          </span>{' '}
                          • Expected: {sc.expectedOutput} • Actual: {sc.actualOutput ?? '—'}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {consoleTab === 'history' && (
                <div className="space-y-1.5">
                  {submissions
                    .filter((s) => s.question_id === activeQuestion?.id)
                    .map((s) => (
                      <div key={s.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5">
                        <span>{s.language.toUpperCase()} • {s.submission_type}</span>
                        <span>{s.execution_results?.verdict ?? s.status} ({s.execution_results?.passed_test_cases ?? 0}/{s.execution_results?.total_test_cases ?? 0})</span>
                        <span className="text-slate-500">{new Date(s.created_at).toLocaleTimeString()}</span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
