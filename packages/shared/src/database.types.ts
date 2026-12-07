export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      application_releases: {
        Row: {
          arch: string
          id: string
          is_latest: boolean
          is_mandatory: boolean
          platform: string
          published_at: string
          published_by: string | null
          release_notes: string
          sha256_checksum: string
          storage_path: string
          version: string
        }
        ComputedFields: never
        Insert: {
          arch?: string
          id?: string
          is_latest?: boolean
          is_mandatory?: boolean
          platform: string
          published_at?: string
          published_by?: string | null
          release_notes?: string
          sha256_checksum: string
          storage_path: string
          version: string
        }
        Update: {
          arch?: string
          id?: string
          is_latest?: boolean
          is_mandatory?: boolean
          platform?: string
          published_at?: string
          published_by?: string | null
          release_notes?: string
          sha256_checksum?: string
          storage_path?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_releases_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          ip_address: unknown
          metadata: NonNullable<Json>
          organization_id: string | null
          resource_id: string | null
          resource_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          ip_address?: unknown
          metadata?: NonNullable<Json>
          organization_id?: string | null
          resource_id?: string | null
          resource_type: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          ip_address?: unknown
          metadata?: NonNullable<Json>
          organization_id?: string | null
          resource_id?: string | null
          resource_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      batch_members: {
        Row: {
          batch_id: string
          created_at: string
          id: string
          member_role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          created_at?: string
          id?: string
          member_role: string
          user_id: string
        }
        Update: {
          batch_id?: string
          created_at?: string
          id?: string
          member_role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "batch_members_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "batch_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      batches: {
        Row: {
          academic_session: string | null
          branch: string | null
          code: string
          course_degree: string | null
          created_at: string
          created_by: string | null
          department: string | null
          description: string | null
          ends_on: string | null
          id: string
          institution_name: string | null
          name: string
          organization_id: string
          semester_year: string | null
          starts_on: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_session?: string | null
          branch?: string | null
          code: string
          course_degree?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          description?: string | null
          ends_on?: string | null
          id?: string
          institution_name?: string | null
          name: string
          organization_id: string
          semester_year?: string | null
          starts_on?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          academic_session?: string | null
          branch?: string | null
          code?: string
          course_degree?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          description?: string | null
          ends_on?: string | null
          id?: string
          institution_name?: string | null
          name?: string
          organization_id?: string
          semester_year?: string | null
          starts_on?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "batches_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "batches_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_records: {
        Row: {
          amount_cents: number
          billing_period_end: string
          billing_period_start: string
          created_at: string
          currency: string
          id: string
          invoice_number: string
          organization_id: string
          status: string
          subscription_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          billing_period_end: string
          billing_period_start: string
          created_at?: string
          currency?: string
          id?: string
          invoice_number: string
          organization_id: string
          status?: string
          subscription_id?: string | null
        }
        Update: {
          amount_cents?: number
          billing_period_end?: string
          billing_period_start?: string
          created_at?: string
          currency?: string
          id?: string
          invoice_number?: string
          organization_id?: string
          status?: string
          subscription_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "billing_records_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_records_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      certificates: {
        Row: {
          certificate_code: string
          exam_id: string
          grade: string | null
          id: string
          issued_at: string
          organization_id: string
          result_id: string
          revocation_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          status: string
          storage_path: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          certificate_code: string
          exam_id: string
          grade?: string | null
          id?: string
          issued_at?: string
          organization_id: string
          result_id: string
          revocation_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          status?: string
          storage_path?: string | null
          user_id: string
        }
        Update: {
          certificate_code?: string
          exam_id?: string
          grade?: string | null
          id?: string
          issued_at?: string
          organization_id?: string
          result_id?: string
          revocation_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          status?: string
          storage_path?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "certificates_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_result_id_fkey"
            columns: ["result_id"]
            isOneToOne: true
            referencedRelation: "results"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      code_submissions: {
        Row: {
          created_at: string
          custom_input: string | null
          id: string
          language: string
          organization_id: string
          question_id: string
          session_id: string
          source_code: string
          status: string
          submission_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_input?: string | null
          id?: string
          language: string
          organization_id: string
          question_id: string
          session_id: string
          source_code: string
          status?: string
          submission_type: string
          user_id: string
        }
        Update: {
          created_at?: string
          custom_input?: string | null
          id?: string
          language?: string
          organization_id?: string
          question_id?: string
          session_id?: string
          source_code?: string
          status?: string
          submission_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "code_submissions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "code_submissions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "code_submissions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "code_submissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      consent_records: {
        Row: {
          accepted_at: string
          camera_consented: boolean
          id: string
          ip_address: unknown
          microphone_consented: boolean
          organization_id: string
          policy_version: string
          screen_consented: boolean
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          camera_consented?: boolean
          id?: string
          ip_address?: unknown
          microphone_consented?: boolean
          organization_id: string
          policy_version: string
          screen_consented?: boolean
          session_id: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          camera_consented?: boolean
          id?: string
          ip_address?: unknown
          microphone_consented?: boolean
          organization_id?: string
          policy_version?: string
          screen_consented?: boolean
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consent_records_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consent_records_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consent_records_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      device_registrations: {
        Row: {
          app_version: string
          created_at: string
          device_fingerprint: string
          id: string
          last_verified_at: string
          os_platform: string
          os_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string
          created_at?: string
          device_fingerprint: string
          id?: string
          last_verified_at?: string
          os_platform: string
          os_version?: string
          user_id: string
        }
        Update: {
          app_version?: string
          created_at?: string
          device_fingerprint?: string
          id?: string
          last_verified_at?: string
          os_platform?: string
          os_version?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_registrations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dsa_topics: {
        Row: {
          category: string
          created_at: string
          display_order: number
          id: string
          is_active: boolean
          name: string
          parent_id: string | null
          slug: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
          parent_id?: string | null
          slug: string
        }
        Update: {
          category?: string
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
          parent_id?: string | null
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "dsa_topics_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "dsa_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_assignments: {
        Row: {
          assigned_by: string | null
          batch_id: string | null
          created_at: string
          exam_id: string
          id: string
          organization_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          batch_id?: string | null
          created_at?: string
          exam_id: string
          id?: string
          organization_id: string
          user_id?: string | null
        }
        Update: {
          assigned_by?: string | null
          batch_id?: string | null
          created_at?: string
          exam_id?: string
          id?: string
          organization_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_assignments_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_assignments_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_assignments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_questions: {
        Row: {
          created_at: string
          exam_id: string
          id: string
          marks: number
          order_index: number
          question_id: string
          question_version_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exam_id: string
          id?: string
          marks: number
          order_index?: number
          question_id: string
          question_version_id?: string | null
        }
        Update: {
          created_at?: string
          exam_id?: string
          id?: string
          marks?: number
          order_index?: number
          question_id?: string
          question_version_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_questions_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_questions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_questions_question_version_id_fkey"
            columns: ["question_version_id"]
            isOneToOne: false
            referencedRelation: "question_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_responses: {
        Row: {
          created_at: string
          id: string
          language: string
          last_saved_at: string
          marked_for_review: boolean
          question_id: string
          session_id: string
          source_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          language: string
          last_saved_at?: string
          marked_for_review?: boolean
          question_id: string
          session_id: string
          source_code?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          language?: string
          last_saved_at?: string
          marked_for_review?: boolean
          question_id?: string
          session_id?: string
          source_code?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_responses_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_responses_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_sessions: {
        Row: {
          created_at: string
          device_id: string | null
          exam_id: string
          expires_at: string | null
          id: string
          ip_address: unknown
          last_heartbeat_at: string | null
          organization_id: string
          question_order: string[]
          started_at: string | null
          status: string
          submitted_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id?: string | null
          exam_id: string
          expires_at?: string | null
          id?: string
          ip_address?: unknown
          last_heartbeat_at?: string | null
          organization_id: string
          question_order?: string[]
          started_at?: string | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_id?: string | null
          exam_id?: string
          expires_at?: string | null
          id?: string
          ip_address?: unknown
          last_heartbeat_at?: string | null
          organization_id?: string
          question_order?: string[]
          started_at?: string | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_sessions_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "device_registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_sessions_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_sessions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_versions: {
        Row: {
          created_at: string
          exam_id: string
          id: string
          published_by: string | null
          snapshot: NonNullable<Json>
          version_number: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exam_id: string
          id?: string
          published_by?: string | null
          snapshot: NonNullable<Json>
          version_number?: number
        }
        Update: {
          created_at?: string
          exam_id?: string
          id?: string
          published_by?: string | null
          snapshot?: NonNullable<Json>
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "exam_versions_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_versions_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exams: {
        Row: {
          allowed_languages: string[]
          auto_submit_on_timeout: boolean
          certificate_min_percentage: number
          course_degree: string | null
          created_at: string
          created_by: string | null
          description: string
          duration_minutes: number
          ends_at: string
          id: string
          institution_name: string | null
          max_attempts: number
          negative_marking_percent: number
          organization_id: string
          randomize_questions: boolean
          require_desktop_app: boolean
          results_published: boolean
          semester_year: string | null
          starts_at: string
          status: string
          title: string
          total_marks: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowed_languages?: string[]
          auto_submit_on_timeout?: boolean
          certificate_min_percentage?: number
          course_degree?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          duration_minutes?: number
          ends_at: string
          id?: string
          institution_name?: string | null
          max_attempts?: number
          negative_marking_percent?: number
          organization_id: string
          randomize_questions?: boolean
          require_desktop_app?: boolean
          results_published?: boolean
          semester_year?: string | null
          starts_at: string
          status?: string
          title: string
          total_marks?: number
          updated_at?: string
        }
        Update: {
          allowed_languages?: string[]
          auto_submit_on_timeout?: boolean
          certificate_min_percentage?: number
          course_degree?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          duration_minutes?: number
          ends_at?: string
          id?: string
          institution_name?: string | null
          max_attempts?: number
          negative_marking_percent?: number
          organization_id?: string
          randomize_questions?: boolean
          require_desktop_app?: boolean
          results_published?: boolean
          semester_year?: string | null
          starts_at?: string
          status?: string
          title?: string
          total_marks?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exams_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exams_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      execution_jobs: {
        Row: {
          created_at: string
          finished_at: string | null
          id: string
          queue_job_id: string | null
          sandbox_provider: string
          started_at: string | null
          status: string
          submission_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          finished_at?: string | null
          id?: string
          queue_job_id?: string | null
          sandbox_provider?: string
          started_at?: string | null
          status?: string
          submission_id: string
        }
        Update: {
          created_at?: string
          finished_at?: string | null
          id?: string
          queue_job_id?: string | null
          sandbox_provider?: string
          started_at?: string | null
          status?: string
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "execution_jobs_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "code_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      execution_results: {
        Row: {
          compile_output: string | null
          created_at: string
          execution_time_ms: number | null
          id: string
          job_id: string | null
          memory_kb: number | null
          passed_test_cases: number
          sample_case_results: NonNullable<Json>
          score: number
          stderr: string | null
          stdout: string | null
          submission_id: string
          total_test_cases: number
          verdict: string
        }
        ComputedFields: never
        Insert: {
          compile_output?: string | null
          created_at?: string
          execution_time_ms?: number | null
          id?: string
          job_id?: string | null
          memory_kb?: number | null
          passed_test_cases?: number
          sample_case_results?: NonNullable<Json>
          score?: number
          stderr?: string | null
          stdout?: string | null
          submission_id: string
          total_test_cases?: number
          verdict: string
        }
        Update: {
          compile_output?: string | null
          created_at?: string
          execution_time_ms?: number | null
          id?: string
          job_id?: string | null
          memory_kb?: number | null
          passed_test_cases?: number
          sample_case_results?: NonNullable<Json>
          score?: number
          stderr?: string | null
          stdout?: string | null
          submission_id?: string
          total_test_cases?: number
          verdict?: string
        }
        Relationships: [
          {
            foreignKeyName: "execution_results_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "execution_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "execution_results_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: true
            referencedRelation: "code_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          batch_id: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          organization_id: string
          role_id: string
          status: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          invited_by?: string | null
          organization_id: string
          role_id: string
          status?: string
          token_hash: string
        }
        Update: {
          batch_id?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          organization_id?: string
          role_id?: string
          status?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_invitations_batch_id"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          action_url: string | null
          body: string
          created_at: string
          id: string
          is_read: boolean
          organization_id: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_url?: string | null
          body: string
          created_at?: string
          id?: string
          is_read?: boolean
          organization_id?: string | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          action_url?: string | null
          body?: string
          created_at?: string
          id?: string
          is_read?: boolean
          organization_id?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          id: string
          joined_at: string
          organization_id: string
          role_id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          joined_at?: string
          organization_id: string
          role_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          joined_at?: string
          organization_id?: string
          role_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_settings: {
        Row: {
          allow_trainer_publish_results: boolean
          created_at: string
          default_exam_duration_minutes: number
          default_proctoring_enabled: boolean
          id: string
          organization_id: string
          primary_color: string
          require_desktop_app: boolean
          settings_json: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_trainer_publish_results?: boolean
          created_at?: string
          default_exam_duration_minutes?: number
          default_proctoring_enabled?: boolean
          id?: string
          organization_id: string
          primary_color?: string
          require_desktop_app?: boolean
          settings_json?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          allow_trainer_publish_results?: boolean
          created_at?: string
          default_exam_duration_minutes?: number
          default_proctoring_enabled?: boolean
          id?: string
          organization_id?: string
          primary_color?: string
          require_desktop_app?: boolean
          settings_json?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          address: string | null
          contact_email: string | null
          contact_person: string | null
          contact_phone: string | null
          created_at: string
          created_by: string | null
          id: string
          logo_path: string | null
          name: string
          org_type: string
          slug: string
          status: string
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_email?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          logo_path?: string | null
          name: string
          org_type: string
          slug: string
          status?: string
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          contact_email?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          logo_path?: string | null
          name?: string
          org_type?: string
          slug?: string
          status?: string
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organizations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
        }
        Relationships: []
      }
      proctoring_events: {
        Row: {
          event_type: string
          id: string
          metadata: NonNullable<Json>
          occurred_at: string
          organization_id: string
          session_id: string
          severity: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          occurred_at?: string
          organization_id: string
          session_id: string
          severity?: string
          user_id: string
        }
        Update: {
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          occurred_at?: string
          organization_id?: string
          session_id?: string
          severity?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proctoring_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proctoring_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proctoring_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      proctoring_evidence: {
        Row: {
          captured_at: string
          event_id: string | null
          evidence_type: string
          id: string
          organization_id: string
          session_id: string
          storage_bucket: string
          storage_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          captured_at?: string
          event_id?: string | null
          evidence_type: string
          id?: string
          organization_id: string
          session_id: string
          storage_bucket: string
          storage_path: string
          user_id: string
        }
        Update: {
          captured_at?: string
          event_id?: string | null
          evidence_type?: string
          id?: string
          organization_id?: string
          session_id?: string
          storage_bucket?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proctoring_evidence_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "proctoring_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proctoring_evidence_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proctoring_evidence_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proctoring_evidence_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      proctoring_policies: {
        Row: {
          capture_screenshots: boolean
          created_at: string
          detect_face_absence: boolean
          detect_multiple_faces: boolean
          exam_id: string | null
          id: string
          organization_id: string
          policy_text: string
          policy_version: string
          require_camera: boolean
          require_fullscreen: boolean
          require_microphone: boolean
          screenshot_interval_seconds: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capture_screenshots?: boolean
          created_at?: string
          detect_face_absence?: boolean
          detect_multiple_faces?: boolean
          exam_id?: string | null
          id?: string
          organization_id: string
          policy_text?: string
          policy_version?: string
          require_camera?: boolean
          require_fullscreen?: boolean
          require_microphone?: boolean
          screenshot_interval_seconds?: number
          updated_at?: string
        }
        Update: {
          capture_screenshots?: boolean
          created_at?: string
          detect_face_absence?: boolean
          detect_multiple_faces?: boolean
          exam_id?: string | null
          id?: string
          organization_id?: string
          policy_text?: string
          policy_version?: string
          require_camera?: boolean
          require_fullscreen?: boolean
          require_microphone?: boolean
          screenshot_interval_seconds?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "proctoring_policies_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: true
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proctoring_policies_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          is_super_admin: boolean
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          created_at?: string
          email: string
          full_name?: string
          id: string
          is_active?: boolean
          is_super_admin?: boolean
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_path?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          is_super_admin?: boolean
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      question_editorials: {
        Row: {
          approach_markdown: string
          is_visible_to_students: boolean
          pseudocode: string | null
          question_id: string
          solutions_json: NonNullable<Json>
          space_complexity: string | null
          time_complexity: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approach_markdown?: string
          is_visible_to_students?: boolean
          pseudocode?: string | null
          question_id: string
          solutions_json?: NonNullable<Json>
          space_complexity?: string | null
          time_complexity?: string | null
          updated_at?: string
        }
        Update: {
          approach_markdown?: string
          is_visible_to_students?: boolean
          pseudocode?: string | null
          question_id?: string
          solutions_json?: NonNullable<Json>
          space_complexity?: string | null
          time_complexity?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_editorials_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: true
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_examples: {
        Row: {
          created_at: string
          display_order: number
          example_number: number
          explanation: string | null
          id: string
          image_path: string | null
          input_text: string
          output_text: string
          question_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          example_number?: number
          explanation?: string | null
          id?: string
          image_path?: string | null
          input_text: string
          output_text: string
          question_id: string
        }
        Update: {
          created_at?: string
          display_order?: number
          example_number?: number
          explanation?: string | null
          id?: string
          image_path?: string | null
          input_text?: string
          output_text?: string
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_examples_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_execution_configs: {
        Row: {
          compile_config: NonNullable<Json>
          created_at: string
          driver_code: NonNullable<Json>
          function_signature: Json | null
          organization_id: string
          question_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          compile_config?: NonNullable<Json>
          created_at?: string
          driver_code?: NonNullable<Json>
          function_signature?: Json | null
          organization_id: string
          question_id: string
          updated_at?: string
        }
        Update: {
          compile_config?: NonNullable<Json>
          created_at?: string
          driver_code?: NonNullable<Json>
          function_signature?: Json | null
          organization_id?: string
          question_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_execution_configs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_execution_configs_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: true
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_hints: {
        Row: {
          content_markdown: string
          created_at: string
          hint_number: number
          id: string
          is_enabled: boolean
          question_id: string
        }
        ComputedFields: never
        Insert: {
          content_markdown: string
          created_at?: string
          hint_number?: number
          id?: string
          is_enabled?: boolean
          question_id: string
        }
        Update: {
          content_markdown?: string
          created_at?: string
          hint_number?: number
          id?: string
          is_enabled?: boolean
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_hints_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_imports: {
        Row: {
          created_at: string
          created_by: string
          error_report: NonNullable<Json>
          failed_count: number
          file_format: string
          file_name: string
          id: string
          organization_id: string
          status: string
          success_count: number
          total_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          error_report?: NonNullable<Json>
          failed_count?: number
          file_format: string
          file_name: string
          id?: string
          organization_id: string
          status?: string
          success_count?: number
          total_count?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          error_report?: NonNullable<Json>
          failed_count?: number
          file_format?: string
          file_name?: string
          id?: string
          organization_id?: string
          status?: string
          success_count?: number
          total_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "question_imports_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_imports_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      question_media: {
        Row: {
          align: string
          alt_text: string
          caption: string | null
          created_at: string
          created_by: string | null
          display_order: number
          id: string
          media_type: string
          organization_id: string
          question_id: string
          storage_path: string
          width_px: number | null
        }
        ComputedFields: never
        Insert: {
          align?: string
          alt_text?: string
          caption?: string | null
          created_at?: string
          created_by?: string | null
          display_order?: number
          id?: string
          media_type?: string
          organization_id: string
          question_id: string
          storage_path: string
          width_px?: number | null
        }
        Update: {
          align?: string
          alt_text?: string
          caption?: string | null
          created_at?: string
          created_by?: string | null
          display_order?: number
          id?: string
          media_type?: string
          organization_id?: string
          question_id?: string
          storage_path?: string
          width_px?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "question_media_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_media_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_media_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_topic_links: {
        Row: {
          is_primary: boolean
          question_id: string
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          is_primary?: boolean
          question_id: string
          topic_id: string
        }
        Update: {
          is_primary?: boolean
          question_id?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_topic_links_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_topic_links_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "dsa_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      question_versions: {
        Row: {
          class_name: string
          constraints_text: string
          created_at: string
          created_by: string | null
          function_signature: Json | null
          id: string
          input_format: string
          memory_limit_kb: number
          output_format: string
          problem_statement: string
          question_id: string
          required_imports: NonNullable<Json>
          sample_explanation: string | null
          starter_code: NonNullable<Json>
          time_limit_ms: number
          version_number: number
        }
        ComputedFields: never
        Insert: {
          class_name?: string
          constraints_text?: string
          created_at?: string
          created_by?: string | null
          function_signature?: Json | null
          id?: string
          input_format?: string
          memory_limit_kb?: number
          output_format?: string
          problem_statement: string
          question_id: string
          required_imports?: NonNullable<Json>
          sample_explanation?: string | null
          starter_code?: NonNullable<Json>
          time_limit_ms?: number
          version_number?: number
        }
        Update: {
          class_name?: string
          constraints_text?: string
          created_at?: string
          created_by?: string | null
          function_signature?: Json | null
          id?: string
          input_format?: string
          memory_limit_kb?: number
          output_format?: string
          problem_statement?: string
          question_id?: string
          required_imports?: NonNullable<Json>
          sample_explanation?: string | null
          starter_code?: NonNullable<Json>
          time_limit_ms?: number
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "question_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_versions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          allowed_languages: string[]
          company_name: string | null
          company_tags: string[]
          created_at: string
          created_by: string | null
          default_marks: number
          difficulty: string
          estimated_minutes: number
          execution_mode: string
          id: string
          is_archived: boolean
          is_published: boolean
          is_shared_library: boolean
          is_source_verified: boolean
          organization_id: string
          slug: string
          source_reference: string | null
          status: string
          tags: string[]
          title: string
          updated_at: string
          verification_status: string
          visualizer_config: Json | null
        }
        ComputedFields: never
        Insert: {
          allowed_languages?: string[]
          company_name?: string | null
          company_tags?: string[]
          created_at?: string
          created_by?: string | null
          default_marks?: number
          difficulty: string
          estimated_minutes?: number
          execution_mode?: string
          id?: string
          is_archived?: boolean
          is_published?: boolean
          is_shared_library?: boolean
          is_source_verified?: boolean
          organization_id: string
          slug: string
          source_reference?: string | null
          status?: string
          tags?: string[]
          title: string
          updated_at?: string
          verification_status?: string
          visualizer_config?: Json | null
        }
        Update: {
          allowed_languages?: string[]
          company_name?: string | null
          company_tags?: string[]
          created_at?: string
          created_by?: string | null
          default_marks?: number
          difficulty?: string
          estimated_minutes?: number
          execution_mode?: string
          id?: string
          is_archived?: boolean
          is_published?: boolean
          is_shared_library?: boolean
          is_source_verified?: boolean
          organization_id?: string
          slug?: string
          source_reference?: string | null
          status?: string
          tags?: string[]
          title?: string
          updated_at?: string
          verification_status?: string
          visualizer_config?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "questions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      result_details: {
        Row: {
          best_submission_id: string | null
          created_at: string
          id: string
          max_score: number
          passed_test_cases: number
          question_id: string
          result_id: string
          score: number
          total_test_cases: number
          trainer_feedback: string | null
        }
        ComputedFields: never
        Insert: {
          best_submission_id?: string | null
          created_at?: string
          id?: string
          max_score?: number
          passed_test_cases?: number
          question_id: string
          result_id: string
          score?: number
          total_test_cases?: number
          trainer_feedback?: string | null
        }
        Update: {
          best_submission_id?: string | null
          created_at?: string
          id?: string
          max_score?: number
          passed_test_cases?: number
          question_id?: string
          result_id?: string
          score?: number
          total_test_cases?: number
          trainer_feedback?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "result_details_best_submission_id_fkey"
            columns: ["best_submission_id"]
            isOneToOne: false
            referencedRelation: "code_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "result_details_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "result_details_result_id_fkey"
            columns: ["result_id"]
            isOneToOne: false
            referencedRelation: "results"
            referencedColumns: ["id"]
          },
        ]
      }
      results: {
        Row: {
          created_at: string
          exam_id: string
          id: string
          max_score: number
          organization_id: string
          percentage: number
          published_at: string | null
          published_by: string | null
          rank: number | null
          report_storage_path: string | null
          session_id: string
          status: string
          total_score: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exam_id: string
          id?: string
          max_score?: number
          organization_id: string
          percentage?: number
          published_at?: string | null
          published_by?: string | null
          rank?: number | null
          report_storage_path?: string | null
          session_id: string
          status?: string
          total_score?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          exam_id?: string
          id?: string
          max_score?: number
          organization_id?: string
          percentage?: number
          published_at?: string | null
          published_by?: string | null
          rank?: number | null
          report_storage_path?: string | null
          session_id?: string
          status?: string
          total_score?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "results_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "results_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "results_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "results_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "results_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      review_decisions: {
        Row: {
          appeal_notes: string | null
          appeal_status: string
          created_at: string
          decision: string
          event_id: string | null
          id: string
          organization_id: string
          reviewed_at: string | null
          reviewer_id: string | null
          reviewer_notes: string | null
          session_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appeal_notes?: string | null
          appeal_status?: string
          created_at?: string
          decision: string
          event_id?: string | null
          id?: string
          organization_id: string
          reviewed_at?: string | null
          reviewer_id?: string | null
          reviewer_notes?: string | null
          session_id: string
          updated_at?: string
        }
        Update: {
          appeal_notes?: string | null
          appeal_status?: string
          created_at?: string
          decision?: string
          event_id?: string | null
          id?: string
          organization_id?: string
          reviewed_at?: string | null
          reviewer_id?: string | null
          reviewer_notes?: string | null
          session_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_decisions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "proctoring_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_decisions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_decisions_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_decisions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          permission_id: string
          role_id: string
        }
        ComputedFields: never
        Insert: {
          permission_id: string
          role_id: string
        }
        Update: {
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      student_profiles: {
        Row: {
          branch: string | null
          course_degree: string | null
          created_at: string
          department: string | null
          id: string
          institution_name: string | null
          organization_id: string
          registration_number: string | null
          roll_number: string | null
          semester_year: string | null
          university_name: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch?: string | null
          course_degree?: string | null
          created_at?: string
          department?: string | null
          id?: string
          institution_name?: string | null
          organization_id: string
          registration_number?: string | null
          roll_number?: string | null
          semester_year?: string | null
          university_name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          branch?: string | null
          course_degree?: string | null
          created_at?: string
          department?: string | null
          id?: string
          institution_name?: string | null
          organization_id?: string
          registration_number?: string | null
          roll_number?: string | null
          semester_year?: string | null
          university_name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          created_at: string
          current_period_end: string
          current_period_start: string
          id: string
          max_candidates: number
          max_concurrent_exams: number
          organization_id: string
          plan_code: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_period_end?: string
          current_period_start?: string
          id?: string
          max_candidates?: number
          max_concurrent_exams?: number
          organization_id: string
          plan_code?: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_period_end?: string
          current_period_start?: string
          id?: string
          max_candidates?: number
          max_concurrent_exams?: number
          organization_id?: string
          plan_code?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      test_cases: {
        Row: {
          created_at: string
          expected_output: string
          explanation: string | null
          group_name: string
          id: string
          input_data: string
          is_hidden: boolean
          is_sample: boolean
          order_index: number
          question_id: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expected_output: string
          explanation?: string | null
          group_name?: string
          id?: string
          input_data: string
          is_hidden?: boolean
          is_sample?: boolean
          order_index?: number
          question_id: string
          weight?: number
        }
        Update: {
          created_at?: string
          expected_output?: string
          explanation?: string | null
          group_name?: string
          id?: string
          input_data?: string
          is_hidden?: boolean
          is_sample?: boolean
          order_index?: number
          question_id?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "test_cases_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      trainer_profiles: {
        Row: {
          created_at: string
          experience_years: number
          expertise_domains: string[]
          id: string
          organization_id: string
          programming_languages: string[]
          qualification: string | null
          skills: string[]
          trainer_code: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          experience_years?: number
          expertise_domains?: string[]
          id?: string
          organization_id: string
          programming_languages?: string[]
          qualification?: string | null
          skills?: string[]
          trainer_code?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          experience_years?: number
          expertise_domains?: string[]
          id?: string
          organization_id?: string
          programming_languages?: string[]
          qualification?: string | null
          skills?: string[]
          trainer_code?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trainer_profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
