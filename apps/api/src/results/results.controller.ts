import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { IsOptional, IsUUID } from 'class-validator';
import { SYSTEM_ROLES } from '@bigolabs/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { ResultsService } from './results.service';

class PublishResultsDto {
  @IsOptional()
  @IsUUID()
  batchId?: string;
}

@Controller('results')
@UseGuards(SupabaseAuthGuard, RolesGuard)
export class ResultsController {
  constructor(private readonly resultsService: ResultsService) {}

  @Get('exams/:examId/preview')
  @Roles(SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.SUPER_ADMIN)
  previewResults(
    @CurrentUser() user: AuthenticatedUser,
    @Param('examId') examId: string,
    @Query('batchId') batchId?: string,
  ) {
    return this.resultsService.previewExamResults(user, examId, batchId);
  }

  @Post('exams/:examId/publish')
  @Roles(SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.SUPER_ADMIN)
  publishResults(
    @CurrentUser() user: AuthenticatedUser,
    @Param('examId') examId: string,
    @Body() body: PublishResultsDto,
  ) {
    return this.resultsService.publishExamResults(user, examId, body?.batchId);
  }
}
