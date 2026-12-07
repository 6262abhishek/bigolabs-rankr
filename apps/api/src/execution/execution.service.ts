import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { SupportedLanguageId } from '@bigolabs/shared';
import type { AuthenticatedUser } from '../auth/current-user.decorator';
import { wrapCandidateCode } from '../questions/code-templates';
import { SupabaseService } from '../supabase/supabase.service';
import { Judge0Service } from './judge0.service';

@Injectable()
export class ExecutionService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly judge0: Judge0Service,
  ) {}

  async runOrSubmitCode(
    user: AuthenticatedUser,
    payload: {
      sessionId: string;
      questionId: string;
      language: SupportedLanguageId;
      sourceCode: string;
      submissionType: 'run' | 'submit';
      customInput?: string;
    },
  ) {
    const admin = this.supabase.getAdminClient();

    // Verify session belongs to user and is active
    const { data: session, error: sessionError } = await admin
      .from('exam_sessions')
      .select('id, exam_id, organization_id, user_id, status')
      .eq('id', payload.sessionId)
      .eq('user_id', user.id)
      .single();

    if (sessionError || !session) {
      throw new NotFoundException('Exam session not found');
    }
    if (session.status !== 'in_progress') {
      throw new ForbiddenException('Exam session is no longer active');
    }

    // Record submission
    const { data: submission, error: subError } = await admin
      .from('code_submissions')
      .insert({
        session_id: session.id,
        question_id: payload.questionId,
        user_id: user.id,
        organization_id: session.organization_id,
        language: payload.language,
        source_code: payload.sourceCode,
        custom_input: payload.customInput ?? null,
        submission_type: payload.submissionType,
        status: 'running',
      })
      .select('*')
      .single();

    if (subError || !submission) {
      throw new BadRequestException(subError?.message ?? 'Could not create submission');
    }

    const { data: job } = await admin
      .from('execution_jobs')
      .insert({
        submission_id: submission.id,
        sandbox_provider: 'judge0',
        status: 'processing',
        started_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    // Load server-side execution wrapper if question is FUNCTION_BASED
    let executableSource = payload.sourceCode;
    const { data: qMeta } = await admin
      .from('questions')
      .select('execution_mode')
      .eq('id', payload.questionId)
      .maybeSingle();

    if (qMeta?.execution_mode === 'FUNCTION_BASED') {
      const { data: execCfg } = await admin
        .from('question_execution_configs')
        .select('driver_code')
        .eq('question_id', payload.questionId)
        .maybeSingle();
      const driverMap = (execCfg?.driver_code ?? {}) as Record<string, string>;
      executableSource = wrapCandidateCode(driverMap[payload.language], payload.sourceCode);
    }

    // Custom input run
    if (payload.submissionType === 'run' && payload.customInput !== undefined) {
      const output = await this.judge0.executeInSandbox({
        language: payload.language,
        sourceCode: executableSource,
        stdin: payload.customInput,
      });

      const verdict = this.mapJudge0Status(output.statusId);
      const { data: result } = await admin
        .from('execution_results')
        .insert({
          submission_id: submission.id,
          job_id: job?.id ?? null,
          verdict,
          passed_test_cases: verdict === 'compilation_error' || verdict === 'runtime_error' ? 0 : 1,
          total_test_cases: 1,
          score: 0,
          execution_time_ms: output.timeMs,
          memory_kb: output.memoryKb,
          stdout: output.stdout,
          stderr: output.stderr,
          compile_output: output.compileOutput,
          sample_case_results: [],
        })
        .select('*')
        .single();

      await admin.from('code_submissions').update({ status: 'completed' }).eq('id', submission.id);
      if (job) {
        await admin
          .from('execution_jobs')
          .update({ status: 'finished', finished_at: new Date().toISOString() })
          .eq('id', job.id);
      }

      return { submission, result };
    }

    // Fetch test cases server-side via admin client (hidden test cases never leave the server)
    const testCaseQuery = admin
      .from('test_cases')
      .select('id, input_data, expected_output, is_hidden, weight, order_index')
      .eq('question_id', payload.questionId)
      .order('order_index', { ascending: true });

    if (payload.submissionType === 'run') {
      testCaseQuery.eq('is_hidden', false);
    }

    const { data: testCases } = await testCaseQuery;
    const cases = testCases ?? [];

    const { data: examQuestion } = await admin
      .from('exam_questions')
      .select('marks')
      .eq('exam_id', session.exam_id)
      .eq('question_id', payload.questionId)
      .maybeSingle();

    const maxMarks = examQuestion?.marks ?? 20;
    let passedCount = 0;
    let passedWeight = 0;
    let totalWeight = 0;
    let maxTimeMs = 0;
    let maxMemoryKb = 0;
    let overallVerdict:
      | 'accepted'
      | 'wrong_answer'
      | 'time_limit_exceeded'
      | 'memory_limit_exceeded'
      | 'compilation_error'
      | 'runtime_error'
      | 'internal_error' = 'accepted';
    let compileOutput: string | null = null;
    let stderr: string | null = null;
    const sampleCaseResults: Array<{
      index: number;
      passed: boolean;
      verdict: string;
      actualOutput: string | null;
      expectedOutput: string;
      timeMs: number | null;
    }> = [];

    for (let i = 0; i < cases.length; i++) {
      const tc = cases[i];
      totalWeight += tc.weight;
      const out = await this.judge0.executeInSandbox({
        language: payload.language,
        sourceCode: executableSource,
        stdin: tc.input_data,
      });

      if (out.timeMs && out.timeMs > maxTimeMs) maxTimeMs = out.timeMs;
      if (out.memoryKb && out.memoryKb > maxMemoryKb) maxMemoryKb = out.memoryKb;
      if (out.compileOutput) compileOutput = out.compileOutput;
      if (out.stderr) stderr = out.stderr;

      const mapped = this.mapJudge0Status(out.statusId);
      const actualTrimmed = (out.stdout ?? '').trim();
      const expectedTrimmed = tc.expected_output.trim();
      const passed = out.statusId === 3 && actualTrimmed === expectedTrimmed;

      if (passed) {
        passedCount += 1;
        passedWeight += tc.weight;
      } else if (overallVerdict === 'accepted') {
        overallVerdict = out.statusId === 3 ? 'wrong_answer' : mapped;
      }

      if (!tc.is_hidden) {
        sampleCaseResults.push({
          index: i + 1,
          passed,
          verdict: passed ? 'accepted' : out.statusId === 3 ? 'wrong_answer' : mapped,
          actualOutput: out.stdout,
          expectedOutput: tc.expected_output,
          timeMs: out.timeMs,
        });
      }

      if (mapped === 'compilation_error') {
        overallVerdict = 'compilation_error';
        break;
      }
    }

    const score =
      payload.submissionType === 'submit' && totalWeight > 0
        ? Number(((passedWeight / totalWeight) * maxMarks).toFixed(2))
        : 0;

    const { data: result } = await admin
      .from('execution_results')
      .insert({
        submission_id: submission.id,
        job_id: job?.id ?? null,
        verdict: overallVerdict,
        passed_test_cases: passedCount,
        total_test_cases: cases.length,
        score,
        execution_time_ms: maxTimeMs || null,
        memory_kb: maxMemoryKb || null,
        stderr,
        compile_output: compileOutput,
        sample_case_results: sampleCaseResults,
      })
      .select('*')
      .single();

    await admin.from('code_submissions').update({ status: 'completed' }).eq('id', submission.id);
    if (job) {
      await admin
        .from('execution_jobs')
        .update({ status: 'finished', finished_at: new Date().toISOString() })
        .eq('id', job.id);
    }

    return { submission, result };
  }

  private mapJudge0Status(statusId: number) {
    if (statusId === 3) return 'accepted' as const;
    if (statusId === 4) return 'wrong_answer' as const;
    if (statusId === 5) return 'time_limit_exceeded' as const;
    if (statusId === 6) return 'compilation_error' as const;
    if (statusId >= 7 && statusId <= 12) return 'runtime_error' as const;
    return 'internal_error' as const;
  }
}
