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
    .select('marks, order_index, questions(id, title, difficulty, question_versions(problem_statement, input_format, output_format, constraints_text, starter_code))')
    .eq('exam_id', examId)
    .order('order_index', { ascending: true });

  const { data: session } = await supabase
    .from('exam_sessions')
    .select('*')
    .eq('exam_id', examId)
    .eq('user_id', user.id)
    .maybeSingle();

  return (
    <ExamWorkspaceClient
      exam={exam}
      questions={examQuestions ?? []}
      initialSession={session}
    />
  );
}
