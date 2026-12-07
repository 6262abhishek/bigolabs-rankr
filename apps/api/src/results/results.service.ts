import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import type { AuthenticatedUser } from '../auth/current-user.decorator';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class ResultsService {
  constructor(private readonly supabase: SupabaseService) {}

  private async verifyExamStaffAccess(user: AuthenticatedUser, examId: string) {
    const admin = this.supabase.getAdminClient();
    const { data: exam } = await admin
      .from('exams')
      .select('id, organization_id, title, total_marks, results_published, certificate_min_percentage')
      .eq('id', examId)
      .single();

    if (!exam) throw new NotFoundException('Exam not found');

    if (!user.isSuperAdmin) {
      const hasOrgAccess = user.memberships.some(
        (m) =>
          m.organizationId === exam.organization_id &&
          (m.roleCode === 'org_admin' || m.roleCode === 'trainer'),
      );
      if (!hasOrgAccess) {
        throw new ForbiddenException('You do not have staff access to this examination');
      }
    }

    return exam;
  }

  private async computeExamScores(examId: string, maxMarks: number, batchId?: string) {
    const admin = this.supabase.getAdminClient();

    let allowedUserIds: Set<string> | null = null;
    if (batchId) {
      const { data: batchMembers } = await admin
        .from('batch_members')
        .select('user_id')
        .eq('batch_id', batchId)
        .eq('member_role', 'student');
      allowedUserIds = new Set((batchMembers ?? []).map((bm) => bm.user_id));
    }

    const { data: sessions } = await admin
      .from('exam_sessions')
      .select('id, user_id, status, submitted_at, profiles(full_name, email)')
      .eq('exam_id', examId)
      .in('status', ['submitted', 'auto_submitted']);

    const { data: examQuestions } = await admin
      .from('exam_questions')
      .select('question_id, marks')
      .eq('exam_id', examId);

    const questionMarks = new Map<string, number>();
    (examQuestions ?? []).forEach((q) => questionMarks.set(q.question_id, q.marks));

    const { data: existingResults } = await admin
      .from('results')
      .select('session_id, status, published_at')
      .eq('exam_id', examId);
    const resultStatusMap = new Map(
      (existingResults ?? []).map((r) => [r.session_id, { status: r.status, publishedAt: r.published_at }]),
    );

    const computed: Array<{
      sessionId: string;
      userId: string;
      fullName: string;
      email: string;
      totalScore: number;
      maxScore: number;
      percentage: number;
      rank: number;
      resultStatus: string;
      publishedAt: string | null;
      bestByQuestion: Map<
        string,
        { submissionId: string; score: number; passed: number; total: number }
      >;
    }> = [];

    for (const session of sessions ?? []) {
      if (allowedUserIds && !allowedUserIds.has(session.user_id)) continue;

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
      const percentage = maxMarks > 0 ? Number(((totalScore / maxMarks) * 100).toFixed(2)) : 0;
      const profile = session.profiles as unknown as { full_name?: string; email?: string } | null;
      const existingStatus = resultStatusMap.get(session.id);

      computed.push({
        sessionId: session.id,
        userId: session.user_id,
        fullName: profile?.full_name ?? '',
        email: profile?.email ?? '',
        totalScore,
        maxScore: maxMarks,
        percentage,
        rank: 0,
        resultStatus: existingStatus?.status ?? 'unpublished',
        publishedAt: existingStatus?.publishedAt ?? null,
        bestByQuestion,
      });
    }

    computed.sort((a, b) => b.totalScore - a.totalScore);
    computed.forEach((row, idx) => {
      row.rank = idx + 1;
    });

    return { computed, questionMarks };
  }

  async previewExamResults(user: AuthenticatedUser, examId: string, batchId?: string) {
    const exam = await this.verifyExamStaffAccess(user, examId);
    const { computed } = await this.computeExamScores(examId, exam.total_marks, batchId);

    return {
      examId: exam.id,
      examTitle: exam.title,
      totalMarks: exam.total_marks,
      resultsPublished: exam.results_published,
      candidates: computed.map((c) => ({
        sessionId: c.sessionId,
        userId: c.userId,
        fullName: c.fullName,
        email: c.email,
        totalScore: c.totalScore,
        maxScore: c.maxScore,
        percentage: c.percentage,
        rank: c.rank,
        status: c.resultStatus,
        publishedAt: c.publishedAt,
      })),
    };
  }

  async publishExamResults(user: AuthenticatedUser, examId: string, batchId?: string) {
    const exam = await this.verifyExamStaffAccess(user, examId);
    const admin = this.supabase.getAdminClient();
    const { computed, questionMarks } = await this.computeExamScores(
      examId,
      exam.total_marks,
      batchId,
    );

    const nowIso = new Date().toISOString();

    for (const candidate of computed) {
      const { data: resultRow, error: resErr } = await admin
        .from('results')
        .upsert(
          {
            session_id: candidate.sessionId,
            exam_id: examId,
            organization_id: exam.organization_id,
            user_id: candidate.userId,
            total_score: candidate.totalScore,
            max_score: exam.total_marks,
            percentage: candidate.percentage,
            rank: candidate.rank,
            status: 'published',
            published_by: user.id,
            published_at: nowIso,
          },
          { onConflict: 'session_id' },
        )
        .select('id')
        .single();

      if (resErr || !resultRow) {
        throw new BadRequestException(resErr?.message ?? 'Failed to save result');
      }

      for (const [questionId, maxMarks] of questionMarks.entries()) {
        const best = candidate.bestByQuestion.get(questionId);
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

      const minPct = Number(exam.certificate_min_percentage ?? 50);
      if (candidate.percentage >= minPct) {
        const grade =
          candidate.percentage >= 90
            ? 'A+'
            : candidate.percentage >= 80
              ? 'A'
              : candidate.percentage >= 70
                ? 'B+'
                : candidate.percentage >= 60
                  ? 'B'
                  : 'C';
        const certCode = `RANKR-${randomBytes(4).toString('hex').toUpperCase()}`;
        await admin.from('certificates').upsert(
          {
            result_id: resultRow.id,
            organization_id: exam.organization_id,
            user_id: candidate.userId,
            exam_id: examId,
            certificate_code: certCode,
            grade,
            status: 'active',
          },
          { onConflict: 'result_id' },
        );
      }

      await admin.from('notifications').insert({
        user_id: candidate.userId,
        organization_id: exam.organization_id,
        title: `Results Published: ${exam.title}`,
        body: `Your score (${candidate.totalScore}/${exam.total_marks}, Rank #${candidate.rank}) is now available.`,
        type: 'result_published',
        action_url: '/dashboard/student#results',
      });
    }

    if (!batchId) {
      await admin.from('exams').update({ results_published: true }).eq('id', examId);
    }

    await admin.from('audit_logs').insert({
      organization_id: exam.organization_id,
      actor_id: user.id,
      action: 'exam_results_published',
      resource_type: 'exam',
      resource_id: examId,
      metadata: {
        examTitle: exam.title,
        batchId: batchId ?? null,
        publishedCount: computed.length,
      } as never,
    });

    return { publishedCount: computed.length, examId, batchId: batchId ?? null };
  }
}
