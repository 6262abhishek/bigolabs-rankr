import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/current-user.decorator';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class ProctoringService {
  constructor(private readonly supabase: SupabaseService) {}

  async recordConsent(
    user: AuthenticatedUser,
    payload: {
      sessionId: string;
      policyVersion: string;
      cameraConsented: boolean;
      microphoneConsented: boolean;
      screenConsented: boolean;
    },
  ) {
    const userClient = this.supabase.getUserClient(user.accessToken);
    const { data: session } = await userClient
      .from('exam_sessions')
      .select('id, organization_id')
      .eq('id', payload.sessionId)
      .eq('user_id', user.id)
      .single();

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    const { data, error } = await userClient
      .from('consent_records')
      .insert({
        session_id: session.id,
        user_id: user.id,
        organization_id: session.organization_id,
        policy_version: payload.policyVersion,
        camera_consented: payload.cameraConsented,
        microphone_consented: payload.microphoneConsented,
        screen_consented: payload.screenConsented,
      })
      .select('*')
      .single();

    if (error) {
      throw new BadRequestException(error.message);
    }
    return data;
  }

  async logEvent(
    user: AuthenticatedUser,
    payload: {
      sessionId: string;
      eventType:
        | 'face_missing'
        | 'multiple_faces'
        | 'fullscreen_exit'
        | 'window_blur'
        | 'network_disconnect'
        | 'network_reconnect'
        | 'camera_disabled'
        | 'mic_muted'
        | 'system_check_passed';
      severity: 'info' | 'low' | 'medium' | 'high';
      metadata?: Record<string, unknown>;
    },
  ) {
    const userClient = this.supabase.getUserClient(user.accessToken);
    const { data: session } = await userClient
      .from('exam_sessions')
      .select('id, organization_id')
      .eq('id', payload.sessionId)
      .eq('user_id', user.id)
      .single();

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    const { data, error } = await userClient
      .from('proctoring_events')
      .insert({
        session_id: session.id,
        organization_id: session.organization_id,
        user_id: user.id,
        event_type: payload.eventType,
        severity: payload.severity,
        metadata: (payload.metadata ?? {}) as never,
      })
      .select('*')
      .single();

    if (error) {
      throw new BadRequestException(error.message);
    }
    return data;
  }

  async reviewDecision(
    user: AuthenticatedUser,
    payload: {
      sessionId: string;
      eventId?: string;
      decision: 'pending' | 'cleared' | 'warning_issued' | 'flagged_for_disqualification' | 'disqualified';
      reviewerNotes?: string;
    },
  ) {
    const userClient = this.supabase.getUserClient(user.accessToken);
    const { data: session } = await userClient
      .from('exam_sessions')
      .select('id, organization_id')
      .eq('id', payload.sessionId)
      .single();

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    const { data, error } = await userClient
      .from('review_decisions')
      .insert({
        session_id: session.id,
        event_id: payload.eventId ?? null,
        organization_id: session.organization_id,
        reviewer_id: user.id,
        decision: payload.decision,
        reviewer_notes: payload.reviewerNotes ?? null,
        reviewed_at: new Date().toISOString(),
      })
      .select('*')
      .single();

    if (error) {
      throw new BadRequestException(error.message);
    }
    return data;
  }
}
