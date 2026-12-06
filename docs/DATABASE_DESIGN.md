# BIGOLABS RANKR — Multi-Tenant Database Design

## 1. Design Principles

- **Managed by Supabase PostgreSQL** (no self-hosted Postgres, no Prisma).
- **UUID Primary Keys** (`gen_random_uuid()`), explicit foreign keys, `created_at` / `updated_at` (`timestamptz`) on all core tables.
- **Row Level Security (RLS)** enabled on every table in `public`.
- **No `user_metadata` in RLS**: All authorization checks read from `organization_members`, `roles`, and `app_metadata`.
- **Indexed Foreign Keys & Tenant Columns**: Every `organization_id`, `user_id`, `exam_id`, `session_id`, and `batch_id` foreign key is indexed for fast RLS evaluation and query performance.

## 2. Entity Groups (34 Core Tables)

### A. Identity, Multi-Tenancy & RBAC
1. `profiles` — User profile linked 1:1 with `auth.users` (`id`, `full_name`, `email`, `avatar_path`, `is_super_admin` managed server-side).
2. `organizations` — Tenant organizations (`id`, `name`, `slug`, `type`, `status`, `created_at`).
3. `organization_settings` — Per-tenant configuration (`organization_id`, default proctoring policy, branding, exam defaults).
4. `roles` — System & organization role definitions (`super_admin`, `org_admin`, `trainer`, `student`).
5. `permissions` — Granular capability keys (e.g., `exam:create`, `result:publish`, `proctoring:review`).
6. `role_permissions` — Many-to-many mapping between `roles` and `permissions`.
7. `organization_members` — Tenant membership (`organization_id`, `user_id`, `role_id`, `status`).
8. `invitations` — Pending email/token invitations to join an organization with a specific role/batch.

### B. Academic / Corporate Grouping
9. `batches` — Cohorts, classes, or hiring drives within an organization (`organization_id`, `name`, `code`).
10. `batch_members` — Students and assigned trainers in a batch (`batch_id`, `user_id`, `member_role`).

### C. Question Bank & Examination Management
11. `questions` — Coding question metadata (`organization_id`, `created_by`, `title`, `difficulty`, `default_marks`, `is_published`).
12. `question_versions` — Immutable/versioned prompt, constraints, starter code per language (`C`, `C++`, `Java`, `Python`, `JavaScript`).
13. `test_cases` — Sample (`is_hidden = false`) and hidden (`is_hidden = true`) test cases. Protected by strict RLS so students cannot query hidden test cases.
14. `exams` — Examination definition (`organization_id`, `title`, `duration_minutes`, `total_marks` default 100, `starts_at`, `ends_at`, `randomize_questions`, `status`).
15. `exam_versions` — Snapshot of exam configuration at publish time.
16. `exam_questions` — Ordered/weighted mapping of `questions` into `exams` (default 3 questions: Easy 20, Medium 30, Hard 50).
17. `exam_assignments` — Assigns an exam to a `batch_id` or specific `user_id`.

### D. Examination Sessions & Code Execution
18. `device_registrations` — Registered desktop app instances & OS metadata per candidate.
19. `exam_sessions` — Candidate's active/completed attempt (`exam_id`, `user_id`, `status`, `started_at`, `expires_at`, `submitted_at`, `question_order`).
20. `exam_responses` — Latest autosaved code, selected language, and `marked_for_review` flag per `(session_id, question_id)`.
21. `code_submissions` — Explicit "Run" or "Submit" events (`session_id`, `question_id`, `language`, `source_code`, `submission_type`).
22. `execution_jobs` — Queue tracking for BullMQ / Judge0 (`submission_id`, `status`, `worker_id`, `queued_at`).
23. `execution_results` — Per-test-case & aggregate outcomes (`job_id`, `passed_count`, `total_count`, `score`, `execution_time_ms`, `memory_kb`, `compile_output`, `stderr`).

### E. Privacy-First Enterprise Proctoring
24. `proctoring_policies` — Configurable rules per organization/exam (camera, mic, fullscreen, screenshot interval).
25. `consent_records` — Explicit timestamped candidate consent before monitoring begins (`session_id`, `user_id`, `policy_version`, `accepted_at`).
26. `proctoring_events` — Timeline events (`face_missing`, `multiple_faces`, `fullscreen_exit`, `focus_lost`, `network_disconnect`, etc.).
27. `proctoring_evidence` — Metadata & private storage paths (`exam-evidence` / `candidate-recordings`) for captured screenshots/clips.
28. `review_decisions` — Human reviewer verdicts and appeal status (`event_id` / `session_id`, `reviewer_id`, `decision`, `notes`, `appeal_status`).

### F. Results, Certificates, Audit & SaaS Billing
29. `results` — Finalized candidate score & rank per exam session (`session_id`, `total_score`, `max_score`, `percentage`, `published_at`).
30. `result_details` — Per-question breakdown for a result.
31. `certificates` — Issued verifiable certificates (`result_id`, `certificate_code`, `storage_path`, `issued_at`).
32. `notifications` — In-app notifications for candidates, trainers, and admins.
33. `audit_logs` — Immutable security & administrative audit trail (`actor_id`, `organization_id`, `action`, `resource_type`, `resource_id`, `metadata`).
34. `subscriptions` — Organization SaaS plan & quota state (`organization_id`, `plan_code`, `status`, `current_period_end`).
35. `billing_records` — Invoices and payment history per organization.
36. `application_releases` — Desktop app release metadata & download paths (`version`, `platform`, `arch`, `storage_path`, `sha256`).

## 3. Private Supabase Storage Buckets

- `profile-images`
- `exam-evidence`
- `candidate-recordings`
- `result-reports`
- `certificates`
- `application-assets`

All buckets are **private** with RLS policies on `storage.objects` and accessed via signed URLs.
