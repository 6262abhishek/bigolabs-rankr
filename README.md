# BIGOLABS RANKR

**Enterprise Online Coding Assessment & Examination Platform** by **BIG-O Labs**.

## Monorepo Structure

```text
bigolabs-rankr/
├── apps/
│   ├── web/          # Next.js (App Router, TypeScript, Tailwind CSS)
│   │                 # Public site + Student, Trainer, Org Admin, Super Admin dashboards
│   ├── api/          # NestJS (TypeScript, REST API, BullMQ, Judge0 client)
│   └── desktop/      # Electron + React + TypeScript + Monaco Editor (Win/macOS/Linux)
├── packages/
│   └── shared/       # Shared TypeScript types, RBAC constants, Zod schemas, Supabase DB types
├── infra/
│   └── docker/       # Docker Compose for Redis + Judge0 isolated sandbox workers
└── docs/
    ├── ARCHITECTURE.md
    ├── DATABASE_DESIGN.md
    └── ROADMAP.md
```

## Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [Database Design](docs/DATABASE_DESIGN.md)
- [Implementation Roadmap](docs/ROADMAP.md)
