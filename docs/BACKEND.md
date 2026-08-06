# TaskNest — Backend Project Structure (Express + TypeScript + Prisma)

Authoritative layout for the API (`docs/API.md`) on the approved schema (`docs/DATABASE.md`). This is the **build target**, not yet implemented.

---

## 1. Workspace shape (pnpm monorepo)

```
tasknest/
├── apps/
│   ├── api/                  ← this document (the backend)
│   └── mobile/               ← future (Expo), added in Phase 2
├── packages/
│   └── shared/               ← Zod DTOs + TS types + enum constants, used by api & mobile
├── docs/
├── package.json              (pnpm workspace root)
├── pnpm-workspace.yaml
├── .github/workflows/        (lint, test, migrate, deploy)
└── docker-compose.yml        (postgres dev; prod compose in deploy/)
```

`@tasknest/shared` holds **only** contract artifacts (DTO schemas, enums, API error codes) so the mobile app and API can never drift. The API imports it; runtime HTTP types get exported back for `shared` consumers via generated types.

---

## 2. Backend root

```
apps/api/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   ├── seeds/
│   │   ├── seed.ts
│   │   └── seed.admin.ts
│   └── studio.sh
├── src/
│   ├── config.ts               → app config (env validation, constants)
│   ├── app.ts                  → Express app assembly: middleware, routes, error handler
│   ├── server.ts               → bootstrap: config, prisma connect, listener + graceful shutdown
│   ├── routes.ts               → v1 router: mounts every module router
│   ├── modules/                → FEATURE-FIRST code (business composition root)
│   ├── shared/                 → cross-cutting framework glue
│   ├── workers/                → standalone processes (reminders, fan-out)
│   ├── types/
│   │   └── express.d.ts        → Request augmentation (req.user, req.idempotencyKey)
│   └── utils.ts?               → (not used — utils live in shared/utils)
├── tests/
│   ├── unit/                   → mirrors src/modules one-to-one
│   ├── integration/            → boots app against a test database
│   ├── fixtures/
│   └── helpers/
│       ├── testClient.ts
│       └── db.setup.ts
├── scripts/
│   ├── dev.sh
│   └── migrate-deploy.sh
├── .env.example
├── .eslintrc.cjs / .prettierrc / tsconfig.json
├── Dockerfile
└── package.json
```

---

## 3. `src` — folder responsibility reference

### `src/config/`
Synchronous load of validated environment (`zod-validated env.ts`). Exports a single frozen `config` object (database URL, JWT secrets+TTLs, cloudinary, FCM, rate limits, upload limits). Centralize default enums (priority arrays, etc.) so modules reuse constants; no magic strings outside `config/constants.ts`.

### `src/app.ts`
The composition root. Order matters:
1. `helmet`, `cors`, `express.json({ limit })`, `express.urlencoded`
2. request logging (pino http)
3. global `rateLimiter`
4. `routes.ts` (mounts `/api/v1`)
5. `404 catch-all` → `errorHandler`

Nothing else lives here. No business rules in `app.ts`.

### `src/routes.ts`
One `Router` per module; registers them under `/api/v1/*` (versioning). Each module owns the **auth + role** middleware defaults applied at the router level (see §7). Route file list mirrors `/modules`.

### `src/server.ts`
`process.env.NODE_ENV` guard, `createApp()`, connect Prisma, `app.listen`, then subscribes to `SIGTERM/SIGINT` for graceful shutdown (close HTTP server → close Prisma → drain queues). It **never** imports business modules directly.

---

## 4. `src/modules/` (feature-first core)

Each feature is a self-contained module with its own catalog, repository, service, router and DTOs. One folder = one aggregate (DDD-lite).

```
src/modules/
├── auth/                  → login / refresh / logout / change-password
│   ├── auth.controller.ts
│   ├── auth.service.ts
│   ├── auth.repository.ts
│   ├── auth.routes.ts
│   ├── auth.schemas.ts
│   ├── auth.types.ts
│   └── auth.middleware.ts   → attach user to req via JWT (used by global router)
├── users/                 # admin user mgmt + /me profile (+ password reset + status)
│   ├── users.controller.ts ├── users.service.ts ├── users.repository.ts
│   ├── users.routes.ts ├── users.schemas.ts ├── users.types.ts
├── students/              # create students, bulk CSV import, enrollment creation
│   ├── students.controller/.service/.repository/.routes/.schemas/.types
├── teachers/              # create teachers + teacher-subjects link (create)
├── academic/              # academic sessions
│   ├── sessions.controller/.service/.repository/.routes/.schemas/.types
├── programs/              # departments+programs CRUD (admin)
├── semesters/
├── divisions/
├── subjects/
├── teacher-subjects/      # subject↔teacher assignments (admin / read used in teacher lists)
├── enrollments/           # student↔program/semester/division/session scope
├── tasks/
│   ├── tasks.controller.ts
│   ├── tasks.service.ts
│   ├── tasks.repository.ts
│   ├── tasks.routes.ts
│   ├── tasks.schemas.ts
│   ├── tasks.types.ts
│   ├── tasks.scope.ts        # the in-scope query builder (student view / teacher view)
│   ├── attachments.service.ts / attachments.repository.ts / attachments.routes.ts (nested)
│   └── tasks.jobs.ts         ← fan-out hook (calls shared/queues.notifier)
├── announcements/
├── notifications/         # read feed + mark-read; fan-out insert queue
├── devices/               # FCM device registration, unregister
└── analytics/             # admin metrics
```

### Module internals — responsibilities (one line each)

| File | Responsibility |
|---|---|
| `*.routes.ts` | Router for this feature; applies `auth` + `requireRole` for its routes |
| `*.controller.ts` | **Thin**. Parse validated data, call the service, map result to HTTP shape. No logic. |
| `*.service.ts` | **All business rules**: ownership/scope guards, transactions, notification triggers, fan-out calls. Pure, testable. |
| `*.repository.ts` | **Only Prisma.** Concrete, result-shaped to the service's need; no interfaces (project ADR, overkill at this size), no DTO mapping. |
| `*.schemas.ts` | Zod schemas for that resource (body + query + params), shared ↔ `shared` package. |
| `*.types.ts` | Service/domain interfaces + response types. |
| `*.scope.ts` (where needed: tasks) | The core reachability query builder reused by list/detail/calendar. |
| `*.jobs.ts` | Queue-adjacent side effect wiring (task → add to `notifications`/`notifier`). |
| `*.middleware.ts` | Only for module-specific middleware (e.g., auth JWT attach); global ones live in `shared/middleware`. |

### Cross-module dependency rule

- Services may import **other modules' services/repositories** (e.g., `tasks.service` imports `notifications.service.notifyScope`, `enrollments.service.scopeOf`), but not the reverse.
- **No controller→controller** imports.
- All cross-module calls go through DI-injected module services at composition time (simple manual construction in `routes.ts`).

---

## 5. `src/shared/` — cross-cutting glue

```
src/shared/
├── middleware/
│   ├── authenticate.ts      → JWT check → req.user (Role + status + password-change guard)
│   ├── requireRole.ts       → coarse role/ownership gate (given a list of Roles)
│   ├── validate.ts          → Zod validation (controller addresses schemas)
│   ├── paginate.ts          → parse/validate + attach pagination meta to req
│   ├── idempotency.ts       → read `Idempotency-Key`, short TTL cache (optional)
│   ├── rateLimiter.ts       → per-IP + per-email login limits (from config)
│   ├── errorHandler.ts      → maps ApiError codes → HTTP + shape
│   └── notFound.ts
├── utils/
│   ├── apiError.ts          → class for edge cases (statusCode, code, errors[])
│   ├── apiResponse.ts       → `{ success, message, data }` / list envelope w/ pagination
│   ├── asyncHandler.ts      → async route wrapper (never leak unhandled rejections)
│   ├── password.ts          → argon2 hash/verify
│   ├── jwt.ts               → sign/verify access & refresh (uses config)
│   ├── pagination.ts        → page/limit normalization + offsets
│   └── csv.ts               → CSV parse for the bulk import module
│   └── logger.ts            → pino (dev stdio / prod json + stack driver under env)
├── prisma/
│   ├── client.ts            → PrismaClient singleton; soft-delete middleware; query log
│   └── extensions.ts        → current-session partial-index helpers, scope helpers
├── queues/
│   └── notifier.ts          → the notification fan-out executor (inserts + FCM send)
├── jobs/
│   ├── reminderScheduler.ts → hourly, T-3d/T-1d/T due-today, single-instance lock
│   └── index.ts             → schedules jobs; exits cleanly
├── storage/
│   └── cloudinary.ts        → upload/delete fill meat (upload.task)
├── fcm/
│   └── fcm.ts               → thin FCM topic/multirecipient client
└── constants/
    ├── enums.ts             → enum maps + label lists (from shared)
    └── limits.ts            → file/upload/pagination caps
```

### Why these files
- `middleware/authenticate` is the only place JWT becomes `req.user`; schemas validate identity + status + first-login enforce → one place to fix.
- `queues/notifier` decouples the publish path from FCM: task service enqueues to `notifier.process(taskId)` which batches recipients and fires pushes. Runs in-process in dev, separate worker in prod.
- `jobs/` intend separate process so it never blocks the API container; DB lock prevents double reminder.

---

## 6. `src/workers/` (separate processes)

```
src/
├── workers/
│   ├── notifier.worker.ts   # process that drains the queue (FCM topics + rows), pull-based
│   └── scheduler.worker.ts  # process running reminderScheduler + orphan cloudinary cleanup
```

Both are `init → attach handlers → graceful shutdown` binaries. Deployed separately from the API container when scale demands; in dev they run via `pnpm run worker`.

---

## 7. Request flow (reads in one pass)

```
HTTP request
   →
server.ts → app.ts (helmet→cors→json→rateLimit)
 → routes.ts (/api/v1/* mount)
   → <module>.routes.ts (auth ⇒ requireRole)
     → validate middleware (Zod body/query/params)
       → <module>.controller       [parse + call service]
         → <module>.service        [business rules, transactions]
           → <module>.repository   [Prisma queries]
           → prisma
 → response envelope, errorHandler (ApiError → proper status)
```

---

## 8. Conventions enforced by tooling

- Folder names `kebab-case`; files `${feature}.${kind}.ts` (e.g. `tasks.service.ts`).
- Controllers ≤ ~20 lines; services are the heavy file; repositories expose a flat result shape, never raw `Prisma` objects leaking to HTTP.
- Scheduled exceptions (Zod schemas, types enums) live in `shared`.
- All module-wide logic is guarded by middleware (`auth`, `requireRole`, `validate`); no raw Prisma in controllers.
- Test layout `tests/unit/…` mirrors modules; integration hits real Postgres via `prisma` migrate + `supertest`.
- `tsconfig` strict; `noUnusedLocals`; `import/order` lint rule keeps imports grouped (module → shared → utils).

---

## 9. Interaction map — who calls whom

```
controller → service ▶─ repository ─▶ Prisma
                   │
                └▶ other service (notifications, enrollments)
                   │
                └▶ queues/notifier, storage/cloudinary, fcm/fcm

service ─▶ guard: authenticate (JWT+role)  ─▶ requireRole + scope (in service, not middleware)
```
All cross-feature calls happen **at service level**, keeping the HTTP layer 100% protocol-only.