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
      'marks, order_index, questions(id, title, difficulty, execution_mode, company_name, tags, allowed_languages, question_versions(problem_statement, input_format, output_format, constraints_text, sample_explanation, starter_code, time_limit_ms, memory_limit_kb), test_cases(id, input_data, expected_output, explanation, is_hidden, order_index))',
    )
    .eq('exam_id', examId)
    .order('order_index', { ascending: true });

  // Strip any hidden test cases defensively on the server before passing to client
  const sanitizedQuestions = (examQuestions ?? []).map((eq) => {
    const q = eq.questions as unknown as Record<string, unknown> & {
      test_cases?: Array<{ is_hidden?: boolean }>;
    };
    return {
      ...eq,
      questions: {
        ...q,
        test_cases: (q.test_cases ?? []).filter((tc) => !tc.is_hidden),
      },
    };
  });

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
