# CivicSentry Secure Records

Local-first, security-focused records verification platform for municipal and property workflows.

This repository currently contains a hardened TypeScript API foundation, Docker infrastructure, and security modules for audit chaining, PII redaction, verification checks, and alerting.

## What This Project Does

CivicSentry helps teams verify record integrity and reduce fraud risk by combining:

- Immutable, hash-chained audit entries
- Deterministic checksum verification for record payloads
- PII redaction middleware for request/response/log safety
- Structured alerting for suspicious or failed verification events
- Secure containerized deployment with internal networking

## Current Repository Status

Implemented in this repo:

- API security and service modules in apps/api/src
- Docker Compose stack in infrastructure/docker-compose.yml
- Production-oriented environment variable usage (no hard-coded secrets)

In progress / not fully wired yet:

- End-to-end API server routes and runtime wiring
- Dashboard implementation in apps/dashboard/src
- Full WebAuthn or hardware-key login flow
- Complete local AI pipeline integration

## Architecture (Current)

- api: Node.js + TypeScript service container
- dashboard: frontend container target (structure present, implementation pending)
- db: PostgreSQL 16 (internal Docker network only)
- tunnel: Cloudflare tunnel sidecar for secure edge access

Security-oriented defaults in Compose:

- API and dashboard are bound to localhost only (127.0.0.1)
- Database has no host port exposure
- Runtime secrets are read from environment variables

## Local AI Compatibility (Ollama / OpenClaw)

The system is designed to work with local AI providers so sensitive data can remain in your environment.

Supported integration target pattern:

- Ollama (local model runtime)
- OpenClaw-compatible local AI service

Recommended deployment pattern:

- Run AI service on the same host or private Docker network
- Expose only internal endpoints to the API
- Avoid sending raw PII to external APIs

Start the current core stack with:

```bash
docker compose -f infrastructure/docker-compose.yml up -d
```

Then connect the API to your local AI endpoint via environment configuration.

## Quick Start

### Prerequisites

- Docker Desktop
- Node.js 20+ (for local API development)

### 1) Clone

```bash
git clone <your-repo-url>
cd CivicSentry-Secure-Records
```

### 2) Configure Environment Variables

Create a local .env file for Docker Compose values.

Use placeholders only in docs, for example:

```env
POSTGRES_USER=change_me
POSTGRES_PASSWORD=change_me
POSTGRES_DB=civicsentry
DATABASE_URL=postgres://change_me:change_me@db:5432/civicsentry

JWT_SECRET=replace_with_long_random_value

COTALITY_BASE_URL=https://api.example.invalid
COTALITY_API_KEY=replace_with_vendor_key

CLOUDFLARE_TUNNEL_TOKEN=replace_with_tunnel_token
```

Do not commit real secrets or production credentials.

### 3) Launch Containers

```bash
docker compose -f infrastructure/docker-compose.yml up -d
```

### 4) Access Services

- Dashboard URL: http://localhost:3000
- API URL: http://localhost:4000

## API Module Overview

Key modules in apps/api/src:

- audit/LedgerService.ts
    - Append-only in-memory ledger entries
    - SHA-256 hash chaining with previousHash linkage
    - Chain verification utility

- middleware/auth.ts
    - JWT Bearer authentication middleware
    - Algorithm pinning to HS256
    - Generic unauthorized responses to avoid token leakage

- middleware/piiGuard.ts
    - Recursive redaction for common sensitive patterns
    - Scrubs incoming request bodies and outgoing JSON responses

- services/VerificationService.ts
    - Canonical payload hashing (sorted keys)
    - Timing-safe checksum comparison
    - Audit logging of pass/fail verification events

- services/AlertService.ts
    - In-memory alert registry with severity levels
    - Acknowledge/open alert lifecycle

- services/CotalityService.ts
    - Thin external API client for parcel/property lookup
    - Header-based API key usage and typed result surface

## Development (API)

From apps/api:

```bash
npm install
npm run build
npm run dev
```

Type-check/build status should be clean with the current module set.

## Data Safety and Sensitive Information Policy

- No secrets are stored in source files in this repository.
- Use environment variables for credentials and tokens.
- Keep .env files local and out of version control.
- Avoid logging raw personal data; use the provided redaction middleware and logger.
- Use opaque IDs in audit/alert records instead of names or direct personal identifiers.

## Project Structure

```text
CivicSentry-Secure-Records/
├── apps/
│   ├── api/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── audit/
│   │       ├── middleware/
│   │       └── services/
│   └── dashboard/
│       └── src/
├── data/
│   └── seeds/
├── docs/
├── infrastructure/
│   └── docker-compose.yml
└── scripts/
```

## Roadmap

- Wire API routes and persistence layer end-to-end
- Complete dashboard implementation
- Add WebAuthn/hardware-key based auth flows
- Integrate local AI request pipeline (Ollama/OpenClaw)
- Add automated tests for middleware and verification services

## License

MIT
