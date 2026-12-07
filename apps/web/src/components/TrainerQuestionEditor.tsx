'use client';

import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Code2,
  Eye,
  FileText,
  Image as ImageIcon,
  Lightbulb,
  ListChecks,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest, apiUpload } from '@/lib/api';
import {
  DataStructureVisualizer,
  MarkdownMathRenderer,
  type MediaAsset,
  type VisualizerConfig,
} from './MarkdownMathRenderer';

export interface DsaTopicNode {
  id: string;
  slug: string;
  name: string;
  category: string;
  parent_id: string | null;
  subtopics?: DsaTopicNode[];
}

const COMPANY_LIST = [
  'Google',
  'Amazon',
  'Microsoft',
  'Meta',
  'Apple',
  'Netflix',
  'Adobe',
  'Uber',
  'Flipkart',
  'Infosys',
  'TCS',
  'Wipro',
  'Accenture',
  'Other',
];

const LANGS = ['cpp', 'java', 'python', 'javascript', 'c'] as const;
const PARAM_TYPES = ['int', 'double', 'bool', 'string', 'int[]', 'string[]', 'int[][]', 'ListNode', 'TreeNode'] as const;

type ParamType = (typeof PARAM_TYPES)[number];
type ReturnType = ParamType | 'void';

const TABS = [
  { id: 1, label: '1. Basic Info', icon: <BookOpen className="h-3.5 w-3.5" /> },
  { id: 2, label: '2. Description', icon: <FileText className="h-3.5 w-3.5" /> },
  { id: 3, label: '3. Examples', icon: <ListChecks className="h-3.5 w-3.5" /> },
  { id: 4, label: '4. Media', icon: <ImageIcon className="h-3.5 w-3.5" /> },
  { id: 5, label: '5. Code', icon: <Code2 className="h-3.5 w-3.5" /> },
  { id: 6, label: '6. Test Cases', icon: <ListChecks className="h-3.5 w-3.5" /> },
  { id: 7, label: '7. Hints', icon: <Lightbulb className="h-3.5 w-3.5" /> },
  { id: 8, label: '8. Preview', icon: <Eye className="h-3.5 w-3.5" /> },
];

export function TrainerQuestionEditor({
  organizationId,
  onCreated,
  onStatus,
}: {
  organizationId: string | null;
  onCreated: (question: unknown) => void;
  onStatus: (msg: { type: 'success' | 'error'; text: string }) => void;
}) {
  const [tab, setTab] = useState(1);
  const [busy, setBusy] = useState(false);
  const [topicsTree, setTopicsTree] = useState<DsaTopicNode[]>([]);
  const [flatTopics, setFlatTopics] = useState<DsaTopicNode[]>([]);

  // Tab 1: Basic Info
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [primaryTopicId, setPrimaryTopicId] = useState('');
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [companyTags, setCompanyTags] = useState<string[]>([]);
  const [sourceRef, setSourceRef] = useState('');
  const [verificationStatus, setVerificationStatus] = useState<
    'verified_company' | 'trainer_provided' | 'unverified' | 'original_bigolabs'
  >('trainer_provided');
  const [allowedLanguages, setAllowedLanguages] = useState<string[]>(['cpp', 'java', 'python', 'javascript']);
  const [estimatedMinutes, setEstimatedMinutes] = useState(30);
  const [marks, setMarks] = useState(30);
  const [timeLimitMs, setTimeLimitMs] = useState(2000);
  const [memoryLimitKb, setMemoryLimitKb] = useState(262144);

  // Tab 2: Description
  const [problemStatement, setProblemStatement] = useState('');
  const [inputFormat, setInputFormat] = useState('');
  const [outputFormat, setOutputFormat] = useState('');
  const [aiNotes, setAiNotes] = useState<string[]>([]);
  const descRef = useRef<HTMLTextAreaElement | null>(null);

  // Tab 3: Examples & Constraints & Visualizer
  const [examples, setExamples] = useState<Array<{ inputText: string; outputText: string; explanation: string }>>([
    { inputText: 'head = [1,2,3,4,5]', outputText: '[5,4,3,2,1]', explanation: '' },
  ]);
  const [constraintsText, setConstraintsText] = useState('- 1 <= n <= 10^5\n- -10^9 <= nums[i] <= 10^9');
  const [visualizerConfig, setVisualizerConfig] = useState<VisualizerConfig>({ type: 'none', data: '' });

  // Tab 4: Media (queued locally before question creation, uploaded immediately on publish)
  const [queuedImages, setQueuedImages] = useState<
    Array<{ tempId: string; file: File; previewUrl: string; caption: string; altText: string; align: 'left' | 'center' | 'right'; widthPx: number }>
  >([]);

  // Tab 5: Code Templates
  const [executionMode, setExecutionMode] = useState<'FUNCTION_BASED' | 'STANDARD_INPUT_OUTPUT'>('FUNCTION_BASED');
  const [className, setClassName] = useState('Solution');
  const [fnName, setFnName] = useState('reverseList');
  const [fnReturnType, setFnReturnType] = useState<ReturnType>('ListNode');
  const [fnParams, setFnParams] = useState<Array<{ name: string; type: ParamType }>>([
    { name: 'head', type: 'ListNode' },
  ]);
  const [starterCode, setStarterCode] = useState<Record<string, string>>({
    cpp: 'class Solution {\npublic:\n    ListNode* reverseList(ListNode* head) {\n        // Write your code here\n    }\n};',
    java: 'class Solution {\n    public ListNode reverseList(ListNode head) {\n        // Write your code here\n    }\n}',
    python: 'class Solution:\n    def reverseList(self, head):\n        # Write your code here\n        pass',
    javascript: 'var reverseList = function(head) {\n    // Write your code here\n};',
    c: 'struct ListNode* reverseList(struct ListNode* head) {\n    // Write your code here\n}',
  });
  const [activeCodeLang, setActiveCodeLang] = useState<string>('cpp');

  // Tab 6: Test Cases
  const [visibleCases, setVisibleCases] = useState<Array<{ inputData: string; expectedOutput: string; weight: number; groupName: string }>>([
    { inputData: '[1,2,3,4,5]', expectedOutput: '[5,4,3,2,1]', weight: 1, groupName: 'sample' },
  ]);
  const [hiddenCases, setHiddenCases] = useState<Array<{ inputData: string; expectedOutput: string; weight: number; groupName: string }>>([
    { inputData: '[1,2]', expectedOutput: '[2,1]', weight: 2, groupName: 'edge' },
  ]);

  // Tab 7: Hints & Editorial
  const [hints, setHints] = useState<Array<{ contentMarkdown: string; isEnabled: boolean }>>([
    { contentMarkdown: 'Think about changing the next pointer of each node.', isEnabled: true },
  ]);
  const [editorialApproach, setEditorialApproach] = useState('');
  const [editorialPseudo, setEditorialPseudo] = useState('');
  const [editorialTime, setEditorialTime] = useState('O(n)');
  const [editorialSpace, setEditorialSpace] = useState('O(1)');
  const [editorialVisible, setEditorialVisible] = useState(false);

  useEffect(() => {
    apiRequest<{ tree: DsaTopicNode[]; flat: DsaTopicNode[] }>('/questions/topics')
      .then((res) => {
        setTopicsTree(res.tree ?? []);
        setFlatTopics(res.flat ?? []);
      })
      .catch(() => {});
  }, []);

  const insertSnippet = (snippet: string) => {
    const el = descRef.current;
    if (!el) {
      setProblemStatement((p) => `${p}\n${snippet}`);
      return;
    }
    const start = el.selectionStart ?? problemStatement.length;
    const end = el.selectionEnd ?? problemStatement.length;
    const next = `${problemStatement.slice(0, start)}${snippet}${problemStatement.slice(end)}`;
    setProblemStatement(next);
  };

  const handleFilesSelected = (files: FileList | null) => {
    if (!files) return;
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
    Array.from(files).forEach((file) => {
      if (!allowed.includes(file.type)) {
        onStatus({ type: 'error', text: `Unsupported image format: ${file.name}` });
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        onStatus({ type: 'error', text: `${file.name} exceeds 5 MB limit.` });
        return;
      }
      const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setQueuedImages((prev) => [
        ...prev,
        {
          tempId,
          file,
          previewUrl: URL.createObjectURL(file),
          caption: file.name,
          altText: file.name,
          align: 'center',
          widthPx: 420,
        },
      ]);
    });
  };

  const regenerateStarterCode = () => {
    const pCpp = fnParams.map((p) => `${p.type === 'ListNode' ? 'ListNode*' : p.type === 'TreeNode' ? 'TreeNode*' : p.type === 'int[]' ? 'vector<int>&' : p.type} ${p.name}`).join(', ');
    const rCpp = fnReturnType === 'ListNode' ? 'ListNode*' : fnReturnType === 'TreeNode' ? 'TreeNode*' : fnReturnType === 'int[]' ? 'vector<int>' : fnReturnType;
    const pJava = fnParams.map((p) => `${p.type === 'string' ? 'String' : p.type === 'bool' ? 'boolean' : p.type} ${p.name}`).join(', ');
    const rJava = fnReturnType === 'string' ? 'String' : fnReturnType === 'bool' ? 'boolean' : fnReturnType;
    const pPy = ['self', ...fnParams.map((p) => p.name)].join(', ');
    const pJs = fnParams.map((p) => p.name).join(', ');
    setStarterCode({
      cpp: `class ${className} {\npublic:\n    ${rCpp} ${fnName}(${pCpp}) {\n        // Write your code here\n    }\n};`,
      java: `class ${className} {\n    public ${rJava} ${fnName}(${pJava}) {\n        // Write your code here\n    }\n}`,
      python: `class ${className}:\n    def ${fnName}(${pPy}):\n        # Write your code here\n        pass`,
      javascript: `var ${fnName} = function(${pJs}) {\n    // Write your code here\n};`,
      c: `${fnReturnType === 'ListNode' ? 'struct ListNode*' : fnReturnType} ${fnName}(${fnParams.map((p) => `${p.type === 'ListNode' ? 'struct ListNode*' : p.type} ${p.name}`).join(', ')}) {\n    // Write your code here\n}`,
    });
  };

  const handleSave = async (targetStatus: 'draft' | 'published') => {
    if (!title.trim() || problemStatement.trim().length < 5) {
      onStatus({ type: 'error', text: 'Title and Problem Description (min 5 chars) are required.' });
      return;
    }
    setBusy(true);
    try {
      const topicNames = flatTopics
        .filter((t) => selectedTopicIds.includes(t.id) || t.id === primaryTopicId)
        .map((t) => t.name);

      const created = await apiRequest<{ id: string }>('/questions', {
        method: 'POST',
        body: {
          organizationId: organizationId ?? undefined,
          title: title.trim(),
          slug: slug.trim() || undefined,
          problemStatement,
          inputFormat: inputFormat || undefined,
          outputFormat: outputFormat || undefined,
          constraintsText,
          difficulty,
          executionMode,
          functionSignature:
            executionMode === 'FUNCTION_BASED'
              ? { functionName: fnName, returnType: fnReturnType, parameters: fnParams }
              : undefined,
          starterCode,
          className,
          defaultMarks: marks,
          estimatedMinutes,
          timeLimitMs,
          memoryLimitKb,
          allowedLanguages,
          tags: topicNames,
          topicIds: [...new Set([...selectedTopicIds, ...(primaryTopicId ? [primaryTopicId] : [])])],
          primaryTopicId: primaryTopicId || undefined,
          companyName: companyTags[0] || undefined,
          companyTags,
          sourceReference: sourceRef || undefined,
          verificationStatus,
          status: targetStatus,
          visualizerConfig: visualizerConfig.type !== 'none' ? visualizerConfig : undefined,
          examples,
          hints: hints.filter((h) => h.contentMarkdown.trim()),
          editorial: editorialApproach.trim()
            ? {
                approachMarkdown: editorialApproach,
                pseudocode: editorialPseudo || undefined,
                timeComplexity: editorialTime,
                spaceComplexity: editorialSpace,
                isVisibleToStudents: editorialVisible,
              }
            : undefined,
          visibleTestCases: visibleCases.filter((tc) => tc.inputData || tc.expectedOutput),
          hiddenTestCases: hiddenCases.filter((tc) => tc.inputData || tc.expectedOutput),
        },
      });

      // Upload queued images to private question-media bucket & replace temp media://<tempId> links
      let updatedStatement = problemStatement;
      for (const img of queuedImages) {
        const fd = new FormData();
        fd.append('file', img.file);
        const qs = new URLSearchParams({
          altText: img.altText,
          caption: img.caption,
          align: img.align,
          widthPx: String(img.widthPx),
        });
        const uploaded = await apiUpload<{ id: string }>(
          `/questions/${created.id}/media?${qs.toString()}`,
          fd,
        );
        updatedStatement = updatedStatement.replaceAll(`media://${img.tempId}`, `media://${uploaded.id}`);
      }
      if (updatedStatement !== problemStatement) {
        await apiRequest(`/questions/${created.id}`, {
          method: 'PATCH',
          body: { problemStatement: updatedStatement },
        });
      }

      onCreated(created);
      onStatus({
        type: 'success',
        text: `Question "${title}" saved as ${targetStatus} with ${queuedImages.length} media asset(s).`,
      });
    } catch (err) {
      onStatus({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save question' });
    } finally {
      setBusy(false);
    }
  };

  const previewMedia: MediaAsset[] = queuedImages.map((img) => ({
    id: img.tempId,
    signedUrl: img.previewUrl,
    alt_text: img.altText,
    caption: img.caption,
    align: img.align,
    width_px: img.widthPx,
  }));

  return (
    <div className="rounded-2xl border border-blue-200/80 bg-white p-6 shadow-xs dark:border-blue-900/50 dark:bg-slate-900/80">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-4 dark:border-slate-800">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              tab === t.id
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {tab === 1 && (
        <div className="mt-5 space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <input
              type="text"
              placeholder="Question Title * (e.g. Reverse Linked List)"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!slug) {
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
                }
              }}
              className="md:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              placeholder="Unique Slug (auto)"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="grid gap-3 md:grid-cols-4">
            <select
              value={difficulty}
              onChange={(e) => {
                const d = e.target.value as 'easy' | 'medium' | 'hard';
                setDifficulty(d);
                setMarks(d === 'easy' ? 20 : d === 'medium' ? 30 : 50);
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <input type="number" min={1} value={marks} onChange={(e) => setMarks(Number(e.target.value))} placeholder="Marks" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
            <input type="number" min={5} value={estimatedMinutes} onChange={(e) => setEstimatedMinutes(Number(e.target.value))} placeholder="Est. Minutes" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
            <select
              value={verificationStatus}
              onChange={(e) => setVerificationStatus(e.target.value as typeof verificationStatus)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="trainer_provided">Trainer Provided</option>
              <option value="original_bigolabs">Original BIG-O Labs Question</option>
              <option value="verified_company">Verified Company Question</option>
              <option value="unverified">Unverified Source</option>
            </select>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div className="text-xs font-semibold">DSA Primary Topic &amp; Subtopics</div>
              <select
                value={primaryTopicId}
                onChange={(e) => setPrimaryTopicId(e.target.value)}
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">Select Primary Category</option>
                {topicsTree.map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
              <div className="mt-2 max-h-40 space-y-2 overflow-y-auto text-xs">
                {topicsTree.map((cat) => (
                  <div key={cat.id}>
                    <div className="font-semibold text-slate-500">{cat.name}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {(cat.subtopics ?? []).map((sub) => (
                        <label key={sub.id} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-0.5 dark:border-slate-800">
                          <input
                            type="checkbox"
                            checked={selectedTopicIds.includes(sub.id)}
                            onChange={(e) =>
                              setSelectedTopicIds((prev) =>
                                e.target.checked ? [...prev, sub.id] : prev.filter((id) => id !== sub.id),
                              )
                            }
                          />
                          {sub.name}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div className="text-xs font-semibold">Company Tags &amp; Limits</div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {COMPANY_LIST.map((c) => (
                  <label key={c} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-0.5 dark:border-slate-800">
                    <input
                      type="checkbox"
                      checked={companyTags.includes(c)}
                      onChange={(e) =>
                        setCompanyTags((prev) =>
                          e.target.checked ? [...prev, c] : prev.filter((x) => x !== c),
                        )
                      }
                    />
                    {c}
                  </label>
                ))}
              </div>
              <input type="text" placeholder="Source / Reference URL" value={sourceRef} onChange={(e) => setSourceRef(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label>Time Limit (ms)<input type="number" min={100} value={timeLimitMs} onChange={(e) => setTimeLimitMs(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-950" /></label>
                <label>Memory (KB)<input type="number" min={16384} value={memoryLimitKb} onChange={(e) => setMemoryLimitKb(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-950" /></label>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                {LANGS.map((l) => (
                  <label key={l} className="inline-flex items-center gap-1 uppercase">
                    <input
                      type="checkbox"
                      checked={allowedLanguages.includes(l)}
                      onChange={(e) =>
                        setAllowedLanguages((prev) =>
                          e.target.checked ? [...prev, l] : prev.filter((x) => x !== l),
                        )
                      }
                    />
                    {l}
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 2 && (
        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5 text-xs">
              <button type="button" onClick={() => insertSnippet('## Heading\n')} className="rounded-lg border border-slate-300 px-2 py-1 dark:border-slate-700">H2</button>
              <button type="button" onClick={() => insertSnippet('**bold** ')} className="rounded-lg border border-slate-300 px-2 py-1 font-bold dark:border-slate-700">B</button>
              <button type="button" onClick={() => insertSnippet('*italic* ')} className="rounded-lg border border-slate-300 px-2 py-1 italic dark:border-slate-700">I</button>
              <button type="button" onClick={() => insertSnippet('`code` ')} className="rounded-lg border border-slate-300 px-2 py-1 font-mono dark:border-slate-700">Code</button>
              <button type="button" onClick={() => insertSnippet('$O(n \\log n)$ ')} className="rounded-lg border border-slate-300 px-2 py-1 dark:border-slate-700">LaTeX</button>
              <button type="button" onClick={() => insertSnippet('\n- Item 1\n- Item 2\n')} className="rounded-lg border border-slate-300 px-2 py-1 dark:border-slate-700">List</button>
              <button type="button" onClick={() => insertSnippet('\n```mermaid\ngraph LR\n  1 --> 2 --> 3 --> NULL\n```\n')} className="rounded-lg border border-slate-300 px-2 py-1 dark:border-slate-700">+ Mermaid</button>
            </div>
            <button
              type="button"
              onClick={async () => {
                if (!title.trim() || !problemStatement.trim()) return;
                const res = await apiRequest<{ formattedStatement: string; qualityNotes: string[] }>('/ai/assist-question', {
                  method: 'POST',
                  body: { organizationId: organizationId ?? undefined, title, problemStatement },
                });
                setProblemStatement(res.formattedStatement);
                setAiNotes(res.qualityNotes ?? []);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-purple-300 bg-purple-50 px-3 py-1 text-xs font-semibold text-purple-700 dark:border-purple-800 dark:bg-purple-950/30 dark:text-purple-300"
            >
              <Sparkles className="h-3.5 w-3.5" /> AI Format &amp; Review
            </button>
          </div>
          {aiNotes.length > 0 && (
            <div className="rounded-xl border border-purple-200 bg-purple-50/40 p-2.5 text-xs text-purple-800 dark:border-purple-900 dark:text-purple-200">
              {aiNotes.join(' • ')}
            </div>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <textarea
              ref={descRef}
              rows={12}
              placeholder="Write Markdown + LaTeX ($O(n^2)$) + Mermaid + ![caption](media://...)..."
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="mb-2 text-[10px] font-bold uppercase text-slate-400">Live Description Preview</div>
              <MarkdownMathRenderer content={problemStatement} media={previewMedia} />
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <textarea rows={2} placeholder="Input Format" value={inputFormat} onChange={(e) => setInputFormat(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
            <textarea rows={2} placeholder="Output Format" value={outputFormat} onChange={(e) => setOutputFormat(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
          </div>
        </div>
      )}

      {tab === 3 && (
        <div className="mt-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">Examples ({examples.length})</span>
            <button type="button" onClick={() => setExamples((p) => [...p, { inputText: '', outputText: '', explanation: '' }])} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600"><Plus className="h-3.5 w-3.5" /> Add Example</button>
          </div>
          {examples.map((ex, idx) => (
            <div key={idx} className="grid gap-2 rounded-xl border border-slate-200 p-3 text-xs md:grid-cols-3 dark:border-slate-800">
              <input type="text" placeholder={`Example ${idx + 1} Input`} value={ex.inputText} onChange={(e) => setExamples((p) => p.map((x, i) => i === idx ? { ...x, inputText: e.target.value } : x))} className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-950" />
              <input type="text" placeholder="Output" value={ex.outputText} onChange={(e) => setExamples((p) => p.map((x, i) => i === idx ? { ...x, outputText: e.target.value } : x))} className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-950" />
              <input type="text" placeholder="Explanation" value={ex.explanation} onChange={(e) => setExamples((p) => p.map((x, i) => i === idx ? { ...x, explanation: e.target.value } : x))} className="rounded-lg border border-slate-300 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950" />
            </div>
          ))}
          <textarea rows={3} placeholder="Constraints..." value={constraintsText} onChange={(e) => setConstraintsText(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950" />
          <div className="grid gap-3 rounded-xl border border-slate-200 p-3 text-xs md:grid-cols-3 dark:border-slate-800">
            <select value={visualizerConfig.type} onChange={(e) => setVisualizerConfig((p) => ({ ...p, type: e.target.value as VisualizerConfig['type'] }))} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950">
              <option value="none">DS Visualizer: None</option>
              <option value="linked_list">Linked List (1 -&gt; 2 -&gt; NULL)</option>
              <option value="binary_tree">Binary Tree</option>
              <option value="array">Array</option>
              <option value="stack">Stack</option>
              <option value="queue">Queue</option>
              <option value="graph">Graph</option>
            </select>
            <input type="text" placeholder="Visualizer nodes/items (comma-separated: 1,2,3,4,5)" value={visualizerConfig.data ?? ''} onChange={(e) => setVisualizerConfig((p) => ({ ...p, data: e.target.value }))} className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <DataStructureVisualizer config={visualizerConfig} />
        </div>
      )}

      {tab === 4 && (
        <div
          className="mt-5 space-y-4"
          onPaste={(e) => handleFilesSelected(e.clipboardData.files)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFilesSelected(e.dataTransfer.files);
          }}
        >
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 p-8 text-center hover:border-blue-500 dark:border-slate-700">
            <Upload className="h-7 w-7 text-blue-600" />
            <span className="mt-2 text-xs font-semibold">Drag &amp; drop, paste from clipboard, or click to upload PNG / JPG / WEBP / SVG (max 5 MB)</span>
            <input type="file" multiple accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => handleFilesSelected(e.target.files)} />
          </label>
          <div className="grid gap-3 md:grid-cols-2">
            {queuedImages.map((img) => (
              <div key={img.tempId} className="space-y-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.previewUrl} alt={img.altText} className="max-h-36 rounded-lg object-contain" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" placeholder="Caption" value={img.caption} onChange={(e) => setQueuedImages((p) => p.map((x) => x.tempId === img.tempId ? { ...x, caption: e.target.value } : x))} className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-950" />
                  <select value={img.align} onChange={(e) => setQueuedImages((p) => p.map((x) => x.tempId === img.tempId ? { ...x, align: e.target.value as 'left' | 'center' | 'right' } : x))} className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-950">
                    <option value="center">Center</option><option value="left">Left</option><option value="right">Right</option>
                  </select>
                </div>
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      insertSnippet(`\n![${img.caption || img.altText}](media://${img.tempId})\n`);
                      setTab(2);
                    }}
                    className="rounded-lg bg-blue-600 px-2.5 py-1 font-semibold text-white"
                  >
                    Insert into Description
                  </button>
                  <button type="button" onClick={() => setQueuedImages((p) => p.filter((x) => x.tempId !== img.tempId))} className="text-red-500"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 5 && (
        <div className="mt-5 space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <select value={executionMode} onChange={(e) => setExecutionMode(e.target.value as typeof executionMode)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
              <option value="FUNCTION_BASED">FUNCTION_BASED (LeetCode)</option>
              <option value="STANDARD_INPUT_OUTPUT">STANDARD_INPUT_OUTPUT</option>
            </select>
            <input type="text" placeholder="Class Name" value={className} onChange={(e) => setClassName(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
            <input type="text" placeholder="Function Name" value={fnName} onChange={(e) => setFnName(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
            <select value={fnReturnType} onChange={(e) => setFnReturnType(e.target.value as ReturnType)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
              {[...PARAM_TYPES, 'void'].map((t) => <option key={t} value={t}>Return: {t}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {fnParams.map((p, idx) => (
              <div key={idx} className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 dark:border-slate-800">
                <input type="text" value={p.name} onChange={(e) => setFnParams((prev) => prev.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))} className="w-20 bg-transparent outline-none" />
                <select value={p.type} onChange={(e) => setFnParams((prev) => prev.map((x, i) => i === idx ? { ...x, type: e.target.value as ParamType } : x))} className="bg-transparent">
                  {PARAM_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            ))}
            <button type="button" onClick={() => setFnParams((p) => [...p, { name: `arg${p.length + 1}`, type: 'int' }])} className="rounded-lg border border-slate-300 px-2.5 py-1">+ Param</button>
            <button type="button" onClick={regenerateStarterCode} className="rounded-lg bg-indigo-600 px-3 py-1 font-semibold text-white">Generate All Starter Templates</button>
          </div>
          <div className="flex gap-1.5">
            {LANGS.map((l) => (
              <button key={l} type="button" onClick={() => setActiveCodeLang(l)} className={`rounded-lg px-3 py-1 text-xs font-semibold uppercase ${activeCodeLang === l ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>{l}</button>
            ))}
          </div>
          <textarea
            rows={8}
            value={starterCode[activeCodeLang] ?? ''}
            onChange={(e) => setStarterCode((prev) => ({ ...prev, [activeCodeLang]: e.target.value }))}
            className="w-full rounded-xl border border-slate-300 bg-slate-950 p-3 font-mono text-xs text-slate-100 dark:border-slate-700"
          />
        </div>
      )}

      {tab === 6 && (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
            <div className="flex items-center justify-between font-bold">
              <span>Visible Test Cases ({visibleCases.length})</span>
              <button type="button" onClick={() => setVisibleCases((p) => [...p, { inputData: '', expectedOutput: '', weight: 1, groupName: 'sample' }])} className="text-blue-600">+ Add</button>
            </div>
            {visibleCases.map((tc, i) => (
              <div key={i} className="grid grid-cols-3 gap-1.5">
                <input type="text" placeholder="Input" value={tc.inputData} onChange={(e) => setVisibleCases((p) => p.map((x, idx) => idx === i ? { ...x, inputData: e.target.value } : x))} className="rounded border border-slate-300 px-2 py-1 font-mono dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" placeholder="Output" value={tc.expectedOutput} onChange={(e) => setVisibleCases((p) => p.map((x, idx) => idx === i ? { ...x, expectedOutput: e.target.value } : x))} className="rounded border border-slate-300 px-2 py-1 font-mono dark:border-slate-700 dark:bg-slate-950" />
                <input type="number" min={1} value={tc.weight} onChange={(e) => setVisibleCases((p) => p.map((x, idx) => idx === i ? { ...x, weight: Number(e.target.value) } : x))} className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-950" />
              </div>
            ))}
          </div>
          <div className="space-y-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
            <div className="flex items-center justify-between font-bold">
              <span>Hidden Test Cases (Server-Only, {hiddenCases.length})</span>
              <button type="button" onClick={() => setHiddenCases((p) => [...p, { inputData: '', expectedOutput: '', weight: 2, groupName: 'hidden' }])} className="text-blue-600">+ Add</button>
            </div>
            {hiddenCases.map((tc, i) => (
              <div key={i} className="grid grid-cols-3 gap-1.5">
                <input type="text" placeholder="Hidden Input" value={tc.inputData} onChange={(e) => setHiddenCases((p) => p.map((x, idx) => idx === i ? { ...x, inputData: e.target.value } : x))} className="rounded border border-slate-300 px-2 py-1 font-mono dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" placeholder="Hidden Output" value={tc.expectedOutput} onChange={(e) => setHiddenCases((p) => p.map((x, idx) => idx === i ? { ...x, expectedOutput: e.target.value } : x))} className="rounded border border-slate-300 px-2 py-1 font-mono dark:border-slate-700 dark:bg-slate-950" />
                <input type="number" min={1} value={tc.weight} onChange={(e) => setHiddenCases((p) => p.map((x, idx) => idx === i ? { ...x, weight: Number(e.target.value) } : x))} className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-950" />
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 7 && (
        <div className="mt-5 space-y-4 text-xs">
          <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
            <div className="flex items-center justify-between font-bold">
              <span>Progressive Hints ({hints.length})</span>
              <button type="button" onClick={() => setHints((p) => [...p, { contentMarkdown: '', isEnabled: true }])} className="text-blue-600">+ Add Hint</button>
            </div>
            {hints.map((h, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="font-semibold">Hint {idx + 1}:</span>
                <input type="text" value={h.contentMarkdown} onChange={(e) => setHints((p) => p.map((x, i) => i === idx ? { ...x, contentMarkdown: e.target.value } : x))} className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950" />
                <label className="flex items-center gap-1"><input type="checkbox" checked={h.isEnabled} onChange={(e) => setHints((p) => p.map((x, i) => i === idx ? { ...x, isEnabled: e.target.checked } : x))} /> Enabled</label>
              </div>
            ))}
          </div>
          <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
            <div className="font-bold">Optional Editorial</div>
            <textarea rows={3} placeholder="Approach Markdown..." value={editorialApproach} onChange={(e) => setEditorialApproach(e.target.value)} className="w-full rounded-lg border border-slate-300 p-2 dark:border-slate-700 dark:bg-slate-950" />
            <textarea rows={2} placeholder="Pseudocode..." value={editorialPseudo} onChange={(e) => setEditorialPseudo(e.target.value)} className="w-full rounded-lg border border-slate-300 p-2 font-mono dark:border-slate-700 dark:bg-slate-950" />
            <div className="grid grid-cols-3 gap-2">
              <input type="text" placeholder="Time Complexity (e.g. O(n))" value={editorialTime} onChange={(e) => setEditorialTime(e.target.value)} className="rounded-lg border border-slate-300 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950" />
              <input type="text" placeholder="Space Complexity (e.g. O(1))" value={editorialSpace} onChange={(e) => setEditorialSpace(e.target.value)} className="rounded-lg border border-slate-300 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950" />
              <label className="flex items-center gap-2"><input type="checkbox" checked={editorialVisible} onChange={(e) => setEditorialVisible(e.target.checked)} /> Visible to Students After Publish</label>
            </div>
          </div>
        </div>
      )}

      {tab === 8 && (
        <div className="mt-5 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold">{title || 'Untitled Question'}</h3>
              <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-blue-700 dark:bg-blue-950 dark:text-blue-300">{difficulty}</span>
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs dark:bg-slate-800">{marks} marks</span>
              {companyTags.map((c) => <span key={c} className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">{c}</span>)}
            </div>
            <div className="mt-4">
              <MarkdownMathRenderer content={problemStatement} media={previewMedia} />
            </div>
            <div className="mt-4">
              <DataStructureVisualizer config={visualizerConfig} />
            </div>
            {examples.length > 0 && (
              <div className="mt-4 space-y-2">
                {examples.map((ex, i) => (
                  <div key={i} className="rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="font-sans font-bold">Example {i + 1}:</div>
                    <div>Input: {ex.inputText}</div>
                    <div>Output: {ex.outputText}</div>
                    {ex.explanation && <div className="font-sans text-slate-500">{ex.explanation}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" disabled={busy} onClick={() => handleSave('draft')} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold dark:border-slate-700">Save as Draft</button>
            <button type="button" disabled={busy} onClick={() => handleSave('published')} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
              <Send className="h-3.5 w-3.5" />
              {busy ? 'Publishing...' : 'Publish Question'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
