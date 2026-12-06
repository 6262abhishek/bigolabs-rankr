import { Controller, Param, Post, UseGuards } from '@nestjs/common';
import { SYSTEM_ROLES } from '@bigolabs/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { ResultsService } from './results.service';

@Controller('results')
@UseGuards(SupabaseAuthGuard, RolesGuard)
export class ResultsController {
  constructor(private readonly resultsService: ResultsService) {}

  @Post('exams/:examId/publish')
  @Roles(SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.SUPER_ADMIN)
  publishResults(@CurrentUser() user: AuthenticatedUser, @Param('examId') examId: string) {
    return this.resultsService.publishExamResults(user, examId);
  }
}
