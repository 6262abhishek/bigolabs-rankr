import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@bigolabs/shared';

@Injectable()
export class SupabaseService {
  private readonly supabaseUrl: string;
  private readonly publishableKey: string;
  private readonly secretKey: string;
  private adminClient: SupabaseClient<Database> | null = null;

  constructor(private readonly config: ConfigService) {
    this.supabaseUrl = this.config.get<string>('NEXT_PUBLIC_SUPABASE_URL') ?? '';
    this.publishableKey = this.config.get<string>('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ?? '';
    this.secretKey = this.config.get<string>('SUPABASE_SECRET_KEY') ?? '';
  }

  /**
   * Server-only privileged client. Bypasses RLS — use strictly for
   * server-verified operations (hidden test case grading, audit logs, admin ops).
   */
  getAdminClient(): SupabaseClient<Database> {
    if (!this.supabaseUrl || !this.secretKey) {
      throw new Error('Supabase server credentials (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY) are not configured.');
    }
    if (!this.adminClient) {
      this.adminClient = createClient<Database>(this.supabaseUrl, this.secretKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    }
    return this.adminClient;
  }

  /**
   * User-scoped client that forwards the caller's JWT so Postgres RLS applies.
   */
  getUserClient(accessToken: string): SupabaseClient<Database> {
    if (!this.supabaseUrl || !this.publishableKey) {
      throw new Error('Supabase public credentials are not configured.');
    }
    return createClient<Database>(this.supabaseUrl, this.publishableKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
}
