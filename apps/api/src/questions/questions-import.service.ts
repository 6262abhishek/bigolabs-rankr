import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { parse as parseCsv } from 'csv-parse/sync';
import * as path from 'path';
import type { Database } from '@bigolabs/shared';
import type { AuthenticatedUser } from '../auth/current-user.decorator';
import { SupabaseService } from '../supabase/supabase.service';
import {
  generateDriverCode,
  generateStarterCode,
  type FunctionSignature,
} from './code-templates';

const ALLOWED_LANGS = ['c', 'cpp', 'java', 'python', 'javascript'];
const MAX_ZIP_ENTRIES = 1500;
const MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;

export interface ParsedImportQuestion {
  rowNumber: number;
  title: string;
  problemStatement: string;
  difficulty: 'easy' | 'medium' | 'hard';
  defaultMarks: number;
  executionMode: 'FUNCTION_BASED' | 'STANDARD_INPUT_OUTPUT';
  functionSignature?: FunctionSignature;
  starterCode?: Record<string, string>;
  driverCode?: Record<string, string>;
  companyName?: string;
  sourceReference?: string;
  isSourceVerified: boolean;
  tags: string[];
  allowedLanguages: string[];
  inputFormat: string;
  outputFormat: string;
  constraintsText: string;
  sampleExplanation?: string;
  timeLimitMs: number;
  memoryLimitKb: number;
  visibleTestCases: Array<{ inputData: string; expectedOutput: string; explanation?: string }>;
  hiddenTestCases: Array<{ inputData: string; expectedOutput: string }>;
  examples?: Array<{ inputText: string; outputText: string; explanation?: string }>;
  hints?: Array<{ contentMarkdown: string; isEnabled?: boolean }>;
  editorial?: {
    approachMarkdown?: string;
    pseudocode?: string;
    timeComplexity?: string;
    spaceComplexity?: string;
  };
  images?: Array<{ fileName: string; mimeType: string; base64: string }>;
}

export interface ImportValidationError {
  rowNumber: number;
  title: string;
  errors: string[];
}

@Injectable()
export class QuestionsImportService {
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

  private assertSafeZipEntry(entryName: string) {
    if (!entryName || entryName.includes('\0')) {
      throw new BadRequestException('Unsafe ZIP entry detected');
    }
    const normalized = path.posix.normalize(entryName.replace(/\\/g, '/'));
    if (normalized.startsWith('..') || path.posix.isAbsolute(normalized) || normalized.includes('/../')) {
      throw new BadRequestException(`Path traversal blocked in ZIP entry: ${entryName}`);
    }
  }

  private normalizeRawRow(raw: Record<string, unknown>, rowNumber: number): {
    question?: ParsedImportQuestion;
    errors: string[];
  } {
    const errors: string[] = [];
    const title = String(raw.title ?? raw.Title ?? '').trim();
    const problemStatement = String(raw.problemStatement ?? raw.problem_statement ?? raw.ProblemStatement ?? '').trim();
    const diffRaw = String(raw.difficulty ?? raw.Difficulty ?? 'easy').trim().toLowerCase();
    const execModeRaw = String(raw.executionMode ?? raw.execution_mode ?? 'STANDARD_INPUT_OUTPUT')
      .trim()
      .toUpperCase();

    if (title.length < 2) errors.push('title is required (min 2 chars)');
    if (problemStatement.length < 5) errors.push('problemStatement is required (min 5 chars)');
    if (!['easy', 'medium', 'hard'].includes(diffRaw)) {
      errors.push(`Invalid difficulty "${diffRaw}" (expected easy|medium|hard)`);
    }
    if (!['FUNCTION_BASED', 'STANDARD_INPUT_OUTPUT'].includes(execModeRaw)) {
      errors.push(`Invalid executionMode "${execModeRaw}"`);
    }

    const difficulty = (['easy', 'medium', 'hard'].includes(diffRaw) ? diffRaw : 'easy') as
      | 'easy'
      | 'medium'
      | 'hard';
    const executionMode = (
      execModeRaw === 'FUNCTION_BASED' ? 'FUNCTION_BASED' : 'STANDARD_INPUT_OUTPUT'
    ) as 'FUNCTION_BASED' | 'STANDARD_INPUT_OUTPUT';

    const marksNum = Number(raw.defaultMarks ?? raw.default_marks ?? raw.marks);
    const defaultMarks =
      !Number.isNaN(marksNum) && marksNum > 0
        ? marksNum
        : difficulty === 'easy'
          ? 20
          : difficulty === 'medium'
            ? 30
            : 50;

    const langsRaw = raw.allowedLanguages ?? raw.allowed_languages;
    const allowedLanguages = Array.isArray(langsRaw)
      ? langsRaw.map((l) => String(l).trim().toLowerCase()).filter(Boolean)
      : typeof langsRaw === 'string' && langsRaw.trim()
        ? langsRaw.split(',').map((l) => l.trim().toLowerCase()).filter(Boolean)
        : ['c', 'cpp', 'java', 'python', 'javascript'];

    const invalidLangs = allowedLanguages.filter((l) => !ALLOWED_LANGS.includes(l));
    if (invalidLangs.length > 0) {
      errors.push(`Unsupported language(s): ${invalidLangs.join(', ')}`);
    }

    const tagsRaw = raw.tags ?? raw.topics;
    const tags = Array.isArray(tagsRaw)
      ? tagsRaw.map((t) => String(t).trim()).filter(Boolean)
      : typeof tagsRaw === 'string' && tagsRaw.trim()
        ? tagsRaw.split(',').map((t) => t.trim()).filter(Boolean)
        : [];

    let functionSignature = raw.functionSignature as FunctionSignature | undefined;
    if (!functionSignature && raw.functionName) {
      let parsedParams: FunctionSignature['parameters'] = [];
      if (typeof raw.parametersJson === 'string' && raw.parametersJson.trim()) {
        try {
          parsedParams = JSON.parse(raw.parametersJson);
        } catch {
          errors.push('Invalid parametersJson JSON');
        }
      } else if (Array.isArray(raw.parameters)) {
        parsedParams = raw.parameters as FunctionSignature['parameters'];
      }
      functionSignature = {
        functionName: String(raw.functionName).trim(),
        returnType: (String(raw.returnType ?? 'int').trim() || 'int') as FunctionSignature['returnType'],
        parameters: parsedParams,
      };
    }

    const starterCode = (raw.starterCode as Record<string, string> | undefined) ??
      (executionMode === 'FUNCTION_BASED' && functionSignature
        ? generateStarterCode(functionSignature)
        : undefined);
    const driverCode = (raw.driverCode as Record<string, string> | undefined) ??
      (executionMode === 'FUNCTION_BASED' && functionSignature
        ? generateDriverCode(functionSignature)
        : undefined);

    if (executionMode === 'FUNCTION_BASED' && !functionSignature && !starterCode) {
      errors.push('FUNCTION_BASED question requires functionSignature or starterCode');
    }

    const visibleTestCases: ParsedImportQuestion['visibleTestCases'] = Array.isArray(raw.visibleTestCases)
      ? (raw.visibleTestCases as ParsedImportQuestion['visibleTestCases'])
      : [];
    const hiddenTestCases: ParsedImportQuestion['hiddenTestCases'] = Array.isArray(raw.hiddenTestCases)
      ? (raw.hiddenTestCases as ParsedImportQuestion['hiddenTestCases'])
      : [];

    if (visibleTestCases.length === 0 && (raw.sampleInput !== undefined || raw.sampleOutput !== undefined)) {
      const sIn = String(raw.sampleInput ?? '');
      const sOut = String(raw.sampleOutput ?? '');
      if (sIn || sOut) visibleTestCases.push({ inputData: sIn, expectedOutput: sOut });
    }
    if (hiddenTestCases.length === 0 && (raw.hiddenInput !== undefined || raw.hiddenOutput !== undefined)) {
      const hIn = String(raw.hiddenInput ?? '');
      const hOut = String(raw.hiddenOutput ?? '');
      if (hIn || hOut) hiddenTestCases.push({ inputData: hIn, expectedOutput: hOut });
    }

    if (visibleTestCases.length === 0 && hiddenTestCases.length === 0) {
      errors.push('At least one sample or hidden test case is required');
    }

    if (errors.length > 0) {
      return { errors };
    }

    return {
      errors: [],
      question: {
        rowNumber,
        title,
        problemStatement,
        difficulty,
        defaultMarks,
        executionMode,
        functionSignature,
        starterCode,
        driverCode,
        companyName: raw.companyName ? String(raw.companyName).trim() : undefined,
        sourceReference: raw.sourceReference ? String(raw.sourceReference).trim() : undefined,
        isSourceVerified:
          raw.isSourceVerified === true || String(raw.isSourceVerified).toLowerCase() === 'true',
        tags,
        allowedLanguages,
        inputFormat: String(raw.inputFormat ?? ''),
        outputFormat: String(raw.outputFormat ?? ''),
        constraintsText: String(raw.constraintsText ?? ''),
        sampleExplanation: raw.sampleExplanation ? String(raw.sampleExplanation) : undefined,
        timeLimitMs: Number(raw.timeLimitMs) > 0 ? Number(raw.timeLimitMs) : 2000,
        memoryLimitKb: Number(raw.memoryLimitKb) > 0 ? Number(raw.memoryLimitKb) : 262144,
        visibleTestCases,
        hiddenTestCases,
        examples: Array.isArray(raw.examples) ? (raw.examples as ParsedImportQuestion['examples']) : undefined,
        hints: Array.isArray(raw.hints) ? (raw.hints as ParsedImportQuestion['hints']) : undefined,
        editorial:
          raw.editorial && typeof raw.editorial === 'object'
            ? (raw.editorial as ParsedImportQuestion['editorial'])
            : undefined,
        images: Array.isArray(raw.images) ? (raw.images as ParsedImportQuestion['images']) : undefined,
      },
    };
  }

  private async extractRawRows(
    buffer: Buffer,
    fileName: string,
  ): Promise<{ format: 'xlsx' | 'csv' | 'json' | 'zip'; rows: Record<string, unknown>[] }> {
    const ext = path.extname(fileName).toLowerCase();
    if (ext === '.xlsx') {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer as never);
      const ws = wb.worksheets[0];
      if (!ws) throw new BadRequestException('Empty XLSX workbook');
      const headers: string[] = [];
      const rows: Record<string, unknown>[] = [];
      ws.eachRow((row, rowNumber) => {
        if (rowNumber === 1) {
          row.eachCell((cell, colNumber) => {
            headers[colNumber] = String(cell.value ?? '').trim();
          });
          return;
        }
        const obj: Record<string, unknown> = {};
        let hasAny = false;
        row.eachCell((cell, colNumber) => {
          const h = headers[colNumber];
          if (h) {
            obj[h] = cell.value;
            if (cell.value !== null && cell.value !== undefined && String(cell.value).trim() !== '') {
              hasAny = true;
            }
          }
        });
        if (hasAny) rows.push(obj);
      });
      return { format: 'xlsx', rows };
    }

    if (ext === '.csv') {
      const records = parseCsv(buffer.toString('utf8'), {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as Record<string, unknown>[];
      return { format: 'csv', rows: records };
    }

    if (ext === '.json') {
      const parsed = JSON.parse(buffer.toString('utf8')) as
        | Record<string, unknown>[]
        | { questions?: Record<string, unknown>[] };
      const rows = Array.isArray(parsed) ? parsed : (parsed.questions ?? []);
      return { format: 'json', rows };
    }

    if (ext === '.zip') {
      const zip = await JSZip.loadAsync(buffer);
      const entries = Object.values(zip.files);
      if (entries.length > MAX_ZIP_ENTRIES) {
        throw new BadRequestException(`ZIP exceeds maximum entry limit (${MAX_ZIP_ENTRIES})`);
      }
      let totalBytes = 0;
      for (const entry of entries) {
        this.assertSafeZipEntry(entry.name);
        if (!entry.dir) {
          const content = await entry.async('nodebuffer');
          totalBytes += content.byteLength;
          if (totalBytes > MAX_UNCOMPRESSED_BYTES) {
            throw new BadRequestException('ZIP uncompressed size exceeds 50MB safety limit');
          }
        }
      }

      const rootQuestionsJson = zip.file('questions.json');
      if (rootQuestionsJson) {
        const text = await rootQuestionsJson.async('string');
        const parsed = JSON.parse(text) as
          | Record<string, unknown>[]
          | { questions?: Record<string, unknown>[] };
        const rows = Array.isArray(parsed) ? parsed : (parsed.questions ?? []);
        return { format: 'zip', rows };
      }

      // Folder-based ZIP: <folder>/question.json + optional <folder>/images/*
      const rows: Record<string, unknown>[] = [];
      for (const entry of entries) {
        if (!entry.dir && entry.name.endsWith('/question.json')) {
          const folderPrefix = entry.name.slice(0, entry.name.length - 'question.json'.length);
          const qObj = JSON.parse(await entry.async('string')) as Record<string, unknown>;
          const images: Array<{ fileName: string; mimeType: string; base64: string }> = [];
          for (const imgEntry of entries) {
            if (
              !imgEntry.dir &&
              imgEntry.name.startsWith(`${folderPrefix}images/`) &&
              /\.(png|jpg|jpeg|webp|svg)$/i.test(imgEntry.name)
            ) {
              const buf = await imgEntry.async('nodebuffer');
              if (buf.byteLength <= 5 * 1024 * 1024) {
                const extLower = path.extname(imgEntry.name).toLowerCase();
                const mimeType =
                  extLower === '.svg'
                    ? 'image/svg+xml'
                    : extLower === '.webp'
                      ? 'image/webp'
                      : extLower === '.png'
                        ? 'image/png'
                        : 'image/jpeg';
                images.push({
                  fileName: path.basename(imgEntry.name),
                  mimeType,
                  base64: buf.toString('base64'),
                });
              }
            }
          }
          if (images.length > 0) qObj.images = images;
          rows.push(qObj);
        }
      }
      if (rows.length === 0) {
        throw new BadRequestException('ZIP must contain questions.json or <folder>/question.json files');
      }
      return { format: 'zip', rows };
    }

    throw new BadRequestException('Unsupported file format. Allowed: .xlsx, .csv, .json, .zip');
  }

  async previewImport(
    user: AuthenticatedUser,
    file: { originalname: string; buffer: Buffer },
    requestedOrgId?: string,
  ) {
    const orgId = this.resolveStaffOrgId(user, requestedOrgId);
    const { format, rows } = await this.extractRawRows(file.buffer, file.originalname);

    const admin = this.supabase.getAdminClient();
    const { data: existingQuestions } = await admin
      .from('questions')
      .select('title')
      .eq('organization_id', orgId)
      .eq('is_archived', false);
    const existingTitles = new Set(
      (existingQuestions ?? []).map((q) => q.title.trim().toLowerCase()),
    );
    const seenBatchTitles = new Set<string>();

    const validQuestions: ParsedImportQuestion[] = [];
    const invalidRows: ImportValidationError[] = [];

    rows.forEach((raw, idx) => {
      const rowNumber = idx + 1;
      const { question, errors } = this.normalizeRawRow(raw, rowNumber);
      const title = String(raw.title ?? raw.Title ?? `Row ${rowNumber}`).trim();
      const titleKey = title.toLowerCase();

      if (titleKey && (existingTitles.has(titleKey) || seenBatchTitles.has(titleKey))) {
        errors.push(`Duplicate question title "${title}"`);
      }

      if (errors.length > 0 || !question) {
        invalidRows.push({ rowNumber, title, errors });
      } else {
        seenBatchTitles.add(titleKey);
        validQuestions.push(question);
      }
    });

    return {
      organizationId: orgId,
      fileName: file.originalname,
      fileFormat: format,
      totalCount: rows.length,
      validCount: validQuestions.length,
      invalidCount: invalidRows.length,
      validQuestions,
      invalidRows,
    };
  }

  async commitImport(
    user: AuthenticatedUser,
    payload: {
      organizationId?: string;
      fileName: string;
      fileFormat: string;
      totalCount: number;
      validQuestions: ParsedImportQuestion[];
      invalidRows: ImportValidationError[];
    },
  ) {
    const orgId = this.resolveStaffOrgId(user, payload.organizationId);
    const admin = this.supabase.getAdminClient();

    const validList = payload.validQuestions ?? [];
    let successCount = 0;
    const runtimeErrors: ImportValidationError[] = [...(payload.invalidRows ?? [])];

    if (validList.length > 0) {
      const now = Date.now();
      const questionInserts = validList.map((q, i) => ({
        organization_id: orgId,
        created_by: user.id,
        title: q.title,
        slug: `${q.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'q'}-${now}-${i}`,
        difficulty: q.difficulty,
        execution_mode: q.executionMode,
        default_marks: q.defaultMarks,
        tags: q.tags,
        allowed_languages: q.allowedLanguages,
        company_name: q.companyName ?? null,
        source_reference: q.sourceReference ?? null,
        is_source_verified: q.isSourceVerified,
        is_published: true,
      }));

      const { data: createdQuestions, error: qErr } = await admin
        .from('questions')
        .insert(questionInserts)
        .select('id');

      if (qErr || !createdQuestions) {
        for (const q of validList) {
          runtimeErrors.push({
            rowNumber: q.rowNumber,
            title: q.title,
            errors: [qErr?.message ?? 'Batch insert failed'],
          });
        }
      } else {
        const versionInserts: Array<Database['public']['Tables']['question_versions']['Insert']> = [];
        const execConfigUpserts: Array<Database['public']['Tables']['question_execution_configs']['Insert']> = [];
        const testCaseInserts: Array<Database['public']['Tables']['test_cases']['Insert']> = [];

        createdQuestions.forEach((created, i) => {
          const q = validList[i];
          if (!q) return;
          versionInserts.push({
            question_id: created.id,
            version_number: 1,
            problem_statement: q.problemStatement,
            input_format: q.inputFormat,
            output_format: q.outputFormat,
            constraints_text: q.constraintsText,
            sample_explanation: q.sampleExplanation ?? null,
            starter_code: (q.starterCode ?? {}) as never,
            function_signature: (q.functionSignature ?? null) as never,
            time_limit_ms: q.timeLimitMs,
            memory_limit_kb: q.memoryLimitKb,
            created_by: user.id,
          });

          if (q.executionMode === 'FUNCTION_BASED' || (q.driverCode && Object.keys(q.driverCode).length > 0)) {
            execConfigUpserts.push({
              question_id: created.id,
              organization_id: orgId,
              function_signature: (q.functionSignature ?? null) as never,
              driver_code: (q.driverCode ?? {}) as never,
            });
          }

          let orderIdx = 0;
          for (const vc of q.visibleTestCases ?? []) {
            testCaseInserts.push({
              question_id: created.id,
              input_data: vc.inputData ?? '',
              expected_output: vc.expectedOutput ?? '',
              explanation: vc.explanation ?? null,
              is_hidden: false,
              order_index: orderIdx++,
            });
          }
          for (const hc of q.hiddenTestCases ?? []) {
            testCaseInserts.push({
              question_id: created.id,
              input_data: hc.inputData ?? '',
              expected_output: hc.expectedOutput ?? '',
              is_hidden: true,
              order_index: orderIdx++,
            });
          }
        });

        await Promise.all([
          versionInserts.length > 0 ? admin.from('question_versions').insert(versionInserts) : Promise.resolve(),
          execConfigUpserts.length > 0
            ? admin.from('question_execution_configs').upsert(execConfigUpserts)
            : Promise.resolve(),
          testCaseInserts.length > 0 ? admin.from('test_cases').insert(testCaseInserts) : Promise.resolve(),
        ]);

        // Persist optional examples, hints, editorials, and ZIP images
        const exampleInserts: Array<Database['public']['Tables']['question_examples']['Insert']> = [];
        const hintInserts: Array<Database['public']['Tables']['question_hints']['Insert']> = [];
        const editorialUpserts: Array<Database['public']['Tables']['question_editorials']['Insert']> = [];

        for (let i = 0; i < createdQuestions.length; i++) {
          const created = createdQuestions[i];
          const q = validList[i];
          if (!created || !q) continue;

          (q.examples ?? []).forEach((ex, idx) => {
            exampleInserts.push({
              question_id: created.id,
              example_number: idx + 1,
              input_text: ex.inputText ?? '',
              output_text: ex.outputText ?? '',
              explanation: ex.explanation ?? null,
              display_order: idx,
            });
          });
          (q.hints ?? []).forEach((h, idx) => {
            hintInserts.push({
              question_id: created.id,
              hint_number: idx + 1,
              content_markdown: h.contentMarkdown,
              is_enabled: h.isEnabled ?? true,
            });
          });
          if (q.editorial?.approachMarkdown) {
            editorialUpserts.push({
              question_id: created.id,
              approach_markdown: q.editorial.approachMarkdown,
              pseudocode: q.editorial.pseudocode ?? null,
              time_complexity: q.editorial.timeComplexity ?? null,
              space_complexity: q.editorial.spaceComplexity ?? null,
              is_visible_to_students: false,
            });
          }
          for (const img of q.images ?? []) {
            const storagePath = `${orgId}/${created.id}/${Date.now()}-${img.fileName}`;
            const { error: upErr } = await admin.storage
              .from('question-media')
              .upload(storagePath, Buffer.from(img.base64, 'base64'), {
                contentType: img.mimeType,
                upsert: true,
              });
            if (!upErr) {
              await admin.from('question_media').insert({
                question_id: created.id,
                organization_id: orgId,
                storage_path: storagePath,
                media_type: img.mimeType,
                alt_text: img.fileName,
                created_by: user.id,
              });
            }
          }
        }

        await Promise.all([
          exampleInserts.length > 0 ? admin.from('question_examples').insert(exampleInserts) : Promise.resolve(),
          hintInserts.length > 0 ? admin.from('question_hints').insert(hintInserts) : Promise.resolve(),
          editorialUpserts.length > 0 ? admin.from('question_editorials').upsert(editorialUpserts) : Promise.resolve(),
        ]);

        successCount = createdQuestions.length;
      }
    }

    const failedCount = runtimeErrors.length;
    const status =
      failedCount === 0 && successCount > 0
        ? 'completed'
        : successCount > 0
          ? 'partial'
          : 'failed';

    const { data: importRow } = await admin
      .from('question_imports')
      .insert({
        organization_id: orgId,
        created_by: user.id,
        file_name: payload.fileName,
        file_format: payload.fileFormat,
        status,
        total_count: payload.totalCount,
        success_count: successCount,
        failed_count: failedCount,
        error_report: runtimeErrors as never,
      })
      .select('*')
      .single();

    await admin.from('audit_logs').insert({
      organization_id: orgId,
      actor_id: user.id,
      action: 'questions.bulk_import',
      resource_type: 'question_import',
      resource_id: importRow?.id ?? null,
      metadata: {
        fileName: payload.fileName,
        format: payload.fileFormat,
        successCount,
        failedCount,
      },
    });

    return {
      importRecord: importRow,
      status,
      totalCount: payload.totalCount,
      successCount,
      failedCount,
      errorReport: runtimeErrors,
    };
  }

  async listImportHistory(user: AuthenticatedUser, requestedOrgId?: string) {
    const admin = this.supabase.getAdminClient();
    let query = admin
      .from('question_imports')
      .select('*, profiles(full_name, email)')
      .order('created_at', { ascending: false })
      .limit(50);

    if (!user.isSuperAdmin) {
      const orgId = this.resolveStaffOrgId(user, requestedOrgId);
      query = query.eq('organization_id', orgId);
    } else if (requestedOrgId) {
      query = query.eq('organization_id', requestedOrgId);
    }

    const { data, error } = await query;
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async generateTemplate(format: 'xlsx' | 'csv' | 'json' | 'zip'): Promise<{
    buffer: Buffer;
    contentType: string;
    fileName: string;
  }> {
    const sample = {
      title: 'Two Sum Function Template',
      problemStatement: 'Given an array of integers nums and an integer target, return indices of the two numbers.',
      difficulty: 'easy',
      defaultMarks: 20,
      executionMode: 'FUNCTION_BASED',
      functionName: 'twoSum',
      returnType: 'int[]',
      parametersJson: JSON.stringify([
        { name: 'nums', type: 'int[]' },
        { name: 'target', type: 'int' },
      ]),
      companyName: 'Google',
      isSourceVerified: false,
      tags: 'arrays,hashmap',
      allowedLanguages: 'cpp,java,python,javascript',
      inputFormat: 'Line 1: JSON int[], Line 2: int target',
      outputFormat: 'JSON int[]',
      constraintsText: '2 <= nums.length <= 10^4',
      sampleInput: '[2,7,11,15]\n9',
      sampleOutput: '[0,1]',
      hiddenInput: '[3,2,4]\n6',
      hiddenOutput: '[1,2]',
    };

    if (format === 'json') {
      return {
        buffer: Buffer.from(JSON.stringify([sample], null, 2), 'utf8'),
        contentType: 'application/json',
        fileName: 'bigolabs-questions-template.json',
      };
    }

    if (format === 'zip') {
      const zip = new JSZip();
      zip.file('questions.json', JSON.stringify([sample], null, 2));
      const buffer = await zip.generateAsync({ type: 'nodebuffer' });
      return {
        buffer,
        contentType: 'application/zip',
        fileName: 'bigolabs-questions-template.zip',
      };
    }

    if (format === 'csv') {
      const headers = Object.keys(sample);
      const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = `${headers.join(',')}\n${headers.map((h) => escape((sample as Record<string, unknown>)[h])).join(',')}\n`;
      return {
        buffer: Buffer.from(csv, 'utf8'),
        contentType: 'text/csv',
        fileName: 'bigolabs-questions-template.csv',
      };
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Questions');
    const headers = Object.keys(sample);
    ws.addRow(headers);
    ws.addRow(headers.map((h) => (sample as Record<string, unknown>)[h]));
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    return {
      buffer,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileName: 'bigolabs-questions-template.xlsx',
    };
  }
}
