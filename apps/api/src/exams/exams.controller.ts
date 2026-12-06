import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { IsBoolean, IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { ExamsService } from './exams.service';

class StartSessionDto {
  @IsOptional()
  @IsUUID()
  deviceId?: string;
}

class AutosaveDto {
  @IsUUID()
  questionId!: string;

  @IsIn(['c', 'cpp', 'java', 'python', 'javascript'])
  language!: 'c' | 'cpp' | 'java' | 'python' | 'javascript';

  @IsString()
  sourceCode!: string;

  @IsOptional()
  @IsBoolean()
  markedForReview?: boolean;
}

class SubmitSessionDto {
  @IsOptional()
  @IsBoolean()
  autoSubmitted?: boolean;
}

@Controller('exams')
@UseGuards(SupabaseAuthGuard)
export class ExamsController {
  constructor(private readonly examsService: ExamsService) {}

  @Post(':examId/sessions/start')
  startSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('examId') examId: string,
    @Body() body: StartSessionDto,
  ) {
    return this.examsService.startSession(user, examId, body.deviceId);
  }

  @Post('sessions/:sessionId/autosave')
  autosave(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId') sessionId: string,
    @Body() body: AutosaveDto,
  ) {
    return this.examsService.autosaveResponse(user, sessionId, body);
  }

  @Post('sessions/:sessionId/submit')
  submitSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId') sessionId: string,
    @Body() body: SubmitSessionDto,
  ) {
    return this.examsService.submitSession(user, sessionId, body.autoSubmitted);
  }
}
