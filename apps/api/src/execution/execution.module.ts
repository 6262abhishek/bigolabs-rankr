import { Module } from '@nestjs/common';
import { ExecutionController } from './execution.controller';
import { ExecutionService } from './execution.service';
import { Judge0Service } from './judge0.service';

@Module({
  controllers: [ExecutionController],
  providers: [ExecutionService, Judge0Service],
  exports: [ExecutionService],
})
export class ExecutionModule {}
