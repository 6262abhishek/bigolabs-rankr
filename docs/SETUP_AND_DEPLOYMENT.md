# BIGOLABS RANKR — Setup & Production Deployment Guide

## 1. Prerequisites
- Node.js >= 20, npm >= 10
- Docker & Docker Compose (for Redis and Judge0 isolated sandboxes)
- Supabase project (`kdfikvjrfqmrsaieqmtv` in `ap-south-1`)

## 2. Environment Variables
Copy `.env.example` to `.env` at the repository root and fill in `SUPABASE_SECRET_KEY` from your Supabase Dashboard (**Project Settings → API Keys**).

> **Security**: Never commit `.env` or `.env.local` to Git, and never expose `SUPABASE_SECRET_KEY` in `apps/web` (`NEXT_PUBLIC_*`) or `apps/desktop`.

## 3. Local Development
1. Start Redis and Judge0 isolated sandbox workers:
   ```bash
   docker compose -f infra/docker/docker-compose.yml up -d
   ```
2. Build shared types and constants:
   ```bash
   npm run build:shared
   ```
3. Start the NestJS API server (`http://localhost:4000`):
   ```bash
   npm run dev:api
   ```
4. Start the Next.js Web Platform (`http://localhost:3000`):
   ```bash
   npm run dev:web
   ```
5. Start the Electron Desktop Client:
   ```bash
   npm run dev:desktop
   ```

## 4. Verification & Testing
- Type-check all workspaces: `npm run lint`
- Run NestJS unit tests: `npm run test --workspace=@bigolabs/api`
- Build all workspaces: `npm run build:shared && npm run build:api && npm run build:web && npm run build:desktop`
