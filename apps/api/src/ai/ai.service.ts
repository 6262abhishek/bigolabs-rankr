import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthenticatedUser } from '../auth/current-user.decorator';
import { generateStarterCode, type FunctionSignature } from '../questions/code-templates';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class AiService {
  private readonly openAiKey: string;
  private readonly geminiKey: string;

  constructor(
    private readonly config: ConfigService,
    private readonly supabase: SupabaseService,
  ) {
    this.openAiKey = this.config.get<string>('OPENAI_API_KEY') ?? '';
    this.geminiKey = this.config.get<string>('GEMINI_API_KEY') ?? '';
  }

  isConfigured(): boolean {
    return Boolean(this.openAiKey || this.geminiKey);
  }

  private async callLlmJson(prompt: string): Promise<Record<string, unknown> | null> {
    if (this.openAiKey) {
      try {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.openAiKey}`,
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content:
                  'You are an assistant for coding assessment authors. Return strictly valid JSON. Never fabricate verified company attributions.',
              },
              { role: 'user', content: prompt },
            ],
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = data.choices?.[0]?.message?.content;
        return content ? (JSON.parse(content) as Record<string, unknown>) : null;
      } catch {
        return null;
      }
    }
    return null;
  }

  async assistQuestion(
    user: AuthenticatedUser,
    payload: {
      organizationId?: string;
      title: string;
      problemStatement: string;
      functionSignature?: FunctionSignature;
    },
  ) {
    const text = `${payload.title} ${payload.problemStatement}`.toLowerCase();
    const suggestedTopics: string[] = [];
    if (/array|subarray|sum|two/.test(text)) suggestedTopics.push('arrays');
    if (/graph|bfs|dfs|tree|node|path/.test(text)) suggestedTopics.push('graphs');
    if (/dp|dynamic|subsequence|knapsack/.test(text)) suggestedTopics.push('dynamic-programming');
    if (/string|palindrome|substring/.test(text)) suggestedTopics.push('strings');
    if (/sort|binary search/.test(text)) suggestedTopics.push('sorting');
    if (suggestedTopics.length === 0) suggestedTopics.push('algorithms');

    const suggestedDifficulty =
      text.length > 450 || /dp|graph|dijkstra|segment/.test(text)
        ? 'hard'
        : text.length > 200 || /tree|binary search|stack|queue/.test(text)
          ? 'medium'
          : 'easy';

    // Check similar questions in org (metadata only, never hidden test cases)
    const orgId = payload.organizationId ?? user.memberships[0]?.organizationId;
    let similarQuestions: Array<{ id: string; title: string; difficulty: string }> = [];
    if (orgId) {
      const admin = this.supabase.getAdminClient();
      const words = payload.title
        .split(/\s+/)
        .map((w) => w.trim())
        .filter((w) => w.length >= 4);
      if (words.length > 0) {
        const { data } = await admin
          .from('questions')
          .select('id, title, difficulty')
          .eq('organization_id', orgId)
          .eq('is_archived', false)
          .ilike('title', `%${words[0]}%`)
          .limit(5);
        similarQuestions = data ?? [];
      }
    }

    const qualityNotes: string[] = [];
    if (payload.problemStatement.trim().length < 40) {
      qualityNotes.push('Expand problem statement with clear edge cases and expected behavior.');
    }
    if (!/constraint|10\^|n\s*<=/.test(text)) {
      qualityNotes.push('Add explicit input constraints (e.g., 1 <= N <= 10^5) so time complexity is unambiguous.');
    }
    if (!/example|sample|input|output/.test(text)) {
      qualityNotes.push('Include at least one worked example with explanation.');
    }

    const starterCode = payload.functionSignature
      ? generateStarterCode(payload.functionSignature)
      : null;

    if (this.isConfigured()) {
      const llm = await this.callLlmJson(
        `Format and review this coding question and return JSON with keys: formattedStatement, suggestedTopics (string[]), suggestedDifficulty (easy|medium|hard), qualityNotes (string[]). Title: ${payload.title}. Statement: ${payload.problemStatement}`,
      );
      if (llm) {
        return {
          configured: true,
          requiresTrainerApproval: true,
          formattedStatement: llm.formattedStatement ?? payload.problemStatement.trim(),
          suggestedTopics: llm.suggestedTopics ?? suggestedTopics,
          suggestedDifficulty: llm.suggestedDifficulty ?? suggestedDifficulty,
          qualityNotes: llm.qualityNotes ?? qualityNotes,
          similarQuestions,
          starterCode,
        };
      }
    }

    return {
      configured: this.isConfigured(),
      mode: 'heuristic',
      requiresTrainerApproval: true,
      formattedStatement: payload.problemStatement.trim(),
      suggestedTopics,
      suggestedDifficulty,
      qualityNotes: qualityNotes.length > 0 ? qualityNotes : ['Problem statement structure looks solid.'],
      similarQuestions,
      starterCode,
    };
  }

  async summarizeExamPerformance(user: AuthenticatedUser, examId: string) {
    const admin = this.supabase.getAdminClient();
    const { data: exam } = await admin
      .from('exams')
      .select('id, title, organization_id, total_marks')
      .eq('id', examId)
      .single();

    if (!exam) throw new ForbiddenException('Exam not found');
    if (!user.isSuperAdmin) {
      const allowed = user.memberships.some(
        (m) =>
          m.organizationId === exam.organization_id &&
          (m.roleCode === 'trainer' || m.roleCode === 'org_admin'),
      );
      if (!allowed) throw new ForbiddenException('Staff access required');
    }

    // Aggregate anonymized scores only (no private student PII or hidden test cases)
    const { data: results } = await admin
      .from('results')
      .select('total_score, max_score, percentage')
      .eq('exam_id', examId);

    const rows = results ?? [];
    const avgPct =
      rows.length > 0
        ? Number((rows.reduce((s, r) => s + Number(r.percentage), 0) / rows.length).toFixed(1))
        : 0;
    const passCount = rows.filter((r) => Number(r.percentage) >= 50).length;

    const learningGaps: string[] = [];
    if (avgPct < 50 && rows.length > 0) {
      learningGaps.push('Average score is below 50%; review core algorithmic problem-solving and edge-case handling.');
    }
    if (rows.length === 0) {
      learningGaps.push('No evaluated results yet; publish or evaluate submissions first.');
    }

    return {
      configured: this.isConfigured(),
      requiresTrainerApproval: true,
      examId: exam.id,
      examTitle: exam.title,
      candidateCount: rows.length,
      averagePercentage: avgPct,
      passRatePercentage: rows.length > 0 ? Number(((passCount / rows.length) * 100).toFixed(1)) : 0,
      summary:
        rows.length > 0
          ? `${rows.length} candidate(s) evaluated with an average score of ${avgPct}% and ${passCount} passing (>=50%).`
          : 'No evaluated results available yet.',
      learningGaps,
    };
  }
}
