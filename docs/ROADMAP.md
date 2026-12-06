# BIGOLABS RANKR — Implementation Roadmap

## Phase 1: Foundation & Architecture (Current)
- [x] Inspect local development environment (Node.js v22.13.0, npm 11.5.2, Git 2.39.0)
- [x] Verify official Supabase MCP connection (`supabase_mcp` connected; org `kumar297643@gmail.com's Org` active; 0 existing projects)
- [x] Establish monorepo folder structure (`apps/web`, `apps/api`, `apps/desktop`, `packages/shared`, `infra/docker`, `docs`)
- [x] Author `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `ROADMAP.md`, `.env.example`, `.gitignore`
- [ ] Confirm Supabase project creation with user (organization + region)

## Phase 2: Supabase Configuration & Schema
- [ ] Create Supabase project via MCP and retrieve project URL & keys
- [ ] Apply database migrations for all 36 tables, indexes, constraints, and triggers
- [ ] Configure Row Level Security (RLS) policies on all exposed tables
- [ ] Create 6 private Supabase Storage buckets and `storage.objects` policies
- [ ] Generate TypeScript database types into `packages/shared`

## Phase 3: Web Portals & Authentication
- [ ] Scaffold Next.js (`apps/web`) with Tailwind CSS, light/dark themes, and `@supabase/ssr`
- [ ] Scaffold NestJS (`apps/api`) with Supabase Admin SDK, RBAC guards, and validation
- [ ] Build Public Website (BIGOLABS RANKR product, features, pricing, desktop download, login/register)
- [ ] Build Role-Based Dashboards:
  - Student/Candidate Dashboard
  - Trainer Dashboard
  - Organization Admin Dashboard
  - Super Admin Dashboard

## Phase 4: Examination Engine & Isolated Code Execution
- [ ] Build Question Bank & Exam Builder (default 3 questions: Easy 20, Medium 30, Hard 50 = 100 marks)
- [ ] Configure Docker Compose for Redis + Judge0 isolated sandbox workers
- [ ] Implement BullMQ execution queue & server-side hidden test case evaluation in NestJS
- [ ] Build interactive Monaco Editor coding workspace (C, C++, Java, Python, JS)

## Phase 5: Electron Desktop Examination Application
- [ ] Scaffold Electron + React + TypeScript + Monaco (`apps/desktop`) for Windows, macOS, Linux
- [ ] Implement secure `contextBridge` preload & device/AV/connectivity checks
- [ ] Implement explicit consent flow, exam session lock, autosave, and submission sync

## Phase 6: Enterprise Proctoring, Analytics & Certificates
- [ ] Implement configurable proctoring events, face presence/multi-face checks, and evidence upload
- [ ] Build Proctoring Timeline, Human Review, and Appeal workflows
- [ ] Build Analytics, Result Publication, and Verifiable PDF Certificates

## Phase 7: Testing, Security & Production Readiness
- [ ] Unit, integration, and E2E tests across `web`, `api`, and `desktop`
- [ ] Supabase security advisors audit & RLS verification
- [ ] Production deployment documentation & CI/CD configuration
