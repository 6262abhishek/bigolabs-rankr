import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ExamWorkspaceClient } from './ExamWorkspaceClient';

export default async function ExamPage({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/auth/login');

  const { data: exam } = await supabase
    .from('exams')
    .select('*')
    .eq('id', examId)
    .single();

  if (!exam) {
    redirect('/dashboard/student');
  }

  const { data: examQuestions } = await supabase
    .from('exam_questions')
    .select(
      'marks, order_index, questions(id, title, difficulty, execution_mode, company_name, company_tags, tags, allowed_languages, visualizer_config, question_versions(problem_statement, input_format, output_format, constraints_text, sample_explanation, starter_code, time_limit_ms, memory_limit_kb), test_cases(id, input_data, expected_output, explanation, is_hidden, order_index), question_examples(*), question_hints(*), question_media(*))',
    )
    .eq('exam_id', examId)
    .order('order_index', { ascending: true });

  // Strip hidden test cases and generate signed URLs for question media server-side
  const sanitizedQuestions = await Promise.all(
    (examQuestions ?? []).map(async (eq) => {
      const q = eq.questions as unknown as Record<string, unknown> & {
        test_cases?: Array<{ is_hidden?: boolean }>;
        question_hints?: Array<{ is_enabled?: boolean; hint_number: number }>;
        question_media?: Array<{ storage_path: string; display_order: number }>;
      };
      const mediaWithUrls = await Promise.all(
        (q.question_media ?? [])
          .sort((a, b) => a.display_order - b.display_order)
          .map(async (m) => {
            const { data: signed } = await supabase.storage
              .from('question-media')
              .createSignedUrl(m.storage_path, 3600);
            return { ...m, signedUrl: signed?.signedUrl ?? null };
          }),
      );
      return {
        ...eq,
        questions: {
          ...q,
          test_cases: (q.test_cases ?? []).filter((tc) => !tc.is_hidden),
          question_hints: (q.question_hints ?? [])
            .filter((h) => h.is_enabled !== false)
            .sort((a, b) => a.hint_number - b.hint_number),
          question_media: mediaWithUrls,
        },
      };
    }),
  );

  const { data: session } = await supabase
    .from('exam_sessions')
    .select('*')
    .eq('exam_id', examId)
    .eq('user_id', user.id)
    .maybeSingle();

  const { data: submissions } = session
    ? await supabase
        .from('code_submissions')
        .select('id, question_id, language, submission_type, status, created_at, execution_results(verdict, passed_test_cases, total_test_cases, execution_time_ms, memory_kb)')
        .eq('session_id', session.id)
        .order('created_at', { ascending: false })
        .limit(20)
    : { data: [] };

  return (
    <ExamWorkspaceClient
      exam={exam}
      questions={sanitizedQuestions as never}
      initialSession={session}
      initialSubmissions={(submissions ?? []) as never}
    />
  );
}
