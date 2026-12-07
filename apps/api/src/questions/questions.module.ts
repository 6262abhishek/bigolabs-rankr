import { Module } from '@nestjs/common';
import { QuestionsController } from './questions.controller';
import { QuestionsDsaService } from './questions-dsa.service';
import { QuestionsImportService } from './questions-import.service';
import { QuestionsService } from './questions.service';

@Module({
  controllers: [QuestionsController],
  providers: [QuestionsService, QuestionsImportService, QuestionsDsaService],
})
export class QuestionsModule {}
