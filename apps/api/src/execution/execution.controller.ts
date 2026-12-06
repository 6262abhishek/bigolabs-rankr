import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import type { SupportedLanguageId } from '@bigolabs/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { ExecutionService } from './execution.service';

class ExecuteCodeDto {
  @IsUUID()
  sessionId!: string;

  @IsUUID()
  questionId!: string;

  @IsIn(['c', 'cpp', 'java', 'python', 'javascript'])
  language!: SupportedLanguageId;

  @IsString()
  sourceCode!: string;

  @IsIn(['run', 'submit'])
  submissionType!: 'run' | 'submit';

  @IsOptional()
  @IsString()
  customInput?: string;
}

@Controller('execution')
@UseGuards(SupabaseAuthGuard)
export class ExecutionController {
  constructor(private readonly executionService: ExecutionService) {}

  @Post('submit')
  execute(@CurrentUser() user: AuthenticatedUser, @Body() body: ExecuteCodeDto) {
    return this.executionService.runOrSubmitCode(user, body);
  }
}
