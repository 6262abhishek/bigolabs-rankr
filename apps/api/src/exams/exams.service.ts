import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import type { AuthenticatedUser } from '../auth/current-user.decorator';

@Injectable()
export class ExamsService {
  constructor(private readonly supabase: SupabaseService) {}

  async createExam(
    user: AuthenticatedUser,
    payload: {
      organizationId?: string;
      title: string;
      description?: string;
      institutionName?: string;
      courseDegree?: string;
      semesterYear?: string;
      durationMinutes: number;
      totalMarks?: number;
      startsAt: string;
      endsAt: string;
      maxAttempts?: number;
      allowedLanguages?: string[];
      negativeMarkingPercent?: number;
      randomizeQuestions?: boolean;
      autoSubmitOnTimeout?: boolean;
      requireDesktopApp?: boolean;
      status?: 'draft' | 'scheduled' | 'active';
      questions: Array<{ questionId: string; marks: number; orderIndex: number }>;
      batchIds?: string[];
    },
  ) {
    const orgId = payload.organizationId ?? user.memberships[0]?.organizationId;
    if (!orgId) throw new BadRequestException('organizationId is required');

    if (!user.isSuperAdmin) {
      const isStaff = user.memberships.some(
        (m) => m.organizationId === orgId && (m.roleCode === 'trainer' || m.roleCode === 'org_admin'),
      );
      if (!isStaff) throw new ForbiddenException('Trainer or Org Admin role required');
    }

    if (!payload.questions || payload.questions.length === 0) {
      throw new BadRequestException('At least one question is required');
    }

    const admin = this.supabase.getAdminClient();
    const computedMarks = payload.questions.reduce((acc, q) => acc + q.marks, 0);

    const { data: exam, error } = await admin
      .from('exams')
      .insert({
        organization_id: orgId,
        created_by: user.id,
        title: payload.title.trim(),
        description: payload.description?.trim() ?? '',
        institution_name: payload.institutionName?.trim() || null,
        course_degree: payload.courseDegree?.trim() || null,
        semester_year: payload.semesterYear?.trim() || null,
        duration_minutes: payload.durationMinutes,
        total_marks: payload.totalMarks ?? computedMarks,
        starts_at: payload.startsAt,
        ends_at: payload.endsAt,
        max_attempts: payload.maxAttempts ?? 1,
        allowed_languages: payload.allowedLanguages ?? ['c', 'cpp', 'java', 'python', 'javascript'],
        negative_marking_percent: payload.negativeMarkingPercent ?? 0,
        randomize_questions: payload.randomizeQuestions ?? true,
        auto_submit_on_timeout: payload.autoSubmitOnTimeout ?? true,
        require_desktop_app: payload.requireDesktopApp ?? true,
        status: payload.status ?? 'active',
      })
      .select('*')
      .single();

    if (error || !exam) {
      throw new BadRequestException(error?.message ?? 'Failed to create examination');
    }

    await admin.from('exam_questions').insert(
      payload.questions.map((q, idx) => ({
        exam_id: exam.id,
        question_id: q.questionId,
        marks: q.marks,
        order_index: q.orderIndex ?? idx,
      })),
    );

    await admin.from('audit_logs').insert({
      organization_id: orgId,
      actor_id: user.id,
      action: 'exam_created',
      resource_type: 'exam',
      resource_id: exam.id,
      metadata: { title: exam.title, totalMarks: exam.total_marks, questionCount: payload.questions.length } as never,
    });

    if (payload.batchIds && payload.batchIds.length > 0) {
      await this.assignExamToBatches(user, exam.id, payload.batchIds);
    }

    return exam;
  }

  async assignExamToBatches(user: AuthenticatedUser, examId: string, batchIds: string[]) {
    const admin = this.supabase.getAdminClient();
    const { data: exam } = await admin
      .from('exams')
      .select('id, organization_id, title, starts_at')
      .eq('id', examId)
      .maybeSingle();

    if (!exam) throw new NotFoundException('Examination not found');

    if (!user.isSuperAdmin) {
      const isStaff = user.memberships.some(
        (m) => m.organizationId === exam.organization_id && (m.roleCode === 'trainer' || m.roleCode === 'org_admin'),
      );
      if (!isStaff) throw new ForbiddenException('Insufficient permissions for this organization');
    }

    let assignedStudentsCount = 0;
    const uniqueBatchIds = Array.from(new Set(batchIds));

    for (const bId of uniqueBatchIds) {
      const { data: batch } = await admin
        .from('batches')
        .select('id, organization_id')
        .eq('id', bId)
        .eq('organization_id', exam.organization_id)
        .maybeSingle();

      if (!batch) {
        throw new BadRequestException(`Batch ${bId} does not belong to this organization`);
      }

      const { data: existing } = await admin
        .from('exam_assignments')
        .select('id')
        .eq('exam_id', examId)
        .eq('batch_id', bId)
        .maybeSingle();

      if (!existing) {
        await admin.from('exam_assignments').insert({
          exam_id: examId,
          organization_id: exam.organization_id,
          batch_id: bId,
          assigned_by: user.id,
        });
      }

      const { data: members } = await admin
        .from('batch_members')
        .select('user_id')
        .eq('batch_id', bId)
        .eq('member_role', 'student');

      const studentIds = (members ?? []).map((m) => m.user_id);
      assignedStudentsCount += studentIds.length;

      if (studentIds.length > 0) {
        await admin.from('notifications').insert(
          studentIds.map((uid) => ({
            user_id: uid,
            organization_id: exam.organization_id,
            title: `New Exam Assigned: ${exam.title}`,
            body: `An examination has been assigned to your batch (starts ${new Date(exam.starts_at).toLocaleString()}).`,
            type: 'exam_assigned',
            action_url: '/dashboard/student?tab=my-exams',
          })),
        );
      }
    }

    await admin.from('audit_logs').insert({
      organization_id: exam.organization_id,
      actor_id: user.id,
      action: 'exam_assigned_to_batches',
      resource_type: 'exam',
      resource_id: examId,
      metadata: { batchIds: uniqueBatchIds, assignedStudentsCount } as never,
    });

    return { examId, assignedBatchCount: uniqueBatchIds.length, assignedStudentsCount };
  }

  async startSession(user: AuthenticatedUser, examId: string, deviceId?: string) {
    const userClient = this.supabase.getUserClient(user.accessToken);

    const { data: exam, error: examError } = await userClient
      .from('exams')
      .select('id, organization_id, duration_minutes, starts_at, ends_at, randomize_questions, status')
      .eq('id', examId)
      .single();

    if (examError || !exam) {
      throw new NotFoundException('Examination not found or not assigned');
    }

    const now = new Date();
    if (now < new Date(exam.starts_at) || now > new Date(exam.ends_at)) {
      throw new ForbiddenException('Examination is outside its scheduled window');
    }

    const { data: existingSession } = await userClient
      .from('exam_sessions')
      .select('*')
      .eq('exam_id', examId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (existingSession) {
      if (existingSession.status === 'submitted' || existingSession.status === 'auto_submitted') {
        throw new BadRequestException('You have already submitted this examination');
      }
      return existingSession;
    }

    const { data: examQuestions } = await userClient
      .from('exam_questions')
      .select('question_id, order_index')
      .eq('exam_id', examId)
      .order('order_index', { ascending: true });

    let questionOrder = (examQuestions ?? []).map((q) => q.question_id);
    if (exam.randomize_questions && questionOrder.length > 1) {
      questionOrder = [...questionOrder].sort(() => Math.random() - 0.5);
    }

    const expiresAt = new Date(
      Math.min(
        now.getTime() + exam.duration_minutes * 60 * 1000,
        new Date(exam.ends_at).getTime(),
      ),
    ).toISOString();

    const { data: session, error: createError } = await userClient
      .from('exam_sessions')
      .insert({
        exam_id: examId,
        organization_id: exam.organization_id,
        user_id: user.id,
        device_id: deviceId ?? null,
        status: 'in_progress',
        question_order: questionOrder,
        started_at: now.toISOString(),
        expires_at: expiresAt,
        last_heartbeat_at: now.toISOString(),
      })
      .select('*')
      .single();

    if (createError || !session) {
      throw new BadRequestException(createError?.message ?? 'Failed to start exam session');
    }

    return session;
  }

  async autosaveResponse(
    user: AuthenticatedUser,
    sessionId: string,
    payload: {
      questionId: string;
      language: 'c' | 'cpp' | 'java' | 'python' | 'javascript';
      sourceCode: string;
      markedForReview?: boolean;
    },
  ) {
    const userClient = this.supabase.getUserClient(user.accessToken);
    const { data: session } = await userClient
      .from('exam_sessions')
      .select('id, status, expires_at')
      .eq('id', sessionId)
      .eq('user_id', user.id)
      .single();

    if (!session || session.status !== 'in_progress') {
      throw new ForbiddenException('Session is not active');
    }

    const { data, error } = await userClient
      .from('exam_responses')
      .upsert(
        {
          session_id: sessionId,
          question_id: payload.questionId,
          language: payload.language,
          source_code: payload.sourceCode,
          marked_for_review: payload.markedForReview ?? false,
          last_saved_at: new Date().toISOString(),
        },
        { onConflict: 'session_id,question_id' },
      )
      .select('*')
      .single();

    if (error) {
      throw new BadRequestException(error.message);
    }

    await userClient
      .from('exam_sessions')
      .update({ last_heartbeat_at: new Date().toISOString() })
      .eq('id', sessionId);

    return data;
  }

  async submitSession(user: AuthenticatedUser, sessionId: string, autoSubmitted = false) {
    const userClient = this.supabase.getUserClient(user.accessToken);
    const { data: session, error: sessionErr } = await userClient
      .from('exam_sessions')
      .select('*')
      .eq('id', sessionId)
      .eq('user_id', user.id)
      .single();

    if (sessionErr || !session) {
      throw new NotFoundException('Session not found');
    }
    if (session.status === 'submitted' || session.status === 'auto_submitted') {
      return session;
    }

    const { data: updated, error } = await userClient
      .from('exam_sessions')
      .update({
        status: autoSubmitted ? 'auto_submitted' : 'submitted',
        submitted_at: new Date().toISOString(),
      })
      .eq('id', sessionId)
      .select('*')
      .single();

    if (error) {
      throw new BadRequestException(error.message);
    }

    return updated;
  }
}
