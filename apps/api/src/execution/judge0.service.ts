import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SUPPORTED_LANGUAGES, type SupportedLanguageId } from '@bigolabs/shared';

export interface SandboxExecutionOutput {
  statusId: number;
  statusDescription: string;
  stdout: string | null;
  stderr: string | null;
  compileOutput: string | null;
  timeMs: number | null;
  memoryKb: number | null;
}

@Injectable()
export class Judge0Service {
  private readonly baseUrl: string;
  private readonly apiToken: string;

  constructor(private readonly config: ConfigService) {
    const rawUrl = (this.config.get<string>('JUDGE0_API_URL') ?? '').trim();
    const isLocalOnCloud =
      Boolean(process.env.VERCEL) &&
      (!rawUrl || rawUrl.includes('localhost') || rawUrl.includes('127.0.0.1'));
    this.baseUrl = (isLocalOnCloud ? 'https://ce.judge0.com' : rawUrl || 'https://ce.judge0.com').replace(/\/$/, '');
    this.apiToken = (this.config.get<string>('JUDGE0_API_TOKEN') ?? '').trim();
  }

  async executeInSandbox(params: {
    language: SupportedLanguageId;
    sourceCode: string;
    stdin: string;
    cpuTimeLimitSec?: number;
    memoryLimitKb?: number;
  }): Promise<SandboxExecutionOutput> {
    const lang = SUPPORTED_LANGUAGES.find((l) => l.id === params.language);
    if (!lang) {
      throw new Error(`Unsupported language: ${params.language}`);
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.apiToken) {
      headers['X-Auth-Token'] = this.apiToken;
    }

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/submissions?base64_encoded=true&wait=true`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          language_id: lang.judge0Id,
          source_code: Buffer.from(params.sourceCode, 'utf8').toString('base64'),
          stdin: Buffer.from(params.stdin, 'utf8').toString('base64'),
          cpu_time_limit: params.cpuTimeLimitSec ?? 2,
          memory_limit: params.memoryLimitKb ?? 262144,
        }),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Isolated code execution sandbox (Judge0) is currently unreachable.',
      );
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(`Sandbox returned HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      status?: { id?: number; description?: string };
      stdout?: string | null;
      stderr?: string | null;
      compile_output?: string | null;
      time?: string | null;
      memory?: number | null;
    };

    const decode = (val?: string | null) =>
      val ? Buffer.from(val, 'base64').toString('utf8') : null;

    return {
      statusId: data.status?.id ?? 13,
      statusDescription: data.status?.description ?? 'Internal Error',
      stdout: decode(data.stdout),
      stderr: decode(data.stderr),
      compileOutput: decode(data.compile_output),
      timeMs: data.time ? Math.round(Number(data.time) * 1000) : null,
      memoryKb: data.memory ?? null,
    };
  }
}
