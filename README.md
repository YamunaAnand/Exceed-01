# Exceed — Runtime & Deployment Specification

Full-stack TypeScript runtime combining an Express HTTP/API gateway, Vite SPA bundle, PostgreSQL relational persistence via Drizzle ORM, scrypt + HMAC-SHA256 tiered RBAC session verification, and an external `OnlineCompiler` Judge0-compatible JVM execution proxy.

---

## System Prerequisites

| Component | Requirement | Verification |
| --- | --- | --- |
| **Runtime** | Node.js `>= 20.19` or `22.x` (ESM + JSON import attributes) | `node -v` |
| **Persistence** | PostgreSQL `>= 15` instance (local socket or TCP host) | `psql --version` |
| **Execution Gateway** | `OnlineCompiler` Judge0-compatible API token (`X-Auth-Token`) | Provisioned via `JUDGE0_API_KEY` |

---

## Local Environment Provisioning (VS Code)

> **Execution Constraint:** Bypass IDE single-file runners and static HTML previews. The frontend bundle depends on server-mounted middleware, `/api/*` proxies, and PostgreSQL pool initialization inside `server.ts`.

### 1. Dependency Resolution

Open an integrated terminal at the repository root and install the dependency tree:

```bash
npm install --legacy-peer-deps --include=dev
```

### 2. Environment Matrix (`.env`)

Replicate the template manifest:

```bash
cp .env.example .env
```

Populate the private runtime variables:

```env
PORT=3000

# Relational Persistence (PostgreSQL)
SQL_HOST=localhost
SQL_USER=<pg_role>
SQL_PASSWORD=<pg_secret>
SQL_DB_NAME=<target_database>

# Schema Push Credentials (drizzle-kit)
SQL_ADMIN_USER=<pg_admin_role>
SQL_ADMIN_PASSWORD=<pg_admin_secret>

# External JVM Compilation & Evaluation Proxy
JUDGE0_API_URL=https://api.onlinecompiler.io/api/judge0
JUDGE0_API_KEY=<x_auth_token>

# Tier-0 Bootstrap Override (omit to invoke first-run claim flow; wrap values containing # or $ in double quotes)
ADMIN_MEMBER_ID=""
ADMIN_PIN=""
```

Ensure the target catalog defined in `SQL_DB_NAME` is initialized in PostgreSQL prior to schema synchronization. Wrap any `.env` value containing `#` or `$` in double quotes (`"..."`) so `dotenv` does not truncate it as an inline comment.

### 3. Schema Synchronization

Push the Drizzle relational schema (`users`, `problems`, `submissions`) to the target PostgreSQL instance:

```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```

### 4. Process Boot

Start the integrated development server (`tsx server.ts`):

```bash
npm run dev
```

For compiled production execution (requires Node.js `22.x` native type-stripping):

```bash
npm run build
npm start
```

The process remains active in the foreground; target **`http://localhost:3000`** directly (health probe: `GET /api/health`).

---

## Auth & RBAC Initialization Protocol

1. **Tier-0 Access (`admin`)**:
   - **Pre-provisioned**: Set `ADMIN_MEMBER_ID` and `ADMIN_PIN` in `.env` and authenticate under the privileged selector.
   - **Dynamic Claim**: Leave both variables unset to unlock the single-use `POST /api/auth/bootstrap-admin` initializer on first boot.
2. **Tiered Identity Provisioning**:
   - From the Tier-0 console, provision scoped credentials (`role` tiers & scrypt-hashed PINs) individually or in batch manifests, with optional RFC-4180 CSV export.
3. **Session Mechanics**:
   - Stateless `HttpOnly` cookie (`exceed_session`) paired with `Authorization: Bearer` tokens and `X-Requested-With: Exceed` mutation verification.

---

## Module Topology

```text
├── server.ts                  # Express app, RBAC routes, Vite dev / dist static handler
├── index.html                 # SPA document shell
├── vite.config.ts             # Vite + Tailwind v4 bundler configuration
├── .env.example               # Runtime environment variable schema
├── firebase-applet-config.json
└── src/
    ├── App.tsx                # Session hydration & role-gated router
    ├── api/client.ts          # Typed fetch wrapper with custom request headers
    ├── components/            # Tiered UI views, code editor, telemetry & standings modules
    ├── db/                    # pg Pool, Drizzle schema, repository queries & seed payloads
    ├── server/                # scrypt/HMAC auth primitives & Judge0/OnlineCompiler client
    └── utils/                 # Pure normalization, streak, ID synthesis & node:test specs
```

---

## Verification & Diagnostics

- **Unit Test Suite**:
  ```bash
  npx --yes tsx --test src/server/auth.test.ts src/utils/envAdmin.test.ts src/utils/roleSelection.test.ts src/utils/memberId.test.ts src/utils/streak.test.ts src/utils/judge.test.ts
  ```
- **Type Check & Production Bundle**:
  ```bash
  npm run lint && npm run build
  ```
- **Common Faults**:
  - *Windows PowerShell `PSSecurityException` (`npm.ps1` blocked)*: Switch terminal profile to Command Prompt (`cmd`), invoke `npm.cmd`/`npx.cmd`, or execute `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force`.
  - *Connection / Pool Fault on Boot*: Confirm PostgreSQL service availability and `.env` `SQL_*` credentials.
  - *Module / Import Attribute Error*: Verify Node.js `>= 20.19` and execute via `npm run dev` rather than direct file execution.
  - *Port Collision (`EADDRINUSE`)*: Override `PORT` in `.env`.
  - *Upstream `403` / `404` on Evaluation*: Verify `JUDGE0_API_KEY` (`X-Auth-Token`) and `JUDGE0_API_URL=https://api.onlinecompiler.io/api/judge0`.
