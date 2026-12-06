import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { ExamsModule } from './exams/exams.module';
import { ExecutionModule } from './execution/execution.module';
import { HealthController } from './health/health.controller';
import { OrgAdminModule } from './org-admin/org-admin.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { ProctoringModule } from './proctoring/proctoring.module';
import { QuestionsModule } from './questions/questions.module';
import { ResultsModule } from './results/results.module';
import { SupabaseModule } from './supabase/supabase.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
    }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    SupabaseModule,
    OrganizationsModule,
    OrgAdminModule,
    ExamsModule,
    ExecutionModule,
    ProctoringModule,
    QuestionsModule,
    ResultsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
