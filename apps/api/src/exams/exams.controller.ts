import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SYSTEM_ROLES } from '@bigolabs/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { ExamsService } from './exams.service';

class ExamQuestionItemDto {
  @IsUUID() questionId!: string;
  @IsNumber() @Min(1) marks!: number;
  @IsNumber() @Min(0) orderIndex!: number;
}

class CreateExamDto {
  @IsOptional() @IsUUID() organizationId?: string;
  @IsString() @MinLength(2) title!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() institutionName?: string;
  @IsOptional() @IsString() courseDegree?: string;
  @IsOptional() @IsString() semesterYear?: string;
  @IsNumber() @Min(5) durationMinutes!: number;
  @IsOptional() @IsNumber() @Min(1) totalMarks?: number;
  @IsString() startsAt!: string;
  @IsString() endsAt!: string;
  @IsOptional() @IsNumber() @Min(1) maxAttempts?: number;
  @IsOptional() @IsArray() @IsString({ each: true }) allowedLanguages?: string[];
  @IsOptional() @IsNumber() @Min(0) negativeMarkingPercent?: number;
  @IsOptional() @IsBoolean() randomizeQuestions?: boolean;
  @IsOptional() @IsBoolean() autoSubmitOnTimeout?: boolean;
  @IsOptional() @IsBoolean() requireDesktopApp?: boolean;
  @IsOptional() @IsIn(['draft', 'scheduled', 'active']) status?: 'draft' | 'scheduled' | 'active';
  @IsArray() @ValidateNested({ each: true }) @Type(() => ExamQuestionItemDto) questions!: ExamQuestionItemDto[];
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) batchIds?: string[];
}

class AssignExamDto {
  @IsArray() @IsUUID('4', { each: true }) batchIds!: string[];
}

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
@UseGuards(SupabaseAuthGuard, RolesGuard)
export class ExamsController {
  constructor(private readonly examsService: ExamsService) {}

  @Post()
  @Roles(SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
  createExam(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateExamDto) {
    return this.examsService.createExam(user, body);
  }

  @Post(':examId/assign')
  @Roles(SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
  assignExam(
    @CurrentUser() user: AuthenticatedUser,
    @Param('examId') examId: string,
    @Body() body: AssignExamDto,
  ) {
    return this.examsService.assignExamToBatches(user, examId, body.batchIds);
  }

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
