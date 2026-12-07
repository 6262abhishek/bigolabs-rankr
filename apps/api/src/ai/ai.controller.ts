import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { IsObject, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';
import { SYSTEM_ROLES } from '@bigolabs/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import type { FunctionSignature } from '../questions/code-templates';
import { AiService } from './ai.service';

class AssistQuestionDto {
  @IsOptional() @IsUUID() organizationId?: string;
  @IsString() @MinLength(2) title!: string;
  @IsString() @MinLength(5) problemStatement!: string;
  @IsOptional() @IsObject() functionSignature?: FunctionSignature;
}

@Controller('ai')
@UseGuards(SupabaseAuthGuard, RolesGuard)
@Roles(SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Get('status')
  status() {
    return { configured: this.aiService.isConfigured() };
  }

  @Post('assist-question')
  assistQuestion(@CurrentUser() user: AuthenticatedUser, @Body() body: AssistQuestionDto) {
    return this.aiService.assistQuestion(user, body);
  }

  @Post('exams/:examId/summary')
  summarizeExam(@CurrentUser() user: AuthenticatedUser, @Param('examId') examId: string) {
    return this.aiService.summarizeExamPerformance(user, examId);
  }
}
