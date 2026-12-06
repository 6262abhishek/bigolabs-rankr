import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { IsBoolean, IsIn, IsObject, IsOptional, IsString, IsUUID } from 'class-validator';
import { SYSTEM_ROLES } from '@bigolabs/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { ProctoringService } from './proctoring.service';

class ConsentDto {
  @IsUUID()
  sessionId!: string;

  @IsString()
  policyVersion!: string;

  @IsBoolean()
  cameraConsented!: boolean;

  @IsBoolean()
  microphoneConsented!: boolean;

  @IsBoolean()
  screenConsented!: boolean;
}

class ProctoringEventDto {
  @IsUUID()
  sessionId!: string;

  @IsIn([
    'face_missing',
    'multiple_faces',
    'fullscreen_exit',
    'window_blur',
    'network_disconnect',
    'network_reconnect',
    'camera_disabled',
    'mic_muted',
    'system_check_passed',
  ])
  eventType!:
    | 'face_missing'
    | 'multiple_faces'
    | 'fullscreen_exit'
    | 'window_blur'
    | 'network_disconnect'
    | 'network_reconnect'
    | 'camera_disabled'
    | 'mic_muted'
    | 'system_check_passed';

  @IsIn(['info', 'low', 'medium', 'high'])
  severity!: 'info' | 'low' | 'medium' | 'high';

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

class ReviewDecisionDto {
  @IsUUID()
  sessionId!: string;

  @IsOptional()
  @IsUUID()
  eventId?: string;

  @IsIn(['pending', 'cleared', 'warning_issued', 'flagged_for_disqualification', 'disqualified'])
  decision!: 'pending' | 'cleared' | 'warning_issued' | 'flagged_for_disqualification' | 'disqualified';

  @IsOptional()
  @IsString()
  reviewerNotes?: string;
}

@Controller('proctoring')
@UseGuards(SupabaseAuthGuard, RolesGuard)
export class ProctoringController {
  constructor(private readonly proctoringService: ProctoringService) {}

  @Post('consent')
  recordConsent(@CurrentUser() user: AuthenticatedUser, @Body() body: ConsentDto) {
    return this.proctoringService.recordConsent(user, body);
  }

  @Post('events')
  logEvent(@CurrentUser() user: AuthenticatedUser, @Body() body: ProctoringEventDto) {
    return this.proctoringService.logEvent(user, body);
  }

  @Post('review')
  @Roles(SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.SUPER_ADMIN)
  reviewDecision(@CurrentUser() user: AuthenticatedUser, @Body() body: ReviewDecisionDto) {
    return this.proctoringService.reviewDecision(user, body);
  }
}
