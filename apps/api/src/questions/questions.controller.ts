import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsObject,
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
import type { FunctionSignature } from './code-templates';
import {
  QuestionsDsaService,
  type EditorialInput,
  type ExampleInput,
  type HintInput,
} from './questions-dsa.service';
import {
  QuestionsImportService,
  type ImportValidationError,
  type ParsedImportQuestion,
} from './questions-import.service';
import { QuestionsService } from './questions.service';

class TestCaseDto {
  @IsString() inputData!: string;
  @IsString() expectedOutput!: string;
  @IsOptional() @IsString() explanation?: string;
  @IsOptional() @IsNumber() weight?: number;
  @IsOptional() @IsString() groupName?: string;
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
  @IsOptional() @IsIn(['FUNCTION_BASED', 'STANDARD_INPUT_OUTPUT']) executionMode?: 'FUNCTION_BASED' | 'STANDARD_INPUT_OUTPUT';
  @IsOptional() @IsObject() functionSignature?: FunctionSignature;
  @IsOptional() @IsObject() starterCode?: Record<string, string>;
  @IsOptional() @IsObject() driverCode?: Record<string, string>;
  @IsOptional() @IsArray() @IsString({ each: true }) allowedLanguages?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) tags?: string[];
  @IsOptional() @IsString() companyName?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) companyTags?: string[];
  @IsOptional() @IsString() sourceReference?: string;
  @IsOptional() @IsBoolean() isSourceVerified?: boolean;
  @IsOptional() @IsIn(['verified_company', 'trainer_provided', 'unverified', 'original_bigolabs']) verificationStatus?: 'verified_company' | 'trainer_provided' | 'unverified' | 'original_bigolabs';
  @IsOptional() @IsIn(['draft', 'published', 'archived']) status?: 'draft' | 'published' | 'archived';
  @IsOptional() @IsString() slug?: string;
  @IsOptional() @IsNumber() @Min(1) estimatedMinutes?: number;
  @IsOptional() @IsBoolean() isSharedLibrary?: boolean;
  @IsOptional() @IsObject() visualizerConfig?: Record<string, unknown>;
  @IsOptional() @IsString() className?: string;
  @IsOptional() @IsObject() requiredImports?: Record<string, string>;
  @IsOptional() @IsArray() @IsString({ each: true }) topicIds?: string[];
  @IsOptional() @IsString() primaryTopicId?: string;
  @IsOptional() @IsArray() examples?: ExampleInput[];
  @IsOptional() @IsArray() hints?: HintInput[];
  @IsOptional() @IsObject() editorial?: EditorialInput;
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
  @IsOptional() @IsArray() @IsString({ each: true }) companyTags?: string[];
  @IsOptional() @IsString() sourceReference?: string;
  @IsOptional() @IsBoolean() isSourceVerified?: boolean;
  @IsOptional() @IsIn(['verified_company', 'trainer_provided', 'unverified', 'original_bigolabs']) verificationStatus?: 'verified_company' | 'trainer_provided' | 'unverified' | 'original_bigolabs';
  @IsOptional() @IsIn(['draft', 'published', 'archived']) status?: 'draft' | 'published' | 'archived';
  @IsOptional() @IsNumber() @Min(1) estimatedMinutes?: number;
  @IsOptional() @IsBoolean() isSharedLibrary?: boolean;
  @IsOptional() @IsObject() visualizerConfig?: Record<string, unknown>;
  @IsOptional() @IsArray() @IsString({ each: true }) tags?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) allowedLanguages?: string[];
  @IsOptional() @IsBoolean() isArchived?: boolean;
  @IsOptional() @IsString() problemStatement?: string;
  @IsOptional() @IsString() constraintsText?: string;
  @IsOptional() @IsObject() starterCode?: Record<string, string>;
  @IsOptional() @IsArray() @IsString({ each: true }) topicIds?: string[];
  @IsOptional() @IsString() primaryTopicId?: string;
  @IsOptional() @IsArray() examples?: ExampleInput[];
  @IsOptional() @IsArray() hints?: HintInput[];
  @IsOptional() @IsObject() editorial?: EditorialInput;
}

@Controller('questions')
@UseGuards(SupabaseAuthGuard, RolesGuard)
export class QuestionsController {
  constructor(
    private readonly questionsService: QuestionsService,
    private readonly importService: QuestionsImportService,
    private readonly dsaService: QuestionsDsaService,
  ) {}

  @Get('topics')
  listTopics() {
    return this.dsaService.listTopics();
  }

  @Post('topics')
  @Roles(SYSTEM_ROLES.SUPER_ADMIN)
  createTopic(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { name: string; slug?: string; category?: string; parentId?: string },
  ) {
    return this.dsaService.createTopic(user, body);
  }

  @Get('export')
  @Roles(SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
  async exportQuestions(
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
    @Query('format') format: 'json' | 'xlsx' = 'json',
    @Query('organizationId') organizationId?: string,
  ) {
    const out = await this.dsaService.exportQuestions(
      user,
      format === 'xlsx' ? 'xlsx' : 'json',
      organizationId,
    );
    res.setHeader('Content-Type', out.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${out.fileName}"`);
    res.send(out.buffer);
  }

  @Get('import/template/:format')
  async downloadTemplate(
    @Param('format') format: string,
    @Res() res: Response,
  ) {
    if (!['xlsx', 'csv', 'json', 'zip'].includes(format)) {
      throw new BadRequestException('Unsupported template format');
    }
    const tpl = await this.importService.generateTemplate(format as 'xlsx' | 'csv' | 'json' | 'zip');
    res.setHeader('Content-Type', tpl.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${tpl.fileName}"`);
    res.send(tpl.buffer);
  }

  @Get('import/history')
  listImportHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.importService.listImportHistory(user, organizationId);
  }

  @Post('import/preview')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }))
  previewImport(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file?: Express.Multer.File,
    @Query('organizationId') organizationId?: string,
  ) {
    if (!file) throw new BadRequestException('Import file is required');
    return this.importService.previewImport(user, file, organizationId);
  }

  @Post('import/commit')
  commitImport(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      organizationId?: string;
      fileName: string;
      fileFormat: string;
      totalCount: number;
      validQuestions: ParsedImportQuestion[];
      invalidRows: ImportValidationError[];
    },
  ) {
    return this.importService.commitImport(user, body);
  }

  @Post('import/upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }))
  async uploadAndCommit(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file?: Express.Multer.File,
    @Query('organizationId') organizationId?: string,
  ) {
    if (!file) throw new BadRequestException('Import file is required');
    const preview = await this.importService.previewImport(user, file, organizationId);
    return this.importService.commitImport(user, preview);
  }

  @Get()
  @Roles(SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('organizationId') organizationId?: string,
    @Query('search') search?: string,
    @Query('difficulty') difficulty?: string,
    @Query('company') company?: string,
    @Query('language') language?: string,
    @Query('topic') topic?: string,
    @Query('marks') marks?: string,
    @Query('executionMode') executionMode?: string,
    @Query('verificationStatus') verificationStatus?: string,
    @Query('status') status?: string,
    @Query('includeShared') includeShared?: string,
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
      executionMode,
      verificationStatus,
      status,
      includeShared,
      sort,
      includeArchived,
    });
  }

  @Get(':id/preview')
  previewQuestion(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.dsaService.getStudentSafePreview(user, id);
  }

  @Post()
  @Roles(SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateQuestionDto) {
    return this.questionsService.createQuestion(user, body);
  }

  @Patch(':id')
  @Roles(SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: UpdateQuestionDto,
  ) {
    return this.questionsService.updateQuestion(user, id, body);
  }

  @Post(':id/publish')
  @Roles(SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
  publish(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.questionsService.updateQuestion(user, id, { status: 'published' });
  }

  @Post(':id/duplicate')
  @Roles(SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
  duplicate(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.questionsService.duplicateQuestion(user, id);
  }

  @Post(':id/media')
  @Roles(SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  uploadMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @UploadedFile() file?: Express.Multer.File,
    @Query('altText') altText?: string,
    @Query('caption') caption?: string,
    @Query('align') align?: 'left' | 'center' | 'right',
    @Query('widthPx') widthPx?: string,
  ) {
    if (!file) throw new BadRequestException('Image file is required');
    return this.dsaService.uploadQuestionMedia(user, id, file, {
      altText,
      caption,
      align,
      widthPx: widthPx ? Number(widthPx) : undefined,
    });
  }

  @Delete(':id/media/:mediaId')
  @Roles(SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
  deleteMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('mediaId') mediaId: string,
  ) {
    return this.dsaService.deleteQuestionMedia(user, id, mediaId);
  }

  @Post(':id/test-cases/import')
  @Roles(SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  importTestCases(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @UploadedFile() file?: Express.Multer.File,
    @Query('isHidden') isHidden?: string,
  ) {
    if (!file) throw new BadRequestException('Test cases file (CSV or JSON) is required');
    return this.dsaService.bulkImportTestCases(user, id, file, isHidden !== 'false');
  }
}
