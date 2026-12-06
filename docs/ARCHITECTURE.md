# BIGOLABS RANKR — System Architecture

## 1. Overview

**BIGOLABS RANKR** is a multi-tenant enterprise SaaS online coding assessment and examination platform built by **BIG-O Labs**. It serves Schools, Colleges, Universities, Training Institutes, IT Companies, and Corporate Organizations.

## 2. High-Level Architecture

```text
+-------------------------------------------------------------------+
|                        CLIENT LAYER                               |
|  +---------------------------+  +------------------------------+  |
|  |   Next.js Web Platform    |  |  Electron Desktop Exam App   |  |
|  | (Public + 4 Dashboards)   |  |  (Win / macOS / Linux)       |  |
|  | - Public Website          |  |  - Device & AV Checks        |  |
|  | - Student Dashboard       |  |  - Consent & Proctoring      |  |
|  | - Trainer Dashboard       |  |  - Monaco Coding Environment |  |
|  | - Org Admin Dashboard     |  |  - Offline-resilient Sync    |  |
|  | - Super Admin Dashboard   |  |                              |  |
|  +-------------+-------------+  +--------------+---------------+  |
+----------------|-------------------------------|------------------+
                 | HTTPS / WSS                   | HTTPS / WSS
                 v                               v
+-------------------------------------------------------------------+
|                      BACKEND & DATA LAYER                         |
|  +---------------------------+  +------------------------------+  |
|  |     Supabase Platform     |  |      NestJS API Server       |  |
|  | - Supabase Auth (JWT)     |  | - RBAC & Tenant Guards       |  |
|  | - Postgres + RLS          |  | - Exam Session Lifecycle     |  |
|  | - Private Storage Buckets |  | - Hidden Test Case Grading   |  |
|  | - Realtime Channels       |  | - Proctoring Review & Audit  |  |
|  | - Edge Functions          |  | - Rate Limiting & Validation |  |
|  +---------------------------+  +--------------+---------------+  |
|                                                |                  |
|                                                v                  |
|                                 +------------------------------+  |
|                                 |   Redis + BullMQ Workers     |  |
|                                 +--------------+---------------+  |
|                                                |                  |
|                                                v                  |
|                                 +------------------------------+  |
|                                 |  Judge0 Isolated Sandboxes   |  |
|                                 |  (C, C++, Java, Python, JS)  |  |
|                                 +------------------------------+  |
+-------------------------------------------------------------------+
```

## 3. Core Architectural Principles

1. **Managed Supabase Backend**:
   - All relational data, authentication, private file storage, and realtime subscriptions are managed by Supabase.
   - Row Level Security (RLS) is enabled on all exposed tables.
   - Secret keys (`SUPABASE_SECRET_KEY`) are strictly server-side (NestJS API / Edge Functions) and never shipped to Next.js client bundles or Electron renderer processes.
2. **Multi-Tenant Isolation**:
   - Every organization-scoped entity carries `organization_id`.
   - Authorization is enforced at two layers: NestJS Guards (API) and Postgres RLS policies (Database).
   - Super Admin operations are verified server-side using `app_metadata` / server-controlled role tables (never `user_metadata`).
3. **Isolated Code Execution**:
   - Candidate code is never executed inside the NestJS API server.
   - Submissions are queued via Redis/BullMQ and dispatched to isolated Judge0 sandbox containers with strict CPU time, wall-clock, memory, and network-isolation limits.
   - Hidden test cases never leave the server; only aggregate verdicts, sample test case details, execution time, and memory usage are returned to candidates.
4. **Privacy-First Enterprise Proctoring**:
   - Explicit informed consent (`consent_records`) is captured before activating camera/microphone or capturing evidence.
   - Evidence is uploaded to private Supabase Storage buckets via short-lived signed URLs.
   - Automated flags (e.g., face absence, multiple faces, focus loss) are advisory only; human review (`review_decisions`) and appeal workflows are mandatory before disciplinary action.
5. **Secure Desktop Examination App**:
   - Electron main process manages OS-level windowing (fullscreen, focus tracking, device checks) and communicates with the renderer via a strict `contextBridge` preload API (`nodeIntegration: false`, `contextIsolation: true`).
   - Periodic autosave and final submission synchronization ensure resilience against transient network drops.
