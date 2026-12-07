import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import ExcelJS from 'exceljs';
import { parse as parseCsv } from 'csv-parse/sync';
import type { Database } from '@bigolabs/shared';
import type { AuthenticatedUser } from '../auth/current-user.decorator';
import { SupabaseService } from '../supabase/supabase.service';

const ALLOWED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
]);

export interface ExampleInput {
  exampleNumber?: number;
  inputText: string;
  outputText: string;
  explanation?: string;
  imagePath?: string;
}

export interface HintInput {
  hintNumber?: number;
  contentMarkdown: string;
  isEnabled?: boolean;
}

export interface EditorialInput {
  approachMarkdown: string;
  pseudocode?: string;
  solutionsJson?: Record<string, string>;
  timeComplexity?: string;
  spaceComplexity?: string;
  isVisibleToStudents?: boolean;
}

@Injectable()
export class QuestionsDsaService {
  constructor(private readonly supabase: SupabaseService) {}

  private resolveStaffOrgId(user: AuthenticatedUser, requestedOrgId?: string): string {
    if (user.isSuperAdmin) {
      if (requestedOrgId) return requestedOrgId;
      const first = user.memberships[0]?.organizationId;
      if (!first) throw new BadRequestException('organizationId is required');
      return first;
    }
    const staff = user.memberships.find(
      (m) =>
        (requestedOrgId ? m.organizationId === requestedOrgId : true) &&
        (m.roleCode === 'trainer' || m.roleCode === 'org_admin'),
    );
    if (!staff) throw new ForbiddenException('Trainer or Organization Admin access required');
    return staff.organizationId;
  }

  private async verifyQuestionStaffAccess(user: AuthenticatedUser, questionId: string) {
    const admin = this.supabase.getAdminClient();
    const { data: q } = await admin
      .from('questions')
      .select('id, organization_id, title')
      .eq('id', questionId)
      .single();
    if (!q) throw new NotFoundException('Question not found');
    if (!user.isSuperAdmin) {
      const allowed = user.memberships.some(
        (m) =>
          m.organizationId === q.organization_id &&
          (m.roleCode === 'trainer' || m.roleCode === 'org_admin'),
      );
      if (!allowed) throw new ForbiddenException('Access denied to this question');
    }
    return q;
  }

  async listTopics() {
    const admin = this.supabase.getAdminClient();
    const { data, error } = await admin
      .from('dsa_topics')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true });
    if (error) throw new BadRequestException(error.message);

    const all = data ?? [];
    const categories = all.filter((t) => !t.parent_id);
    return {
      flat: all,
      tree: categories.map((cat) => ({
        ...cat,
        subtopics: all.filter((sub) => sub.parent_id === cat.id),
      })),
    };
  }

  async createTopic(
    user: AuthenticatedUser,
    payload: { name: string; slug?: string; category?: string; parentId?: string },
  ) {
    if (!user.isSuperAdmin) {
      throw new ForbiddenException('Only Super Admin can add global DSA topics');
    }
    const admin = this.supabase.getAdminClient();
    const slug = (
      payload.slug?.trim() ||
      payload.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
    );
    const { data, error } = await admin
      .from('dsa_topics')
      .insert({
        name: payload.name.trim(),
        slug,
        category: payload.category?.trim() || payload.name.trim(),
        parent_id: payload.parentId ?? null,
      })
      .select('*')
      .single();
    if (error || !data) throw new BadRequestException(error?.message ?? 'Failed to create topic');
    return data;
  }

  async saveQuestionExtras(
    questionId: string,
    payload: {
      topicIds?: string[];
      primaryTopicId?: string;
      examples?: ExampleInput[];
      hints?: HintInput[];
      editorial?: EditorialInput;
    },
  ) {
    const admin = this.supabase.getAdminClient();

    if (payload.topicIds) {
      await admin.from('question_topic_links').delete().eq('question_id', questionId);
      const uniqueIds = [...new Set(payload.topicIds)];
      if (uniqueIds.length > 0) {
        await admin.from('question_topic_links').insert(
          uniqueIds.map((topicId) => ({
            question_id: questionId,
            topic_id: topicId,
            is_primary: topicId === payload.primaryTopicId,
          })),
        );
      }
    }

    if (payload.examples) {
      await admin.from('question_examples').delete().eq('question_id', questionId);
      if (payload.examples.length > 0) {
        await admin.from('question_examples').insert(
          payload.examples.map((ex, idx) => ({
            question_id: questionId,
            example_number: ex.exampleNumber ?? idx + 1,
            input_text: ex.inputText ?? '',
            output_text: ex.outputText ?? '',
            explanation: ex.explanation ?? null,
            image_path: ex.imagePath ?? null,
            display_order: idx,
          })),
        );
      }
    }

    if (payload.hints) {
      await admin.from('question_hints').delete().eq('question_id', questionId);
      if (payload.hints.length > 0) {
        await admin.from('question_hints').insert(
          payload.hints.map((h, idx) => ({
            question_id: questionId,
            hint_number: h.hintNumber ?? idx + 1,
            content_markdown: h.contentMarkdown,
            is_enabled: h.isEnabled ?? true,
          })),
        );
      }
    }

    if (payload.editorial) {
      await admin.from('question_editorials').upsert({
        question_id: questionId,
        approach_markdown: payload.editorial.approachMarkdown ?? '',
        pseudocode: payload.editorial.pseudocode ?? null,
        solutions_json: (payload.editorial.solutionsJson ?? {}) as never,
        time_complexity: payload.editorial.timeComplexity ?? null,
        space_complexity: payload.editorial.spaceComplexity ?? null,
        is_visible_to_students: payload.editorial.isVisibleToStudents ?? false,
        updated_at: new Date().toISOString(),
      });
    }
  }

  async getStudentSafePreview(user: AuthenticatedUser, questionId: string) {
    const admin = this.supabase.getAdminClient();
    const { data: q } = await admin
      .from('questions')
      .select(
        'id, organization_id, title, slug, difficulty, execution_mode, default_marks, tags, company_name, company_tags, verification_status, is_source_verified, allowed_languages, estimated_minutes, status, is_shared_library, visualizer_config, question_versions(problem_statement, input_format, output_format, constraints_text, sample_explanation, starter_code, class_name, required_imports, time_limit_ms, memory_limit_kb), question_examples(*), question_hints(*), question_media(*), question_topic_links(is_primary, dsa_topics(id, name, slug, category))',
      )
      .eq('id', questionId)
      .single();

    if (!q) throw new NotFoundException('Question not found');

    const isStaff =
      user.isSuperAdmin ||
      user.memberships.some(
        (m) =>
          m.organizationId === q.organization_id &&
          (m.roleCode === 'trainer' || m.roleCode === 'org_admin'),
      );

    // Fetch ONLY visible (non-hidden) test cases for preview
    const { data: visibleCases } = await admin
      .from('test_cases')
      .select('id, input_data, expected_output, explanation, order_index')
      .eq('question_id', questionId)
      .eq('is_hidden', false)
      .order('order_index', { ascending: true });

    // Generate short-lived signed URLs for question media
    const mediaList = (
      (q.question_media ?? []) as Array<{
        id: string;
        storage_path: string;
        media_type: string;
        alt_text: string;
        caption: string | null;
        align: string;
        width_px: number | null;
        display_order: number;
      }>
    ).sort((a, b) => a.display_order - b.display_order);

    const signedMedia = await Promise.all(
      mediaList.map(async (m) => {
        const { data: signed } = await admin.storage
          .from('question-media')
          .createSignedUrl(m.storage_path, 3600);
        return { ...m, signedUrl: signed?.signedUrl ?? null };
      }),
    );

    // Editorial only for staff or if marked visible
    const { data: editorial } = await admin
      .from('question_editorials')
      .select('*')
      .eq('question_id', questionId)
      .maybeSingle();

    const hints = (
      (q.question_hints ?? []) as Array<{
        id: string;
        hint_number: number;
        content_markdown: string;
        is_enabled: boolean;
      }>
    )
      .filter((h) => isStaff || h.is_enabled)
      .sort((a, b) => a.hint_number - b.hint_number);

    return {
      ...q,
      test_cases: visibleCases ?? [],
      question_media: signedMedia,
      question_hints: hints,
      editorial: isStaff || editorial?.is_visible_to_students ? editorial : null,
    };
  }

  async uploadQuestionMedia(
    user: AuthenticatedUser,
    questionId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    meta: { altText?: string; caption?: string; align?: 'left' | 'center' | 'right'; widthPx?: number },
  ) {
    const q = await this.verifyQuestionStaffAccess(user, questionId);
    if (!ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      throw new BadRequestException('Unsupported image type. Allowed: PNG, JPG, JPEG, WEBP, SVG');
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new BadRequestException('Image size must be 5 MB or less');
    }

    const admin = this.supabase.getAdminClient();
    const safeExt = file.originalname.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
    const storagePath = `${q.organization_id}/${questionId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

    const { error: uploadErr } = await admin.storage
      .from('question-media')
      .upload(storagePath, file.buffer, { contentType: file.mimetype, upsert: false });
    if (uploadErr) throw new BadRequestException(uploadErr.message);

    const { data: media, error: dbErr } = await admin
      .from('question_media')
      .insert({
        question_id: questionId,
        organization_id: q.organization_id,
        storage_path: storagePath,
        media_type: file.mimetype,
        alt_text: meta.altText ?? file.originalname,
        caption: meta.caption ?? null,
        align: meta.align ?? 'center',
        width_px: meta.widthPx ?? null,
        created_by: user.id,
      })
      .select('*')
      .single();

    if (dbErr || !media) throw new BadRequestException(dbErr?.message ?? 'Failed to save media record');

    const { data: signed } = await admin.storage
      .from('question-media')
      .createSignedUrl(storagePath, 3600);

    return { ...media, signedUrl: signed?.signedUrl ?? null };
  }

  async deleteQuestionMedia(user: AuthenticatedUser, questionId: string, mediaId: string) {
    await this.verifyQuestionStaffAccess(user, questionId);
    const admin = this.supabase.getAdminClient();
    const { data: media } = await admin
      .from('question_media')
      .select('id, storage_path')
      .eq('id', mediaId)
      .eq('question_id', questionId)
      .single();
    if (!media) throw new NotFoundException('Media not found');
    await admin.storage.from('question-media').remove([media.storage_path]);
    await admin.from('question_media').delete().eq('id', mediaId);
    return { deleted: true, id: mediaId };
  }

  async bulkImportTestCases(
    user: AuthenticatedUser,
    questionId: string,
    file: { originalname: string; buffer: Buffer },
    defaultHidden = true,
  ) {
    await this.verifyQuestionStaffAccess(user, questionId);
    const admin = this.supabase.getAdminClient();
    const text = file.buffer.toString('utf8');
    let parsedRows: Array<Record<string, unknown>> = [];

    if (file.originalname.toLowerCase().endsWith('.json')) {
      const json = JSON.parse(text) as Array<Record<string, unknown>> | { testCases?: Array<Record<string, unknown>> };
      parsedRows = Array.isArray(json) ? json : (json.testCases ?? []);
    } else {
      parsedRows = parseCsv(text, { columns: true, skip_empty_lines: true, trim: true }) as Array<
        Record<string, unknown>
      >;
    }

    if (parsedRows.length === 0) {
      throw new BadRequestException('No test cases found in uploaded file');
    }

    const { count: existingCount } = await admin
      .from('test_cases')
      .select('id', { count: 'exact', head: true })
      .eq('question_id', questionId);

    const startIdx = existingCount ?? 0;
    const inserts: Array<Database['public']['Tables']['test_cases']['Insert']> = parsedRows.map((r, i) => ({
      question_id: questionId,
      input_data: String(r.inputData ?? r.input ?? ''),
      expected_output: String(r.expectedOutput ?? r.expected_output ?? r.output ?? ''),
      is_hidden:
        r.isHidden !== undefined
          ? Boolean(r.isHidden === true || String(r.isHidden).toLowerCase() === 'true')
          : defaultHidden,
      weight: Number(r.weight) > 0 ? Number(r.weight) : 1,
      group_name: String(r.groupName ?? r.group_name ?? 'default'),
      explanation: r.explanation ? String(r.explanation) : null,
      order_index: startIdx + i,
    }));

    const { data, error } = await admin.from('test_cases').insert(inserts).select('*');
    if (error) throw new BadRequestException(error.message);
    return { importedCount: (data ?? []).length };
  }

  async exportQuestions(
    user: AuthenticatedUser,
    format: 'json' | 'xlsx',
    requestedOrgId?: string,
  ): Promise<{ buffer: Buffer; contentType: string; fileName: string }> {
    const orgId = this.resolveStaffOrgId(user, requestedOrgId);
    const admin = this.supabase.getAdminClient();
    const { data: questions, error } = await admin
      .from('questions')
      .select('*, question_versions(*), question_examples(*), question_hints(*), test_cases(*)')
      .eq('organization_id', orgId)
      .eq('is_archived', false)
      .order('created_at', { ascending: false });

    if (error) throw new BadRequestException(error.message);
    const rows = questions ?? [];

    await admin.from('audit_logs').insert({
      organization_id: orgId,
      actor_id: user.id,
      action: 'questions.export',
      resource_type: 'question_bank',
      metadata: { format, count: rows.length },
    });

    if (format === 'json') {
      return {
        buffer: Buffer.from(JSON.stringify(rows, null, 2), 'utf8'),
        contentType: 'application/json',
        fileName: `bigolabs-question-bank-${Date.now()}.json`,
      };
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Question Bank');
    ws.addRow([
      'Title',
      'Slug',
      'Difficulty',
      'Execution Mode',
      'Marks',
      'Company',
      'Verification Status',
      'Topics/Tags',
      'Status',
      'Languages',
    ]);
    for (const q of rows) {
      ws.addRow([
        q.title,
        q.slug,
        q.difficulty,
        q.execution_mode,
        q.default_marks,
        q.company_name ?? (q.company_tags ?? []).join(', '),
        q.verification_status,
        (q.tags ?? []).join(', '),
        q.status,
        (q.allowed_languages ?? []).join(', '),
      ]);
    }
    return {
      buffer: Buffer.from(await wb.xlsx.writeBuffer()),
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileName: `bigolabs-question-bank-${Date.now()}.xlsx`,
    };
  }
}
