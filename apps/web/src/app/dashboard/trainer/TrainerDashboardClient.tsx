'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Code2,
  Copy,
  Download,
  Edit3,
  Eye,
  GraduationCap,
  Layers,
  PlusCircle,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
  Users,
} from 'lucide-react';
import type { Database } from '@bigolabs/shared';
import { DashboardShell, type NavItem } from '@/components/DashboardShell';
import { ProfileSettingsCard } from '@/components/ProfileSettingsCard';
import { StatCard } from '@/components/StatCard';
import { apiDownload, apiRequest, apiUpload } from '@/lib/api';

type QuestionRow = Database['public']['Tables']['questions']['Row'] & {
  question_versions?: Database['public']['Tables']['question_versions']['Row'][];
  test_cases?: Database['public']['Tables']['test_cases']['Row'][];
};
type Exam = Database['public']['Tables']['exams']['Row'];
type BatchRow = Database['public']['Tables']['batches']['Row'] & {
  batch_members?: Array<{ id: string; member_role: string }>;
};
type ProctoringEvent = Database['public']['Tables']['proctoring_events']['Row'];
type TrainerProfile = Database['public']['Tables']['trainer_profiles']['Row'];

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

interface TestCaseDraft {
  inputData: string;
  expectedOutput: string;
  explanation?: string;
}

const VALID_TABS = [
  'overview',
  'batches',
  'students',
  'question-bank',
  'bulk-import',
  'create-exam',
  'scheduled-exams',
  'assign-exam',
  'live-monitoring',
  'submissions',
  'results',
  'publish-results',
  'analytics',
  'profile',
];

const COMPANY_OPTIONS = ['Google', 'Amazon', 'Microsoft', 'Infosys', 'TCS', 'Wipro', 'Accenture', 'Flipkart', 'Meta', 'Other'];
const LANGUAGE_OPTIONS = ['python', 'cpp', 'java', 'javascript', 'c'];

export function TrainerDashboardClient({
  userId,
  userEmail,
  fullName,
  phone,
  avatarUrl,
  trainerProfile,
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
  trainerProfile: TrainerProfile | null;
  organizations: Array<{ name: string; orgType: string }>;
  trainerBatches: Array<{ name: string; code: string; role: string }>;
  organizationId: string | null;
  initialQuestions: QuestionRow[];
  initialExams: Exam[];
  initialBatches: BatchRow[];
  initialEvents: ProctoringEvent[];
  initialStudents: StudentRow[];
  initialSubmissions: SubmissionRow[];
  initialResults: ResultRow[];
}) {
  const [activeSection, setActiveSection] = useState('overview');
  const [questions, setQuestions] = useState<QuestionRow[]>(initialQuestions);
  const [exams, setExams] = useState<Exam[]>(initialExams);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Question Bank filters & modals
  const [qbSearch, setQbSearch] = useState('');
  const [qbDifficulty, setQbDifficulty] = useState('all');
  const [qbCompany, setQbCompany] = useState('all');
  const [qbLanguage, setQbLanguage] = useState('all');
  const [qbExecutionMode, setQbExecutionMode] = useState('all');
  const [qbTopic, setQbTopic] = useState('');
  const [qbSort, setQbSort] = useState<'newest' | 'oldest' | 'difficulty'>('newest');
  const [qbIncludeArchived, setQbIncludeArchived] = useState(false);
  const [qbPage, setQbPage] = useState(1);
  const [showAddQuestion, setShowAddQuestion] = useState(false);
  const [previewQuestion, setPreviewQuestion] = useState<QuestionRow | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<QuestionRow | null>(null);

  // Add Question form
  const [qTitle, setQTitle] = useState('');
  const [qDifficulty, setQDifficulty] = useState<'easy' | 'medium' | 'hard'>('easy');
  const [qExecutionMode, setQExecutionMode] = useState<'STANDARD_INPUT_OUTPUT' | 'FUNCTION_BASED'>('STANDARD_INPUT_OUTPUT');
  const [qFnName, setQFnName] = useState('solve');
  const [qFnReturnType, setQFnReturnType] = useState<'int' | 'double' | 'bool' | 'string' | 'int[]' | 'string[]' | 'int[][]' | 'void'>('int');
  const [qFnParams, setQFnParams] = useState<Array<{ name: string; type: 'int' | 'double' | 'bool' | 'string' | 'int[]' | 'string[]' | 'int[][]' }>>([
    { name: 'nums', type: 'int[]' },
  ]);
  const [aiNotes, setAiNotes] = useState<string[]>([]);
  const [qMarks, setQMarks] = useState(20);

  // Bulk Import state
  const [importPreview, setImportPreview] = useState<{
    organizationId: string;
    fileName: string;
    fileFormat: string;
    totalCount: number;
    validCount: number;
    invalidCount: number;
    validQuestions: unknown[];
    invalidRows: Array<{ rowNumber: number; title: string; errors: string[] }>;
  } | null>(null);
  const [importHistory, setImportHistory] = useState<Array<{
    id: string;
    file_name: string;
    file_format: string;
    status: string;
    total_count: number;
    success_count: number;
    failed_count: number;
    created_at: string;
    profiles?: { full_name?: string; email?: string } | null;
  }>>([]);
  const [importBusy, setImportBusy] = useState(false);
  const [qStatement, setQStatement] = useState('');
  const [qInputFormat, setQInputFormat] = useState('');
  const [qOutputFormat, setQOutputFormat] = useState('');
  const [qConstraints, setQConstraints] = useState('');
  const [qExplanation, setQExplanation] = useState('');
  const [qCompany, setQCompany] = useState('');
  const [qSourceRef, setQSourceRef] = useState('');
  const [qSourceVerified, setQSourceVerified] = useState(false);
  const [qTopics, setQTopics] = useState('');
  const [qLanguages, setQLanguages] = useState<string[]>(['python', 'cpp', 'java']);
  const [qTimeLimitMs, setQTimeLimitMs] = useState(2000);
  const [qMemoryLimitKb, setQMemoryLimitKb] = useState(262144);
  const [visibleCases, setVisibleCases] = useState<TestCaseDraft[]>([{ inputData: '', expectedOutput: '', explanation: '' }]);
  const [hiddenCases, setHiddenCases] = useState<TestCaseDraft[]>([{ inputData: '', expectedOutput: '' }]);

  // Edit Question modal fields
  const [editTitle, setEditTitle] = useState('');
  const [editDiff, setEditDiff] = useState<'easy' | 'medium' | 'hard'>('easy');
  const [editMarks, setEditMarks] = useState(20);
  const [editCompany, setEditCompany] = useState('');
  const [editSourceVerified, setEditSourceVerified] = useState(false);

  // Multi-step Exam Builder
  const [examStep, setExamStep] = useState<1 | 2 | 3 | 4>(1);
  const [eTitle, setETitle] = useState('');
  const [eDescription, setEDescription] = useState('');
  const [eInstitution, setEInstitution] = useState('');
  const [eCourse, setECourse] = useState('');
  const [eSemester, setESemester] = useState('');
  const [eDuration, setEDuration] = useState(90);
  const [eMaxAttempts, setEMaxAttempts] = useState(1);
  const [eNegMarking, setENegMarking] = useState(0);
  const [eRandomize, setERandomize] = useState(false);
  const [eAutoSubmit, setEAutoSubmit] = useState(true);
  const [eRequireDesktop, setERequireDesktop] = useState(true);
  const [eLanguages, setELanguages] = useState<string[]>(['python', 'cpp', 'java']);
  const [eStartsAt, setEStartsAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [eEndsAt, setEEndsAt] = useState(() => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16));
  const [eSelectedQuestions, setESelectedQuestions] = useState<Array<{ questionId: string; title: string; difficulty: string; marks: number }>>([]);
  const [eBatchIds, setEBatchIds] = useState<string[]>(initialBatches[0]?.id ? [initialBatches[0].id] : []);
  const [builderSearch, setBuilderSearch] = useState('');
  const [builderDiff, setBuilderDiff] = useState('all');

  // Assign Exam tab
  const [assignExamId, setAssignExamId] = useState(initialExams[0]?.id ?? '');
  const [assignBatchIds, setAssignBatchIds] = useState<string[]>([]);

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
    { id: 'question-bank', label: 'Question Bank', icon: <BookOpen className="h-4 w-4" />, badge: questions.filter((q) => !q.is_archived).length },
    { id: 'bulk-import', label: 'Bulk Import', icon: <Upload className="h-4 w-4" /> },
    { id: 'create-exam', label: 'Create Exam', icon: <PlusCircle className="h-4 w-4" /> },
    { id: 'scheduled-exams', label: 'Scheduled Exams', icon: <CalendarClock className="h-4 w-4" />, badge: exams.length },
    { id: 'assign-exam', label: 'Assign Exam', icon: <Users className="h-4 w-4" /> },
    { id: 'live-monitoring', label: 'Live Monitoring', icon: <Eye className="h-4 w-4" />, badge: initialEvents.length },
    { id: 'submissions', label: 'Submissions', icon: <Code2 className="h-4 w-4" /> },
    { id: 'results', label: 'Results', icon: <Award className="h-4 w-4" /> },
    { id: 'publish-results', label: 'Publish Results', icon: <Send className="h-4 w-4" /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'profile', label: 'Profile', icon: <User className="h-4 w-4" /> },
  ];

  const refreshQuestions = async () => {
    try {
      const rows = await apiRequest<QuestionRow[]>(
        `/questions?includeArchived=${qbIncludeArchived ? 'true' : 'false'}`,
      );
      setQuestions(rows);
    } catch {
      // Keep current list on transient network error
    }
  };

  const filteredQuestions = useMemo(() => {
    const qLower = qbSearch.trim().toLowerCase();
    const topicLower = qbTopic.trim().toLowerCase();
    const list = questions.filter((q) => {
      if (!qbIncludeArchived && q.is_archived) return false;
      if (qbDifficulty !== 'all' && q.difficulty !== qbDifficulty) return false;
      if (qbExecutionMode !== 'all' && (q.execution_mode ?? 'STANDARD_INPUT_OUTPUT') !== qbExecutionMode) return false;
      if (qbCompany !== 'all' && !(q.company_name ?? '').toLowerCase().includes(qbCompany.toLowerCase())) return false;
      if (qbLanguage !== 'all' && !(q.allowed_languages ?? []).includes(qbLanguage)) return false;
      if (topicLower && !(q.tags ?? []).some((t) => t.toLowerCase().includes(topicLower))) return false;
      if (
        qLower &&
        !q.title.toLowerCase().includes(qLower) &&
        !(q.company_name ?? '').toLowerCase().includes(qLower) &&
        !(q.tags ?? []).some((t) => t.toLowerCase().includes(qLower))
      ) {
        return false;
      }
      return true;
    });

    if (qbSort === 'oldest') {
      return [...list].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    }
    if (qbSort === 'difficulty') {
      const rank: Record<string, number> = { easy: 1, medium: 2, hard: 3 };
      return [...list].sort((a, b) => (rank[a.difficulty] ?? 9) - (rank[b.difficulty] ?? 9));
    }
    return [...list].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [questions, qbSearch, qbDifficulty, qbExecutionMode, qbCompany, qbLanguage, qbTopic, qbSort, qbIncludeArchived]);

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / pageSize));
  const pagedQuestions = filteredQuestions.slice((qbPage - 1) * pageSize, qbPage * pageSize);

  const loadImportHistory = async () => {
    try {
      const rows = await apiRequest<typeof importHistory>('/questions/import/history');
      setImportHistory(rows);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (activeSection === 'bulk-import') void loadImportHistory();
  }, [activeSection]);

  const handleAiAssist = async () => {
    if (!qTitle.trim() || !qStatement.trim()) {
      setStatusMsg({ type: 'error', text: 'Enter a title and problem statement first for AI Assist.' });
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{
        formattedStatement: string;
        suggestedTopics: string[];
        suggestedDifficulty: 'easy' | 'medium' | 'hard';
        qualityNotes: string[];
      }>('/ai/assist-question', {
        method: 'POST',
        body: {
          organizationId: organizationId ?? undefined,
          title: qTitle,
          problemStatement: qStatement,
          functionSignature:
            qExecutionMode === 'FUNCTION_BASED'
              ? { functionName: qFnName, returnType: qFnReturnType, parameters: qFnParams }
              : undefined,
        },
      });
      setQStatement(res.formattedStatement);
      setQTopics(res.suggestedTopics.join(', '));
      setQDifficulty(res.suggestedDifficulty);
      setQMarks(res.suggestedDifficulty === 'easy' ? 20 : res.suggestedDifficulty === 'medium' ? 30 : 50);
      setAiNotes(res.qualityNotes ?? []);
      setStatusMsg({ type: 'success', text: 'AI suggestions applied. Please review before saving.' });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'AI Assist failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      const created = await apiRequest<QuestionRow>('/questions', {
        method: 'POST',
        body: {
          organizationId: organizationId ?? undefined,
          title: qTitle,
          problemStatement: qStatement,
          inputFormat: qInputFormat || undefined,
          outputFormat: qOutputFormat || undefined,
          constraintsText: qConstraints || undefined,
          sampleExplanation: qExplanation || undefined,
          difficulty: qDifficulty,
          executionMode: qExecutionMode,
          functionSignature:
            qExecutionMode === 'FUNCTION_BASED'
              ? { functionName: qFnName, returnType: qFnReturnType, parameters: qFnParams }
              : undefined,
          defaultMarks: qMarks,
          allowedLanguages: qLanguages,
          tags: qTopics
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          companyName: qCompany || undefined,
          sourceReference: qSourceRef || undefined,
          isSourceVerified: qSourceVerified,
          timeLimitMs: qTimeLimitMs,
          memoryLimitKb: qMemoryLimitKb,
          visibleTestCases: visibleCases.filter((tc) => tc.inputData || tc.expectedOutput),
          hiddenTestCases: hiddenCases.filter((tc) => tc.inputData || tc.expectedOutput),
        },
      });
      setQuestions((prev) => [created, ...prev]);
      setQTitle('');
      setQStatement('');
      setQInputFormat('');
      setQOutputFormat('');
      setQConstraints('');
      setQExplanation('');
      setQCompany('');
      setQSourceRef('');
      setQSourceVerified(false);
      setQTopics('');
      setVisibleCases([{ inputData: '', expectedOutput: '', explanation: '' }]);
      setHiddenCases([{ inputData: '', expectedOutput: '' }]);
      setShowAddQuestion(false);
      setStatusMsg({ type: 'success', text: `Question "${created.title}" added to Question Bank.` });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create question' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQuestion) return;
    setBusy(true);
    try {
      const updated = await apiRequest<QuestionRow>(`/questions/${editingQuestion.id}`, {
        method: 'PATCH',
        body: {
          title: editTitle,
          difficulty: editDiff,
          defaultMarks: editMarks,
          companyName: editCompany || null,
          isSourceVerified: editSourceVerified,
        },
      });
      setQuestions((prev) => prev.map((q) => (q.id === updated.id ? { ...q, ...updated } : q)));
      setEditingQuestion(null);
      setStatusMsg({ type: 'success', text: `Updated question "${updated.title}".` });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Update failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicateQuestion = async (id: string) => {
    setBusy(true);
    try {
      const copy = await apiRequest<QuestionRow>(`/questions/${id}/duplicate`, { method: 'POST', body: {} });
      setQuestions((prev) => [copy, ...prev]);
      setStatusMsg({ type: 'success', text: `Duplicated as "${copy.title}".` });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Duplicate failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleArchiveQuestion = async (q: QuestionRow) => {
    setBusy(true);
    try {
      const updated = await apiRequest<QuestionRow>(`/questions/${q.id}`, {
        method: 'PATCH',
        body: { isArchived: !q.is_archived },
      });
      setQuestions((prev) => prev.map((item) => (item.id === q.id ? { ...item, ...updated } : item)));
      setStatusMsg({
        type: 'success',
        text: updated.is_archived ? `Archived "${q.title}".` : `Restored "${q.title}".`,
      });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Archive toggle failed' });
    } finally {
      setBusy(false);
    }
  };

  const totalExamMarks = useMemo(
    () => eSelectedQuestions.reduce((sum, q) => sum + Number(q.marks || 0), 0),
    [eSelectedQuestions],
  );

  const toggleBuilderQuestion = (q: QuestionRow) => {
    setESelectedQuestions((prev) => {
      if (prev.some((item) => item.questionId === q.id)) {
        return prev.filter((item) => item.questionId !== q.id);
      }
      return [...prev, { questionId: q.id, title: q.title, difficulty: q.difficulty, marks: q.default_marks }];
    });
  };

  const moveBuilderQuestion = (idx: number, dir: -1 | 1) => {
    setESelectedQuestions((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleBuildExam = async (targetStatus: 'draft' | 'scheduled' | 'active') => {
    if (!eTitle.trim() || eSelectedQuestions.length === 0) {
      setStatusMsg({ type: 'error', text: 'Provide an exam title and select at least one question.' });
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const exam = await apiRequest<Exam>('/exams', {
        method: 'POST',
        body: {
          organizationId: organizationId ?? undefined,
          title: eTitle,
          description: eDescription || undefined,
          institutionName: eInstitution || undefined,
          courseDegree: eCourse || undefined,
          semesterYear: eSemester || undefined,
          durationMinutes: eDuration,
          totalMarks: totalExamMarks,
          startsAt: new Date(eStartsAt).toISOString(),
          endsAt: new Date(eEndsAt).toISOString(),
          maxAttempts: eMaxAttempts,
          allowedLanguages: eLanguages,
          negativeMarkingPercent: eNegMarking,
          randomizeQuestions: eRandomize,
          autoSubmitOnTimeout: eAutoSubmit,
          requireDesktopApp: eRequireDesktop,
          status: targetStatus,
          questions: eSelectedQuestions.map((q, idx) => ({
            questionId: q.questionId,
            marks: q.marks,
            orderIndex: idx,
          })),
          batchIds: eBatchIds,
        },
      });
      setExams((prev) => [exam, ...prev]);
      setAssignExamId(exam.id);
      setETitle('');
      setEDescription('');
      setESelectedQuestions([]);
      setExamStep(1);
      setStatusMsg({
        type: 'success',
        text: `Examination "${exam.title}" (${exam.total_marks} marks) saved as ${exam.status}.`,
      });
      setActiveSection('scheduled-exams');
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create exam' });
    } finally {
      setBusy(false);
    }
  };

  const selectedAssignStudentCount = useMemo(() => {
    return initialBatches
      .filter((b) => assignBatchIds.includes(b.id))
      .reduce((sum, b) => sum + (b.batch_members?.filter((m) => m.member_role === 'student').length ?? 0), 0);
  }, [initialBatches, assignBatchIds]);

  const handleAssignExamToBatches = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignExamId || assignBatchIds.length === 0) {
      setStatusMsg({ type: 'error', text: 'Select an exam and at least one batch.' });
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ examId: string; assignedBatchCount: number; assignedStudentsCount: number }>(
        `/exams/${assignExamId}/assign`,
        { method: 'POST', body: { batchIds: assignBatchIds } },
      );
      setStatusMsg({
        type: 'success',
        text: `Assigned exam to ${res.assignedBatchCount} batch(es) (${res.assignedStudentsCount} student notifications sent).`,
      });
      setAssignBatchIds([]);
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to assign exam' });
    } finally {
      setBusy(false);
    }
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
        <div
          className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
            statusMsg.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {activeSection === 'overview' && (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="My Batches" value={initialBatches.length} hint="Assigned cohorts" tone="blue" icon={<CheckSquare className="h-5 w-5" />} />
            <StatCard label="Question Bank" value={questions.filter((q) => !q.is_archived).length} hint="Active challenges" tone="indigo" icon={<BookOpen className="h-5 w-5" />} />
            <StatCard label="Examinations" value={exams.length} hint="Scheduled & drafts" tone="emerald" icon={<CalendarClock className="h-5 w-5" />} />
            <StatCard label="Proctoring Events" value={initialEvents.length} hint="Timeline flags" tone="amber" icon={<Eye className="h-5 w-5" />} />
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            <button type="button" onClick={() => { setActiveSection('question-bank'); setShowAddQuestion(true); }} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-sm font-bold text-blue-600">+ Add Question</div>
              <div className="mt-1 text-xs text-slate-500">Company tags, visible &amp; hidden tests</div>
            </button>
            <button type="button" onClick={() => setActiveSection('create-exam')} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-sm font-bold text-blue-600">+ Exam Builder</div>
              <div className="mt-1 text-xs text-slate-500">Multi-step exam creator</div>
            </button>
            <button type="button" onClick={() => setActiveSection('assign-exam')} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-sm font-bold text-blue-600">Assign to Batches</div>
              <div className="mt-1 text-xs text-slate-500">Target cohorts &amp; notify students</div>
            </button>
            <button type="button" onClick={() => setActiveSection('publish-results')} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-sm font-bold text-blue-600">Publish Results</div>
              <div className="mt-1 text-xs text-slate-500">Preview &amp; release scores</div>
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
                <p className="mt-1 text-xs text-slate-500">
                  {[b.institution_name, b.course_degree, b.branch, b.semester_year].filter(Boolean).join(' • ') || b.description || 'Active cohort'}
                </p>
                <div className="mt-2 text-xs text-slate-500">
                  Students: {b.batch_members?.filter((m) => m.member_role === 'student').length ?? 0}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'students' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold">Students ({initialStudents.length})</h2>
            <input
              type="text"
              placeholder="Search students..."
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {initialStudents
              .filter(
                (s) =>
                  !studentSearch.trim() ||
                  s.fullName.toLowerCase().includes(studentSearch.toLowerCase()) ||
                  s.email.toLowerCase().includes(studentSearch.toLowerCase()),
              )
              .map((s) => (
                <div key={s.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <div className="font-medium">{s.fullName || '—'}</div>
                    <div className="text-xs text-slate-500">{s.email}</div>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    {s.status}
                  </span>
                </div>
              ))}
          </div>
        </section>
      )}

      {activeSection === 'question-bank' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Centralized Question Bank</h2>
              <p className="text-xs text-slate-500">Search, filter by company/topic/difficulty, preview test cases, edit, duplicate, or archive.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={refreshQuestions}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Refresh
              </button>
              <button
                type="button"
                onClick={() => setShowAddQuestion((v) => !v)}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                {showAddQuestion ? 'Close Form' : '+ Add Coding Question'}
              </button>
            </div>
          </div>

          {showAddQuestion && (
            <section className="rounded-2xl border border-blue-200/80 bg-white p-6 shadow-xs dark:border-blue-900/50 dark:bg-slate-900/80">
              <h3 className="text-base font-bold">Add Coding Question</h3>
              <form onSubmit={handleCreateQuestion} className="mt-4 space-y-4">
                <div className="grid gap-3 md:grid-cols-4">
                  <input
                    type="text"
                    required
                    placeholder="Question Title *"
                    value={qTitle}
                    onChange={(e) => setQTitle(e.target.value)}
                    className="md:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                  <select
                    value={qDifficulty}
                    onChange={(e) => {
                      const d = e.target.value as 'easy' | 'medium' | 'hard';
                      setQDifficulty(d);
                      setQMarks(d === 'easy' ? 20 : d === 'medium' ? 30 : 50);
                    }}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="easy">Easy (20m)</option>
                    <option value="medium">Medium (30m)</option>
                    <option value="hard">Hard (50m)</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    placeholder="Marks"
                    value={qMarks}
                    onChange={(e) => setQMarks(Number(e.target.value))}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                  <select
                    value={qExecutionMode}
                    onChange={(e) => setQExecutionMode(e.target.value as 'STANDARD_INPUT_OUTPUT' | 'FUNCTION_BASED')}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="STANDARD_INPUT_OUTPUT">Standard I/O</option>
                    <option value="FUNCTION_BASED">Function-Based (LeetCode)</option>
                  </select>
                </div>

                {qExecutionMode === 'FUNCTION_BASED' && (
                  <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20">
                    <div className="text-xs font-bold text-indigo-700 dark:text-indigo-300">Function Signature Builder (auto-generates C++, Java, Python, JS, C starter &amp; driver code)</div>
                    <div className="grid gap-3 md:grid-cols-3">
                      <input type="text" placeholder="Function Name (e.g. twoSum)" value={qFnName} onChange={(e) => setQFnName(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
                      <select value={qFnReturnType} onChange={(e) => setQFnReturnType(e.target.value as typeof qFnReturnType)} className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950">
                        {['int', 'double', 'bool', 'string', 'int[]', 'string[]', 'int[][]', 'void'].map((t) => <option key={t} value={t}>Return: {t}</option>)}
                      </select>
                      <button type="button" onClick={() => setQFnParams((p) => [...p, { name: `arg${p.length + 1}`, type: 'int' }])} className="rounded-xl border border-indigo-300 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:border-indigo-800 dark:text-indigo-300">+ Add Parameter</button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {qFnParams.map((param, idx) => (
                        <div key={idx} className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1.5 text-xs dark:border-slate-700 dark:bg-slate-950">
                          <input type="text" value={param.name} onChange={(e) => setQFnParams((p) => p.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))} className="w-24 rounded border border-slate-200 px-2 py-0.5 dark:border-slate-700 dark:bg-slate-900" />
                          <select value={param.type} onChange={(e) => setQFnParams((p) => p.map((x, i) => i === idx ? { ...x, type: e.target.value as typeof param.type } : x))} className="rounded border border-slate-200 px-1.5 py-0.5 dark:border-slate-700 dark:bg-slate-900">
                            {['int', 'double', 'bool', 'string', 'int[]', 'string[]', 'int[][]'].map((t) => <option key={t} value={t}>{t}</option>)}
                          </select>
                          {qFnParams.length > 1 && (
                            <button type="button" onClick={() => setQFnParams((p) => p.filter((_, i) => i !== idx))} className="px-1 text-red-500">×</button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">Problem Details</span>
                  <button type="button" disabled={busy} onClick={handleAiAssist} className="inline-flex items-center gap-1.5 rounded-lg border border-purple-300 bg-purple-50 px-3 py-1 text-xs font-semibold text-purple-700 hover:bg-purple-100 dark:border-purple-800 dark:bg-purple-950/40 dark:text-purple-300">
                    <Sparkles className="h-3.5 w-3.5" /> AI Assist (Topics, Difficulty &amp; Review)
                  </button>
                </div>
                {aiNotes.length > 0 && (
                  <div className="rounded-xl border border-purple-200 bg-purple-50/40 p-3 text-xs text-purple-800 dark:border-purple-900 dark:bg-purple-950/30 dark:text-purple-200">
                    <div className="font-semibold">AI Quality Review:</div>
                    <ul className="mt-1 list-disc pl-4">{aiNotes.map((n, i) => <li key={i}>{n}</li>)}</ul>
                  </div>
                )}

                <textarea
                  required
                  rows={3}
                  placeholder="Problem Statement *"
                  value={qStatement}
                  onChange={(e) => setQStatement(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />

                <div className="grid gap-3 md:grid-cols-3">
                  <textarea rows={2} placeholder="Input Format" value={qInputFormat} onChange={(e) => setQInputFormat(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
                  <textarea rows={2} placeholder="Output Format" value={qOutputFormat} onChange={(e) => setQOutputFormat(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
                  <textarea rows={2} placeholder="Constraints" value={qConstraints} onChange={(e) => setQConstraints(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
                </div>

                <textarea rows={2} placeholder="Sample Explanation (optional)" value={qExplanation} onChange={(e) => setQExplanation(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />

                <div className="grid gap-3 md:grid-cols-4">
                  <select value={qCompany} onChange={(e) => setQCompany(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                    <option value="">Company Tag (optional)</option>
                    {COMPANY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input type="text" placeholder="Source / Reference URL" value={qSourceRef} onChange={(e) => setQSourceRef(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
                  <input type="text" placeholder="Topics (comma-separated: arrays, dp)" value={qTopics} onChange={(e) => setQTopics(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
                    <input type="checkbox" checked={qSourceVerified} onChange={(e) => setQSourceVerified(e.target.checked)} />
                    <span>Verified Company Source</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <span className="font-semibold">Languages:</span>
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <label key={lang} className="flex items-center gap-1.5 uppercase">
                      <input
                        type="checkbox"
                        checked={qLanguages.includes(lang)}
                        onChange={(e) =>
                          setQLanguages((prev) =>
                            e.target.checked ? [...prev, lang] : prev.filter((item) => item !== lang),
                          )
                        }
                      />
                      {lang}
                    </label>
                  ))}
                  <div className="ml-auto flex items-center gap-2">
                    <span>Time (ms):</span>
                    <input type="number" min={500} value={qTimeLimitMs} onChange={(e) => setQTimeLimitMs(Number(e.target.value))} className="w-20 rounded-lg border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-950" />
                    <span>Mem (KB):</span>
                    <input type="number" min={16384} value={qMemoryLimitKb} onChange={(e) => setQMemoryLimitKb(Number(e.target.value))} className="w-24 rounded-lg border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-950" />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Visible Sample Test Cases</span>
                      <button type="button" onClick={() => setVisibleCases((p) => [...p, { inputData: '', expectedOutput: '' }])} className="text-blue-600 hover:underline">+ Add Case</button>
                    </div>
                    {visibleCases.map((tc, i) => (
                      <div key={i} className="grid grid-cols-2 gap-2">
                        <input type="text" placeholder="Input" value={tc.inputData} onChange={(e) => setVisibleCases((p) => p.map((c, idx) => idx === i ? { ...c, inputData: e.target.value } : c))} className="rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950" />
                        <input type="text" placeholder="Expected Output" value={tc.expectedOutput} onChange={(e) => setVisibleCases((p) => p.map((c, idx) => idx === i ? { ...c, expectedOutput: e.target.value } : c))} className="rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950" />
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Hidden Test Cases (Server-Only)</span>
                      <button type="button" onClick={() => setHiddenCases((p) => [...p, { inputData: '', expectedOutput: '' }])} className="text-blue-600 hover:underline">+ Add Case</button>
                    </div>
                    {hiddenCases.map((tc, i) => (
                      <div key={i} className="grid grid-cols-2 gap-2">
                        <input type="text" placeholder="Hidden Input" value={tc.inputData} onChange={(e) => setHiddenCases((p) => p.map((c, idx) => idx === i ? { ...c, inputData: e.target.value } : c))} className="rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950" />
                        <input type="text" placeholder="Hidden Output" value={tc.expectedOutput} onChange={(e) => setHiddenCases((p) => p.map((c, idx) => idx === i ? { ...c, expectedOutput: e.target.value } : c))} className="rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950" />
                      </div>
                    ))}
                  </div>
                </div>

                <button type="submit" disabled={busy} className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  {busy ? 'Saving...' : 'Save Question'}
                </button>
              </form>
            </section>
          )}

          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <div className="grid gap-3 md:grid-cols-6">
              <div className="relative md:col-span-2">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search title, company, topic..."
                  value={qbSearch}
                  onChange={(e) => { setQbSearch(e.target.value); setQbPage(1); }}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <select value={qbDifficulty} onChange={(e) => { setQbDifficulty(e.target.value); setQbPage(1); }} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                <option value="all">All Difficulties</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              <select value={qbCompany} onChange={(e) => { setQbCompany(e.target.value); setQbPage(1); }} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                <option value="all">All Companies</option>
                {COMPANY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={qbLanguage} onChange={(e) => { setQbLanguage(e.target.value); setQbPage(1); }} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                <option value="all">All Languages</option>
                {LANGUAGE_OPTIONS.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
              </select>
              <select value={qbExecutionMode} onChange={(e) => { setQbExecutionMode(e.target.value); setQbPage(1); }} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                <option value="all">All Execution Modes</option>
                <option value="FUNCTION_BASED">Function-Based</option>
                <option value="STANDARD_INPUT_OUTPUT">Standard I/O</option>
              </select>
              <select value={qbSort} onChange={(e) => setQbSort(e.target.value as 'newest' | 'oldest' | 'difficulty')} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                <option value="newest">Sort: Newest</option>
                <option value="oldest">Sort: Oldest</option>
                <option value="difficulty">Sort: Difficulty</option>
              </select>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <input
                type="text"
                placeholder="Filter by topic tag (e.g. arrays, graph)..."
                value={qbTopic}
                onChange={(e) => { setQbTopic(e.target.value); setQbPage(1); }}
                className="w-64 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
              />
              <label className="flex items-center gap-2 text-slate-500">
                <input type="checkbox" checked={qbIncludeArchived} onChange={(e) => setQbIncludeArchived(e.target.checked)} />
                Show Archived Questions
              </label>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 pr-3">Title</th>
                    <th className="py-2.5 pr-3">Difficulty</th>
                    <th className="py-2.5 pr-3">Company / Source</th>
                    <th className="py-2.5 pr-3">Topics</th>
                    <th className="py-2.5 pr-3">Marks</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {pagedQuestions.length === 0 ? (
                    <tr><td colSpan={6} className="py-6 text-center text-slate-500">No matching questions found.</td></tr>
                  ) : pagedQuestions.map((q) => (
                    <tr key={q.id} className={q.is_archived ? 'opacity-60' : ''}>
                      <td className="py-3 pr-3 font-semibold">{q.title}</td>
                      <td className="py-3 pr-3">
                        <span className={`rounded-full px-2 py-0.5 font-semibold capitalize ${
                          q.difficulty === 'easy'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : q.difficulty === 'medium'
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
                        }`}>
                          {q.difficulty}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        {q.company_name ? (
                          <span className="inline-flex items-center gap-1">
                            {q.company_name}
                            {q.is_source_verified ? (
                              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-label="Verified source" />
                            ) : (
                              <span className="text-[10px] text-slate-400">(unverified)</span>
                            )}
                          </span>
                        ) : '—'}
                      </td>
                      <td className="py-3 pr-3 text-slate-500">{(q.tags ?? []).join(', ') || '—'}</td>
                      <td className="py-3 pr-3 font-medium">{q.default_marks}</td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button type="button" onClick={() => setPreviewQuestion(q)} title="Preview" className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Eye className="h-3.5 w-3.5" /></button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingQuestion(q);
                              setEditTitle(q.title);
                              setEditDiff(q.difficulty as 'easy' | 'medium' | 'hard');
                              setEditMarks(q.default_marks);
                              setEditCompany(q.company_name ?? '');
                              setEditSourceVerified(Boolean(q.is_source_verified));
                            }}
                            title="Edit"
                            className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => handleDuplicateQuestion(q.id)} title="Duplicate" className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Copy className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => handleToggleArchiveQuestion(q)} title={q.is_archived ? 'Restore' : 'Archive'} className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
              <span>Showing {pagedQuestions.length} of {filteredQuestions.length} question(s)</span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={qbPage <= 1} onClick={() => setQbPage((p) => p - 1)} className="rounded-lg border border-slate-300 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700">Prev</button>
                <span>Page {qbPage} / {totalPages}</span>
                <button type="button" disabled={qbPage >= totalPages} onClick={() => setQbPage((p) => p + 1)} className="rounded-lg border border-slate-300 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700">Next</button>
              </div>
            </div>
          </section>
        </div>
      )}

      {activeSection === 'bulk-import' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <h2 className="text-base font-bold">Bulk Question Import (XLSX, CSV, JSON, ZIP)</h2>
            <p className="mt-1 text-xs text-slate-500">Download a template, upload your file to validate &amp; preview, and commit valid questions with partial import support.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {(['xlsx', 'csv', 'json', 'zip'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => apiDownload(`/questions/import/template/${fmt}`, `bigolabs-questions-template.${fmt}`)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold uppercase hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" /> {fmt} Template
                </button>
              ))}
            </div>
            <div className="mt-4">
              <input
                type="file"
                accept=".xlsx,.csv,.json,.zip"
                disabled={importBusy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setImportBusy(true);
                  setStatusMsg(null);
                  try {
                    const fd = new FormData();
                    fd.append('file', file);
                    const preview = await apiUpload<NonNullable<typeof importPreview>>(
                      `/questions/import/preview${organizationId ? `?organizationId=${organizationId}` : ''}`,
                      fd,
                    );
                    setImportPreview(preview);
                  } catch (err) {
                    setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Preview failed' });
                  } finally {
                    setImportBusy(false);
                  }
                }}
                className="block w-full text-xs file:mr-4 file:rounded-xl file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-blue-700"
              />
            </div>

            {importPreview && (
              <div className="mt-5 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong>{importPreview.fileName}</strong> • Total: {importPreview.totalCount} • Valid:{' '}
                    <span className="font-bold text-emerald-600">{importPreview.validCount}</span> • Invalid:{' '}
                    <span className="font-bold text-red-600">{importPreview.invalidCount}</span>
                  </div>
                  <div className="flex gap-2">
                    {importPreview.invalidCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const blob = new Blob([JSON.stringify(importPreview.invalidRows, null, 2)], { type: 'application/json' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `import-errors-${Date.now()}.json`;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="rounded-lg border border-red-300 px-3 py-1.5 font-semibold text-red-600 dark:border-red-800"
                      >
                        Download Error Report
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={importBusy || importPreview.validCount === 0}
                      onClick={async () => {
                        setImportBusy(true);
                        try {
                          const res = await apiRequest<{ status: string; successCount: number; failedCount: number }>(
                            '/questions/import/commit',
                            { method: 'POST', body: importPreview },
                          );
                          setStatusMsg({
                            type: 'success',
                            text: `Import ${res.status}: ${res.successCount} imported, ${res.failedCount} skipped.`,
                          });
                          setImportPreview(null);
                          await refreshQuestions();
                          await loadImportHistory();
                        } catch (err) {
                          setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Commit failed' });
                        } finally {
                          setImportBusy(false);
                        }
                      }}
                      className="rounded-lg bg-blue-600 px-4 py-1.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {importBusy ? 'Importing...' : `Import ${importPreview.validCount} Valid Question(s)`}
                    </button>
                  </div>
                </div>
                {importPreview.invalidRows.length > 0 && (
                  <div className="max-h-40 space-y-1 overflow-y-auto text-red-600 dark:text-red-400">
                    {importPreview.invalidRows.map((err, i) => (
                      <div key={i}>Row {err.rowNumber} ({err.title}): {err.errors.join('; ')}</div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <h3 className="text-base font-bold">Import History ({importHistory.length})</h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <tr><th className="py-2 pr-3">File</th><th className="py-2 pr-3">Format</th><th className="py-2 pr-3">Status</th><th className="py-2 pr-3">Success / Failed</th><th className="py-2">Date</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {importHistory.length === 0 ? (
                    <tr><td colSpan={5} className="py-4 text-center text-slate-500">No bulk imports yet.</td></tr>
                  ) : importHistory.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2.5 pr-3 font-medium">{h.file_name}</td>
                      <td className="py-2.5 pr-3 uppercase">{h.file_format}</td>
                      <td className="py-2.5 pr-3 capitalize">{h.status}</td>
                      <td className="py-2.5 pr-3">{h.success_count} / {h.failed_count} (of {h.total_count})</td>
                      <td className="py-2.5 text-slate-500">{new Date(h.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeSection === 'create-exam' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold">Multi-Step Exam Builder</h2>
              <p className="text-xs text-slate-500">Total Selected Marks: <strong>{totalExamMarks}</strong> ({eSelectedQuestions.length} questions)</p>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold">
              {[1, 2, 3, 4].map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => setExamStep(step as 1 | 2 | 3 | 4)}
                  className={`rounded-full px-3 py-1 ${
                    examStep === step
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  Step {step}
                </button>
              ))}
            </div>
          </div>

          {examStep === 1 && (
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <input type="text" required placeholder="Exam Title *" value={eTitle} onChange={(e) => setETitle(e.target.value)} className="md:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <textarea rows={3} placeholder="Description & Instructions" value={eDescription} onChange={(e) => setEDescription(e.target.value)} className="md:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <input type="text" placeholder="School / College / University" value={eInstitution} onChange={(e) => setEInstitution(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <input type="text" placeholder="Course / Degree (e.g. B.Tech CSE)" value={eCourse} onChange={(e) => setECourse(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <input type="text" placeholder="Semester / Year (e.g. 5th Semester)" value={eSemester} onChange={(e) => setESemester(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
              <div className="flex justify-end md:col-span-2">
                <button type="button" onClick={() => setExamStep(2)} className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700">Next: Select Questions →</button>
              </div>
            </div>
          )}

          {examStep === 2 && (
            <div className="mt-5 grid gap-6 lg:grid-cols-2">
              <div className="space-y-3">
                <div className="flex gap-2">
                  <input type="text" placeholder="Search Question Bank..." value={builderSearch} onChange={(e) => setBuilderSearch(e.target.value)} className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
                  <select value={builderDiff} onChange={(e) => setBuilderDiff(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950">
                    <option value="all">All</option>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  {questions
                    .filter((q) => !q.is_archived)
                    .filter((q) => builderDiff === 'all' || q.difficulty === builderDiff)
                    .filter((q) => !builderSearch.trim() || q.title.toLowerCase().includes(builderSearch.toLowerCase()))
                    .map((q) => {
                      const checked = eSelectedQuestions.some((item) => item.questionId === q.id);
                      return (
                        <label key={q.id} className="flex items-center gap-2 rounded-lg p-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <input type="checkbox" checked={checked} onChange={() => toggleBuilderQuestion(q)} />
                          <span className="font-medium">{q.title}</span>
                          <span className="ml-auto text-slate-500 capitalize">{q.difficulty} • {q.default_marks}m</span>
                        </label>
                      );
                    })}
                </div>
              </div>
              <div className="space-y-3">
                <div className="text-xs font-semibold">Selected Questions &amp; Order ({eSelectedQuestions.length})</div>
                <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  {eSelectedQuestions.length === 0 ? (
                    <p className="text-xs text-slate-500">Select questions from the left panel.</p>
                  ) : eSelectedQuestions.map((item, idx) => (
                    <div key={item.questionId} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs dark:border-slate-800">
                      <span className="font-bold text-slate-400">#{idx + 1}</span>
                      <span className="flex-1 font-medium">{item.title}</span>
                      <input
                        type="number"
                        min={1}
                        value={item.marks}
                        onChange={(e) => {
                          const m = Number(e.target.value);
                          setESelectedQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, marks: m } : q)));
                        }}
                        className="w-16 rounded-md border border-slate-300 px-1.5 py-0.5 text-right dark:border-slate-700 dark:bg-slate-950"
                      />
                      <button type="button" onClick={() => moveBuilderQuestion(idx, -1)} className="p-1 hover:text-blue-600"><ArrowUp className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => moveBuilderQuestion(idx, 1)} className="p-1 hover:text-blue-600"><ArrowDown className="h-3.5 w-3.5" /></button>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between">
                  <button type="button" onClick={() => setExamStep(1)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold dark:border-slate-700">← Back</button>
                  <button type="button" onClick={() => setExamStep(3)} className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700">Next: Settings →</button>
                </div>
              </div>
            </div>
          )}

          {examStep === 3 && (
            <div className="mt-5 space-y-4">
              <div className="grid gap-4 md:grid-cols-3">
                <label className="text-xs">
                  <span className="font-semibold">Duration (minutes)</span>
                  <input type="number" min={10} value={eDuration} onChange={(e) => setEDuration(Number(e.target.value))} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </label>
                <label className="text-xs">
                  <span className="font-semibold">Starts At</span>
                  <input type="datetime-local" value={eStartsAt} onChange={(e) => setEStartsAt(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </label>
                <label className="text-xs">
                  <span className="font-semibold">Ends At</span>
                  <input type="datetime-local" value={eEndsAt} onChange={(e) => setEEndsAt(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </label>
                <label className="text-xs">
                  <span className="font-semibold">Max Attempts</span>
                  <input type="number" min={1} max={10} value={eMaxAttempts} onChange={(e) => setEMaxAttempts(Number(e.target.value))} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </label>
                <label className="text-xs">
                  <span className="font-semibold">Negative Marking (%)</span>
                  <input type="number" min={0} max={100} value={eNegMarking} onChange={(e) => setENegMarking(Number(e.target.value))} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </label>
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-2"><input type="checkbox" checked={eRandomize} onChange={(e) => setERandomize(e.target.checked)} />Randomize Question Order</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={eAutoSubmit} onChange={(e) => setEAutoSubmit(e.target.checked)} />Auto-Submit on Timeout</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={eRequireDesktop} onChange={(e) => setERequireDesktop(e.target.checked)} />Require Secure Desktop Client</label>
              </div>
              <div className="flex flex-wrap gap-3 text-xs">
                <span className="font-semibold">Allowed Languages:</span>
                {LANGUAGE_OPTIONS.map((lang) => (
                  <label key={lang} className="flex items-center gap-1 uppercase">
                    <input type="checkbox" checked={eLanguages.includes(lang)} onChange={(e) => setELanguages((prev) => e.target.checked ? [...prev, lang] : prev.filter((l) => l !== lang))} />
                    {lang}
                  </label>
                ))}
              </div>
              <div className="space-y-2">
                <div className="text-xs font-semibold">Assign to Batches (optional)</div>
                <div className="flex flex-wrap gap-2">
                  {initialBatches.map((b) => (
                    <label key={b.id} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-800">
                      <input type="checkbox" checked={eBatchIds.includes(b.id)} onChange={(e) => setEBatchIds((prev) => e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id))} />
                      {b.name} ({b.code})
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex justify-between">
                <button type="button" onClick={() => setExamStep(2)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold dark:border-slate-700">← Back</button>
                <button type="button" onClick={() => setExamStep(4)} className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700">Next: Preview &amp; Publish →</button>
              </div>
            </div>
          )}

          {examStep === 4 && (
            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-950/60">
                <div className="font-bold">{eTitle || 'Untitled Examination'}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {eDuration} mins • {totalExamMarks} marks • {eSelectedQuestions.length} question(s) • {eBatchIds.length} batch(es)
                </div>
                <ul className="mt-3 list-disc pl-5 text-xs">
                  {eSelectedQuestions.map((q) => (
                    <li key={q.questionId}>{q.title} ({q.difficulty}, {q.marks}m)</li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button type="button" onClick={() => setExamStep(3)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold dark:border-slate-700">← Back</button>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy} onClick={() => handleBuildExam('draft')} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Save as Draft</button>
                  <button type="button" disabled={busy} onClick={() => handleBuildExam('scheduled')} className="rounded-xl border border-blue-600 px-4 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950">Schedule Exam</button>
                  <button type="button" disabled={busy} onClick={() => handleBuildExam('active')} className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700">{busy ? 'Saving...' : 'Publish Live Exam'}</button>
                </div>
              </div>
            </div>
          )}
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
                  <div className="text-xs text-slate-500">
                    {ex.duration_minutes} mins • {ex.total_marks} marks • {new Date(ex.starts_at).toLocaleDateString()} – {new Date(ex.ends_at).toLocaleDateString()}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{ex.status}</span>
                  <button
                    type="button"
                    onClick={() => apiDownload(`/reports/exams/${ex.id}/export?format=xlsx`, `exam-report-${ex.id.slice(0, 8)}.xlsx`)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    Export XLSX
                  </button>
                  <button
                    type="button"
                    onClick={() => apiDownload(`/reports/exams/${ex.id}/export?format=pdf`, `exam-report-${ex.id.slice(0, 8)}.pdf`)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    Export PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAssignExamId(ex.id); setActiveSection('assign-exam'); }}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    Assign Batches
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'assign-exam' && (
        <section className="max-w-2xl rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Assign Examination to Batches</h2>
          <p className="mt-1 text-xs text-slate-500">Select an exam and target batches. All students in selected batches receive automatic notifications.</p>
          <form onSubmit={handleAssignExamToBatches} className="mt-4 space-y-4">
            <select value={assignExamId} onChange={(e) => setAssignExamId(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.title} ({ex.status} • {ex.total_marks}m)</option>
              ))}
            </select>
            <div className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500">Target Batches</div>
              {initialBatches.map((b) => {
                const count = b.batch_members?.filter((m) => m.member_role === 'student').length ?? 0;
                return (
                  <label key={b.id} className="flex items-center justify-between rounded-lg p-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={assignBatchIds.includes(b.id)}
                        onChange={(e) =>
                          setAssignBatchIds((prev) =>
                            e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id),
                          )
                        }
                      />
                      <span className="font-medium">{b.name}</span>
                      <span className="text-xs text-slate-400">({b.code})</span>
                    </span>
                    <span className="text-xs text-slate-500">{count} student(s)</span>
                  </label>
                );
              })}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Selected: <strong>{assignBatchIds.length}</strong> batch(es) • <strong>{selectedAssignStudentCount}</strong> student(s)
              </span>
              <button type="submit" disabled={busy || assignBatchIds.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                <CheckCircle2 className="h-4 w-4" />
                {busy ? 'Assigning...' : 'Confirm Assignment'}
              </button>
            </div>
          </form>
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
                <div key={d} className="flex justify-between capitalize"><span>{d}</span><span className="font-bold">{questions.filter((q) => q.difficulty === d && !q.is_archived).length}</span></div>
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
        <div className="space-y-6">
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
          {trainerProfile && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <h3 className="text-base font-bold">Trainer Expertise &amp; Credentials</h3>
              <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div><div className="text-xs text-slate-500">Trainer ID</div><div className="font-medium">{trainerProfile.trainer_code || '—'}</div></div>
                <div><div className="text-xs text-slate-500">Qualification</div><div className="font-medium">{trainerProfile.qualification || '—'}</div></div>
                <div><div className="text-xs text-slate-500">Experience</div><div className="font-medium">{trainerProfile.experience_years ?? 0} year(s)</div></div>
                <div className="sm:col-span-2"><div className="text-xs text-slate-500">Expertise Domains</div><div className="mt-1 flex flex-wrap gap-1.5">{(trainerProfile.expertise_domains ?? []).map((d) => <span key={d} className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{d}</span>)}</div></div>
                <div><div className="text-xs text-slate-500">Programming Languages</div><div className="font-medium">{(trainerProfile.programming_languages ?? []).join(', ') || '—'}</div></div>
              </div>
            </section>
          )}
        </div>
      )}

      {previewQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">{previewQuestion.title}</h3>
              <button type="button" onClick={() => setPreviewQuestion(null)} className="text-xs text-slate-500 hover:underline">Close</button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-semibold capitalize text-blue-700 dark:bg-blue-950 dark:text-blue-300">{previewQuestion.difficulty} • {previewQuestion.default_marks}m</span>
              {previewQuestion.company_name && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 dark:bg-slate-800">{previewQuestion.company_name}</span>}
              {(previewQuestion.tags ?? []).map((t) => <span key={t} className="rounded-full bg-slate-100 px-2.5 py-0.5 dark:bg-slate-800">#{t}</span>)}
            </div>
            <p className="mt-4 whitespace-pre-wrap text-sm">{previewQuestion.question_versions?.[0]?.problem_statement || 'No problem statement recorded.'}</p>
            {(previewQuestion.test_cases ?? []).length > 0 && (
              <div className="mt-4 space-y-2">
                <div className="text-xs font-semibold">Test Cases ({previewQuestion.test_cases?.length})</div>
                {previewQuestion.test_cases?.map((tc) => (
                  <div key={tc.id} className="rounded-xl border border-slate-200 p-2.5 font-mono text-xs dark:border-slate-800">
                    <div>{tc.is_hidden ? '[Hidden]' : '[Sample]'} Input: {tc.input_data} → Output: {tc.expected_output}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {editingQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSaveEditQuestion} className="w-full max-w-md space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950">
            <h3 className="text-base font-bold">Edit Question</h3>
            <input type="text" required value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <div className="grid grid-cols-2 gap-3">
              <select value={editDiff} onChange={(e) => setEditDiff(e.target.value as 'easy' | 'medium' | 'hard')} className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              <input type="number" min={1} value={editMarks} onChange={(e) => setEditMarks(Number(e.target.value))} className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
            </div>
            <input type="text" placeholder="Company Name" value={editCompany} onChange={(e) => setEditCompany(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={editSourceVerified} onChange={(e) => setEditSourceVerified(e.target.checked)} />
              Verified Company Source
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingQuestion(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs dark:border-slate-700">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">{busy ? 'Saving...' : 'Save Changes'}</button>
            </div>
          </form>
        </div>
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
