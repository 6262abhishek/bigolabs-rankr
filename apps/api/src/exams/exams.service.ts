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
