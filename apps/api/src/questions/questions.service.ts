import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Database } from '@bigolabs/shared';
import type { AuthenticatedUser } from '../auth/current-user.decorator';
import { SupabaseService } from '../supabase/supabase.service';
import {
  generateDriverCode,
  generateStarterCode,
  type FunctionSignature,
} from './code-templates';
import {
  QuestionsDsaService,
  type EditorialInput,
  type ExampleInput,
  type HintInput,
} from './questions-dsa.service';

export interface TestCaseInput {
  inputData: string;
  expectedOutput: string;
  explanation?: string;
  weight?: number;
  groupName?: string;
}

@Injectable()
export class QuestionsService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly dsaService: QuestionsDsaService,
  ) {}

  private resolveStaffOrgId(user: AuthenticatedUser, requestedOrgId?: string): string {
    if (user.isSuperAdmin) {
      if (requestedOrgId) return requestedOrgId;
      const first = user.memberships[0]?.organizationId;
      if (!first) throw new BadRequestException('organizationId is required');
      return first;
    }

    const staff = user.memberships.find((m) =>
      (requestedOrgId ? m.organizationId === requestedOrgId : true) &&
      (m.roleCode === 'trainer' || m.roleCode === 'org_admin'),
    );
    if (!staff) {
      throw new ForbiddenException('Trainer or Organization Admin access required');
    }
    return staff.organizationId;
  }

  async listQuestions(
    user: AuthenticatedUser,
    filters: {
      organizationId?: string;
      search?: string;
      difficulty?: string;
      company?: string;
      language?: string;
      topic?: string;
      marks?: string;
      executionMode?: string;
      verificationStatus?: string;
      status?: string;
      includeShared?: string;
      sort?: 'newest' | 'oldest' | 'difficulty';
      includeArchived?: string;
    },
  ) {
    const orgId = this.resolveStaffOrgId(user, filters.organizationId);
    const admin = this.supabase.getAdminClient();

    let query = admin
      .from('questions')
      .select('*, profiles(full_name, email), question_versions(*), test_cases(*), question_examples(*), question_hints(*), question_media(*), question_topic_links(is_primary, dsa_topics(id, name, slug, category))');

    if (filters.includeShared === 'true') {
      query = query.or(`organization_id.eq.${orgId},is_shared_library.eq.true`);
    } else {
      query = query.eq('organization_id', orgId);
    }

    if (filters.includeArchived !== 'true') {
      query = query.eq('is_archived', false);
    }
    if (filters.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }
    if (filters.verificationStatus && filters.verificationStatus !== 'all') {
      query = query.eq('verification_status', filters.verificationStatus);
    }
    if (filters.difficulty && filters.difficulty !== 'all') {
      query = query.eq('difficulty', filters.difficulty);
    }
    if (filters.company && filters.company !== 'all') {
      query = query.ilike('company_name', `%${filters.company}%`);
    }
    if (filters.marks && !Number.isNaN(Number(filters.marks))) {
      query = query.eq('default_marks', Number(filters.marks));
    }
    if (filters.executionMode && filters.executionMode !== 'all') {
      query = query.eq('execution_mode', filters.executionMode);
    }

    const ascending = filters.sort === 'oldest';
    query = query.order('created_at', { ascending });

    const { data, error } = await query;
    if (error) throw new BadRequestException(error.message);

    let rows = data ?? [];
    if (filters.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      rows = rows.filter((r) => r.title.toLowerCase().includes(q));
    }
    if (filters.language && filters.language !== 'all') {
      rows = rows.filter((r) => (r.allowed_languages ?? []).includes(filters.language!));
    }
    if (filters.topic && filters.topic !== 'all') {
      const t = filters.topic.toLowerCase();
      rows = rows.filter((r) => (r.tags ?? []).some((tag) => tag.toLowerCase().includes(t)));
    }
    if (filters.sort === 'difficulty') {
      const order: Record<string, number> = { easy: 1, medium: 2, hard: 3 };
      rows = [...rows].sort((a, b) => (order[a.difficulty] ?? 9) - (order[b.difficulty] ?? 9));
    }

    return rows;
  }

  async createQuestion(
    user: AuthenticatedUser,
    payload: {
      organizationId?: string;
      title: string;
      problemStatement: string;
      inputFormat?: string;
      outputFormat?: string;
      constraintsText?: string;
      sampleExplanation?: string;
      difficulty: 'easy' | 'medium' | 'hard';
      executionMode?: 'FUNCTION_BASED' | 'STANDARD_INPUT_OUTPUT';
      functionSignature?: FunctionSignature;
      starterCode?: Record<string, string>;
      driverCode?: Record<string, string>;
      allowedLanguages?: string[];
      tags?: string[];
      companyName?: string;
      companyTags?: string[];
      sourceReference?: string;
      isSourceVerified?: boolean;
      verificationStatus?: 'verified_company' | 'trainer_provided' | 'unverified' | 'original_bigolabs';
      status?: 'draft' | 'published' | 'archived';
      slug?: string;
      estimatedMinutes?: number;
      isSharedLibrary?: boolean;
      visualizerConfig?: Record<string, unknown>;
      className?: string;
      requiredImports?: Record<string, string>;
      topicIds?: string[];
      primaryTopicId?: string;
      examples?: ExampleInput[];
      hints?: HintInput[];
      editorial?: EditorialInput;
      timeLimitMs?: number;
      memoryLimitKb?: number;
      defaultMarks?: number;
      visibleTestCases?: TestCaseInput[];
      hiddenTestCases?: TestCaseInput[];
    },
  ) {
    const orgId = this.resolveStaffOrgId(user, payload.organizationId);
    const admin = this.supabase.getAdminClient();
    const slug = payload.slug?.trim()
      ? `${payload.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-')}-${Date.now().toString().slice(-4)}`
      : `${payload.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'q'}-${Date.now()}`;

    const defaultMarks =
      payload.defaultMarks ??
      (payload.difficulty === 'easy' ? 20 : payload.difficulty === 'medium' ? 30 : 50);

    const executionMode = payload.executionMode ?? 'STANDARD_INPUT_OUTPUT';
    if (executionMode === 'FUNCTION_BASED' && !payload.functionSignature && !payload.starterCode) {
      throw new BadRequestException('functionSignature or starterCode is required for FUNCTION_BASED questions');
    }

    const starterCode =
      payload.starterCode ??
      (executionMode === 'FUNCTION_BASED' && payload.functionSignature
        ? generateStarterCode(payload.functionSignature)
        : {});

    const driverCode =
      payload.driverCode ??
      (executionMode === 'FUNCTION_BASED' && payload.functionSignature
        ? generateDriverCode(payload.functionSignature)
        : {});

    const qStatus = payload.status ?? 'published';
    const verificationStatus =
      payload.verificationStatus ?? (payload.isSourceVerified ? 'verified_company' : 'trainer_provided');

    const { data: q, error: qErr } = await admin
      .from('questions')
      .insert({
        organization_id: orgId,
        created_by: user.id,
        title: payload.title.trim(),
        slug,
        difficulty: payload.difficulty,
        execution_mode: executionMode,
        default_marks: defaultMarks,
        tags: payload.tags ?? [],
        allowed_languages: payload.allowedLanguages ?? ['c', 'cpp', 'java', 'python', 'javascript'],
        company_name: payload.companyName?.trim() || payload.companyTags?.[0] || null,
        company_tags: payload.companyTags ?? (payload.companyName ? [payload.companyName.trim()] : []),
        source_reference: payload.sourceReference?.trim() || null,
        is_source_verified: verificationStatus === 'verified_company' || Boolean(payload.isSourceVerified),
        verification_status: verificationStatus,
        status: qStatus,
        estimated_minutes: payload.estimatedMinutes ?? 30,
        is_shared_library: user.isSuperAdmin ? Boolean(payload.isSharedLibrary) : false,
        visualizer_config: (payload.visualizerConfig ?? null) as never,
        is_published: qStatus === 'published',
      })
      .select('*')
      .single();

    if (qErr || !q) {
      throw new BadRequestException(qErr?.message ?? 'Failed to create question');
    }

    await admin.from('question_versions').insert({
      question_id: q.id,
      version_number: 1,
      problem_statement: payload.problemStatement,
      input_format: payload.inputFormat ?? '',
      output_format: payload.outputFormat ?? '',
      constraints_text: payload.constraintsText ?? '',
      sample_explanation: payload.sampleExplanation ?? null,
      starter_code: starterCode as never,
      function_signature: (payload.functionSignature ?? null) as never,
      class_name: payload.className ?? 'Solution',
      required_imports: (payload.requiredImports ?? {}) as never,
      time_limit_ms: payload.timeLimitMs ?? 2000,
      memory_limit_kb: payload.memoryLimitKb ?? 262144,
      created_by: user.id,
    });

    if (executionMode === 'FUNCTION_BASED' || Object.keys(driverCode).length > 0) {
      await admin.from('question_execution_configs').upsert({
        question_id: q.id,
        organization_id: orgId,
        function_signature: (payload.functionSignature ?? null) as never,
        driver_code: driverCode as never,
      });
    }

    const casesToInsert: Array<Database['public']['Tables']['test_cases']['Insert']> = [];
    let idx = 0;
    for (const vc of payload.visibleTestCases ?? []) {
      if (vc.inputData !== undefined || vc.expectedOutput !== undefined) {
        casesToInsert.push({
          question_id: q.id,
          input_data: vc.inputData ?? '',
          expected_output: vc.expectedOutput ?? '',
          explanation: vc.explanation ?? null,
          is_hidden: false,
          order_index: idx++,
        });
      }
    }
    for (const hc of payload.hiddenTestCases ?? []) {
      if (hc.inputData !== undefined || hc.expectedOutput !== undefined) {
        casesToInsert.push({
          question_id: q.id,
          input_data: hc.inputData ?? '',
          expected_output: hc.expectedOutput ?? '',
          is_hidden: true,
          order_index: idx++,
        });
      }
    }
    if (casesToInsert.length > 0) {
      await admin.from('test_cases').insert(casesToInsert);
    }

    await this.dsaService.saveQuestionExtras(q.id, {
      topicIds: payload.topicIds,
      primaryTopicId: payload.primaryTopicId,
      examples: payload.examples,
      hints: payload.hints,
      editorial: payload.editorial,
    });

    await admin.from('audit_logs').insert({
      organization_id: orgId,
      actor_id: user.id,
      action: 'question_created',
      resource_type: 'question',
      resource_id: q.id,
      metadata: { title: q.title, difficulty: q.difficulty, companyName: q.company_name } as never,
    });

    return q;
  }

  async updateQuestion(
    user: AuthenticatedUser,
    questionId: string,
    payload: {
      title?: string;
      difficulty?: 'easy' | 'medium' | 'hard';
      defaultMarks?: number;
      companyName?: string;
      companyTags?: string[];
      sourceReference?: string;
      isSourceVerified?: boolean;
      verificationStatus?: 'verified_company' | 'trainer_provided' | 'unverified' | 'original_bigolabs';
      status?: 'draft' | 'published' | 'archived';
      estimatedMinutes?: number;
      isSharedLibrary?: boolean;
      visualizerConfig?: Record<string, unknown>;
      tags?: string[];
      allowedLanguages?: string[];
      isArchived?: boolean;
      problemStatement?: string;
      constraintsText?: string;
      starterCode?: Record<string, string>;
      topicIds?: string[];
      primaryTopicId?: string;
      examples?: ExampleInput[];
      hints?: HintInput[];
      editorial?: EditorialInput;
    },
  ) {
    const admin = this.supabase.getAdminClient();
    const { data: existing } = await admin
      .from('questions')
      .select('id, organization_id')
      .eq('id', questionId)
      .maybeSingle();

    if (!existing) throw new NotFoundException('Question not found');
    this.resolveStaffOrgId(user, existing.organization_id);

    const updates: Database['public']['Tables']['questions']['Update'] = {};
    if (payload.title !== undefined) updates.title = payload.title.trim();
    if (payload.difficulty !== undefined) updates.difficulty = payload.difficulty;
    if (payload.defaultMarks !== undefined) updates.default_marks = payload.defaultMarks;
    if (payload.companyName !== undefined) updates.company_name = payload.companyName.trim() || null;
    if (payload.companyTags !== undefined) updates.company_tags = payload.companyTags;
    if (payload.sourceReference !== undefined) updates.source_reference = payload.sourceReference.trim() || null;
    if (payload.isSourceVerified !== undefined) updates.is_source_verified = payload.isSourceVerified;
    if (payload.verificationStatus !== undefined) {
      updates.verification_status = payload.verificationStatus;
      updates.is_source_verified = payload.verificationStatus === 'verified_company';
    }
    if (payload.status !== undefined) {
      updates.status = payload.status;
      updates.is_published = payload.status === 'published';
      updates.is_archived = payload.status === 'archived';
    }
    if (payload.estimatedMinutes !== undefined) updates.estimated_minutes = payload.estimatedMinutes;
    if (payload.isSharedLibrary !== undefined && user.isSuperAdmin) {
      updates.is_shared_library = payload.isSharedLibrary;
    }
    if (payload.visualizerConfig !== undefined) {
      updates.visualizer_config = payload.visualizerConfig as never;
    }
    if (payload.tags !== undefined) updates.tags = payload.tags;
    if (payload.allowedLanguages !== undefined) updates.allowed_languages = payload.allowedLanguages;
    if (payload.isArchived !== undefined) {
      updates.is_archived = payload.isArchived;
      updates.status = payload.isArchived ? 'archived' : 'published';
    }

    const { data, error } = await admin
      .from('questions')
      .update(updates)
      .eq('id', questionId)
      .select('*')
      .single();

    if (error || !data) throw new BadRequestException(error?.message ?? 'Failed to update question');

    if (payload.problemStatement !== undefined || payload.constraintsText !== undefined || payload.starterCode !== undefined) {
      const vUpdates: Database['public']['Tables']['question_versions']['Update'] = {};
      if (payload.problemStatement !== undefined) vUpdates.problem_statement = payload.problemStatement;
      if (payload.constraintsText !== undefined) vUpdates.constraints_text = payload.constraintsText;
      if (payload.starterCode !== undefined) vUpdates.starter_code = payload.starterCode as never;
      await admin.from('question_versions').update(vUpdates).eq('question_id', questionId).eq('version_number', 1);
    }

    await this.dsaService.saveQuestionExtras(questionId, {
      topicIds: payload.topicIds,
      primaryTopicId: payload.primaryTopicId,
      examples: payload.examples,
      hints: payload.hints,
      editorial: payload.editorial,
    });

    return data;
  }

  async duplicateQuestion(user: AuthenticatedUser, questionId: string) {
    const admin = this.supabase.getAdminClient();
    const { data: orig } = await admin
      .from('questions')
      .select('*, question_versions(*), test_cases(*)')
      .eq('id', questionId)
      .maybeSingle();

    if (!orig) throw new NotFoundException('Question not found');
    this.resolveStaffOrgId(user, orig.organization_id);

    const versions = (orig.question_versions ?? []) as Array<Database['public']['Tables']['question_versions']['Row']>;
    const v1 = versions[0];
    const cases = (orig.test_cases ?? []) as Array<Database['public']['Tables']['test_cases']['Row']>;

    return this.createQuestion(user, {
      organizationId: orig.organization_id,
      title: `${orig.title} (Copy)`,
      problemStatement: v1?.problem_statement ?? '',
      inputFormat: v1?.input_format ?? '',
      outputFormat: v1?.output_format ?? '',
      constraintsText: v1?.constraints_text ?? '',
      sampleExplanation: v1?.sample_explanation ?? undefined,
      difficulty: orig.difficulty as 'easy' | 'medium' | 'hard',
      allowedLanguages: orig.allowed_languages,
      tags: orig.tags,
      companyName: orig.company_name ?? undefined,
      sourceReference: orig.source_reference ?? undefined,
      isSourceVerified: orig.is_source_verified,
      timeLimitMs: v1?.time_limit_ms,
      memoryLimitKb: v1?.memory_limit_kb,
      defaultMarks: orig.default_marks,
      visibleTestCases: cases
        .filter((c) => !c.is_hidden)
        .map((c) => ({ inputData: c.input_data, expectedOutput: c.expected_output, explanation: c.explanation ?? undefined })),
      hiddenTestCases: cases
        .filter((c) => c.is_hidden)
        .map((c) => ({ inputData: c.input_data, expectedOutput: c.expected_output })),
    });
  }
}
