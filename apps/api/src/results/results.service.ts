import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import type { AuthenticatedUser } from '../auth/current-user.decorator';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class ResultsService {
  constructor(private readonly supabase: SupabaseService) {}

  async publishExamResults(user: AuthenticatedUser, examId: string) {
    const admin = this.supabase.getAdminClient();

    const { data: exam } = await admin
      .from('exams')
      .select('id, organization_id, total_marks')
      .eq('id', examId)
      .single();

    if (!exam) {
      throw new NotFoundException('Exam not found');
    }

    const { data: sessions } = await admin
      .from('exam_sessions')
      .select('id, user_id')
      .eq('exam_id', examId)
      .in('status', ['submitted', 'auto_submitted']);

    const { data: examQuestions } = await admin
      .from('exam_questions')
      .select('question_id, marks')
      .eq('exam_id', examId);

    const questionMarks = new Map<string, number>();
    (examQuestions ?? []).forEach((q) => questionMarks.set(q.question_id, q.marks));

    const generatedResults: Array<{ id: string; userId: string; totalScore: number }> = [];

    for (const session of sessions ?? []) {
      const { data: submissions } = await admin
        .from('code_submissions')
        .select('id, question_id, execution_results(score, passed_test_cases, total_test_cases)')
        .eq('session_id', session.id)
        .eq('submission_type', 'submit');

      const bestByQuestion = new Map<
        string,
        { submissionId: string; score: number; passed: number; total: number }
      >();

      for (const sub of submissions ?? []) {
        const resRaw = sub.execution_results as unknown as
          | { score?: number; passed_test_cases?: number; total_test_cases?: number }
          | Array<{ score?: number; passed_test_cases?: number; total_test_cases?: number }>
          | null;
        const res = Array.isArray(resRaw) ? resRaw[0] : resRaw;
        const score = Number(res?.score ?? 0);
        const existing = bestByQuestion.get(sub.question_id);
        if (!existing || score > existing.score) {
          bestByQuestion.set(sub.question_id, {
            submissionId: sub.id,
            score,
            passed: res?.passed_test_cases ?? 0,
            total: res?.total_test_cases ?? 0,
          });
        }
      }

      const totalScore = Array.from(bestByQuestion.values()).reduce((acc, v) => acc + v.score, 0);
      const percentage = exam.total_marks > 0 ? Number(((totalScore / exam.total_marks) * 100).toFixed(2)) : 0;

      const { data: resultRow, error: resErr } = await admin
        .from('results')
        .upsert(
          {
            session_id: session.id,
            exam_id: examId,
            organization_id: exam.organization_id,
            user_id: session.user_id,
            total_score: totalScore,
            max_score: exam.total_marks,
            percentage,
            status: 'published',
            published_by: user.id,
            published_at: new Date().toISOString(),
          },
          { onConflict: 'session_id' },
        )
        .select('id')
        .single();

      if (resErr || !resultRow) {
        throw new BadRequestException(resErr?.message ?? 'Failed to save result');
      }

      for (const [questionId, maxMarks] of questionMarks.entries()) {
        const best = bestByQuestion.get(questionId);
        await admin.from('result_details').upsert(
          {
            result_id: resultRow.id,
            question_id: questionId,
            best_submission_id: best?.submissionId ?? null,
            score: best?.score ?? 0,
            max_score: maxMarks,
            passed_test_cases: best?.passed ?? 0,
            total_test_cases: best?.total ?? 0,
          },
          { onConflict: 'result_id,question_id' },
        );
      }

      if (percentage >= 50) {
        const certCode = `RANKR-${randomBytes(4).toString('hex').toUpperCase()}`;
        await admin.from('certificates').upsert(
          {
            result_id: resultRow.id,
            organization_id: exam.organization_id,
            user_id: session.user_id,
            exam_id: examId,
            certificate_code: certCode,
          },
          { onConflict: 'result_id' },
        );
      }

      generatedResults.push({ id: resultRow.id, userId: session.user_id, totalScore });
    }

    // Assign ranks
    const sorted = [...generatedResults].sort((a, b) => b.totalScore - a.totalScore);
    for (let i = 0; i < sorted.length; i++) {
      await admin.from('results').update({ rank: i + 1 }).eq('id', sorted[i].id);
    }

    await admin.from('exams').update({ results_published: true }).eq('id', examId);

    return { publishedCount: generatedResults.length };
  }
}
