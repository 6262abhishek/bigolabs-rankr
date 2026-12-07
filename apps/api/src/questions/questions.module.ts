import { Module } from '@nestjs/common';
import { QuestionsController } from './questions.controller';
import { QuestionsImportService } from './questions-import.service';
import { QuestionsService } from './questions.service';

@Module({
  controllers: [QuestionsController],
  providers: [QuestionsService, QuestionsImportService],
})
export class QuestionsModule {}
