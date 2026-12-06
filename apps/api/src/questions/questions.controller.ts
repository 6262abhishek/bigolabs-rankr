import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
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
import { QuestionsService } from './questions.service';

class TestCaseDto {
  @IsString() inputData!: string;
  @IsString() expectedOutput!: string;
  @IsOptional() @IsString() explanation?: string;
}

class CreateQuestionDto {
  @IsOptional() @IsUUID() organizationId?: string;
  @IsString() @MinLength(2) title!: string;
  @IsString() @MinLength(5) problemStatement!: string;
  @IsOptional() @IsString() inputFormat?: string;
  @IsOptional() @IsString() outputFormat?: string;
  @IsOptional() @IsString() constraintsText?: string;
  @IsOptional() @IsString() sampleExplanation?: string;
  @IsIn(['easy', 'medium', 'hard']) difficulty!: 'easy' | 'medium' | 'hard';
  @IsOptional() @IsArray() @IsString({ each: true }) allowedLanguages?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) tags?: string[];
  @IsOptional() @IsString() companyName?: string;
  @IsOptional() @IsString() sourceReference?: string;
  @IsOptional() @IsBoolean() isSourceVerified?: boolean;
  @IsOptional() @IsNumber() @Min(100) timeLimitMs?: number;
  @IsOptional() @IsNumber() @Min(1024) memoryLimitKb?: number;
  @IsOptional() @IsNumber() @Min(1) defaultMarks?: number;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => TestCaseDto) visibleTestCases?: TestCaseDto[];
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => TestCaseDto) hiddenTestCases?: TestCaseDto[];
}

class UpdateQuestionDto {
  @IsOptional() @IsString() @MinLength(2) title?: string;
  @IsOptional() @IsIn(['easy', 'medium', 'hard']) difficulty?: 'easy' | 'medium' | 'hard';
  @IsOptional() @IsNumber() @Min(1) defaultMarks?: number;
  @IsOptional() @IsString() companyName?: string;
  @IsOptional() @IsString() sourceReference?: string;
  @IsOptional() @IsBoolean() isSourceVerified?: boolean;
  @IsOptional() @IsArray() @IsString({ each: true }) tags?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) allowedLanguages?: string[];
  @IsOptional() @IsBoolean() isArchived?: boolean;
}

@Controller('questions')
@UseGuards(SupabaseAuthGuard, RolesGuard)
@Roles(SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
export class QuestionsController {
  constructor(private readonly questionsService: QuestionsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('organizationId') organizationId?: string,
    @Query('search') search?: string,
    @Query('difficulty') difficulty?: string,
    @Query('company') company?: string,
    @Query('language') language?: string,
    @Query('topic') topic?: string,
    @Query('marks') marks?: string,
    @Query('sort') sort?: 'newest' | 'oldest' | 'difficulty',
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.questionsService.listQuestions(user, {
      organizationId,
      search,
      difficulty,
      company,
      language,
      topic,
      marks,
      sort,
      includeArchived,
    });
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateQuestionDto) {
    return this.questionsService.createQuestion(user, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: UpdateQuestionDto,
  ) {
    return this.questionsService.updateQuestion(user, id, body);
  }

  @Post(':id/duplicate')
  duplicate(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.questionsService.duplicateQuestion(user, id);
  }
}
