import { Controller, Get, Param, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { SYSTEM_ROLES } from '@bigolabs/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { ReportsService } from './reports.service';

@Controller('reports')
@UseGuards(SupabaseAuthGuard, RolesGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('students/export')
  @Roles(SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.SUPER_ADMIN)
  async exportStudents(
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
    @Query('format') format: 'xlsx' | 'pdf' = 'xlsx',
    @Query('organizationId') organizationId?: string,
    @Query('batchId') batchId?: string,
    @Query('course') course?: string,
    @Query('semester') semester?: string,
    @Query('status') status?: string,
    @Query('selectedIds') selectedIds?: string,
  ) {
    const out = await this.reportsService.exportStudents(user, {
      format: format === 'pdf' ? 'pdf' : 'xlsx',
      organizationId,
      batchId,
      course,
      semester,
      status,
      selectedIds,
    });
    res.setHeader('Content-Type', out.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${out.fileName}"`);
    res.send(out.buffer);
  }

  @Get('exams/:examId/export')
  @Roles(SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.SUPER_ADMIN)
  async exportExamReport(
    @CurrentUser() user: AuthenticatedUser,
    @Param('examId') examId: string,
    @Res() res: Response,
    @Query('format') format: 'xlsx' | 'pdf' = 'xlsx',
    @Query('batchId') batchId?: string,
    @Query('studentId') studentId?: string,
  ) {
    const out = await this.reportsService.exportExamReport(user, examId, {
      format: format === 'pdf' ? 'pdf' : 'xlsx',
      batchId,
      studentId,
    });
    res.setHeader('Content-Type', out.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${out.fileName}"`);
    res.send(out.buffer);
  }

  @Get('platform-summary')
  @Roles(SYSTEM_ROLES.SUPER_ADMIN)
  platformSummary(@CurrentUser() user: AuthenticatedUser) {
    return this.reportsService.getPlatformSummary(user);
  }
}
