# `BACKEND_SPEC.md` — SMIU University Carpool

> **Status:** Finalized Baseline v2.3 (Derived from Project Brief, ADR-01 to ADR-15, and Architecture & Design Roadmap)  
> **Target Stack:** Node.js (LTS), strict TypeScript, NestJS 12, PostgreSQL 16 (Docker Compose), Drizzle ORM, Zod

---

## 1. Architecture & Monorepo Setup (ADR-01, ADR-02, ADR-13)

* **Architecture Style:** Modular Monolith — 1 deployable backend API and 1 relational PostgreSQL database.
* **Monorepo Layout (`pnpm` workspaces):**
  * `apps/api` — NestJS backend (7 domain modules)
  * `apps/mobile` — React Native (Expo) Android app
  * `apps/admin` — React + Vite + Tailwind + shadcn/ui static web admin panel (served by backend on the same origin)
  * `packages/contract` — Shared Zod schemas, generated OpenAPI spec, and typed API clients
  * `packages/design-tokens` — Shared colours, spacing, and typography tokens
  * `packages/platform` — Thin shared library (unit of work, in-process event bus, settings, audit log, scheduler)
* **Quality & Boundary Guards (Enforced in Build/CI):**
  * `dependency-cruiser` fails the build on any forbidden cross-module import or circular dependency.
  * Each database table belongs to **exactly one module** — no cross-module SQL joins.
  * **Vitest** for unit/integration tests and coverage; **k6** for load tests (`Q-01` to `Q-04`).
  * Real PostgreSQL is used in tests so concurrency/race tests are genuine.

---

## 2. Module Map & Table Ownership (ADR-02)

| Module | Owns Tables | Public Service Operations | May Call |
| :--- | :--- | :--- | :--- |
| **Platform** (shared lib) | `Setting`, `AuditEntry` | `publish`, `subscribe`, `readSetting`, `appendAudit`, `runScheduledJobs`, `unitOfWork` | Nothing |
| **Identity & Access** | `User`, `Profile`, `Session`, `OtpChallenge`, `TermsAcceptance`, `VerificationRequest`, `Block`, `BannedEmailHash` | `requestOtp`, `verifyOtp`, `submitCard`, `block`, `visibilityScope`, `canSee`, `canRequest`, `canChat`, `suspend`, `ban` | Platform |
| **Places** | `Place`, `PlaceSuggestion` | `findPlaces`, `nearestPlaces`, `placeById`, `matchRoute`, `suggestPlace` | Platform |
| **Trips** | `Trip`, `TripStop`, `TripSegment`, `TripDay` | `post`, `edit`, `pause`, `remove`, `search`, `reserveSeat`, `releaseSeat` | Places, Identity & Access, Platform |
| **Seat Requests** | `SeatRequest` | `request`, `accept`, `reject`, `withdraw`, `remove` | Trips, Identity & Access, Platform |
| **Notifications** | `Notification` | `list`, `markRead`, `unreadCount` | Platform |
| **Chat** | `Conversation`, `Message` | `send`, `messagesAfter`, `evidenceSnapshot`, `purgeExpired` | Identity & Access, Platform |
| **Safety & Admin** | `Report`, `ReportEvidence`, `ModerationAction` | `fileReport`, `review`, `moderate`, `takedownTrip`, `approveCard` | Identity & Access, Trips, Places, Chat, Platform |

---

## 3. Core Rules & Constraints (Non-Negotiable)

### A. Visibility & Privacy (ADR-03)
* **One Central Policy:** `Identity & Access` computes `visibilityScope(viewer)` once per request as plain data (viewer ID, blocked user IDs in either direction, whether women-only content is allowed).
* **No Unscoped Reads:** Public read/list/count operations must accept a `scope` parameter. Counts and totals come from the exact same filtered query as the list.
* **Hidden Means Not Found:** Paused trips, women-only trips (for ineligible users), blocked pairs, and suspended/banned owners return the **exact same "not found" response** as a missing ID. Never return `403 Forbidden` for hidden items. Use random IDs.
* **No Contact/Token Leaks:** Errors, logs, and notifications never reveal hidden objects, personal contact details, or session tokens.
* **Admin Scope:** Separate admin scope in `Safety & Admin`; every admin read/action appends to `AuditEntry`.

### B. Seat Limit Under Concurrency (ADR-04)
* **Counter Owner:** `Trips` owns `seats_offered` and `seats_taken` and exposes `reserveSeat` and `releaseSeat`.
* **Atomic Conditional Update:** `reserveSeat` increments `seats_taken` **only** where `seats_taken < seats_offered` and the trip is active (`1 row changed` = success; `0 rows` = refused).
* **Two-Step Accept (One Transaction):** In `Seat Requests`, update the request to `Accepted` only if still `Pending`, then call `reserveSeat`. If either updates `0` rows, roll back the entire transaction.
* **Database Constraint:** `CHECK (0 <= seats_taken AND seats_taken <= seats_offered)`.
* **Lock Order:** Always lock the `SeatRequest` row first, then the `Trip` row (for both accept and release).
* **Single Release Funnel:** Every seat release path goes through one internal `endRequest` operation that updates the request and calls `releaseSeat` in the same transaction.
* **Idempotency:** Accepting an already accepted request changes nothing.

### C. Lifecycles in Code (ADR-05)
* Each lifecycle uses one **transition table** (data structure: `current_state`, `event`, `new_state`, `guard`) owned by its module.
* No heavy State pattern classes and no loose boolean flags. Any unlisted transition is rejected with a clear error.

### D. Chat Delivery, Ordering & Retries (ADR-06, ADR-07)
* **Hybrid Delivery:**
  * Ordinary HTTP for sending messages, fetching history, and catch-up (`messagesAfter`).
  * WebSocket carries server-to-client hints only (new message, unread count) with a 25-second heartbeat.
  * If WebSocket is down, the mobile app polls catch-up every 2 seconds while a chat is open.
* **Ordering & Deduplication:**
  * `sequence_number`: consecutive integer per conversation, incremented inside the insert transaction.
  * `client_message_id`: client-generated random UUID with a unique constraint on `(conversation_id, sender_id, client_message_id)`. Retries return the original message.
* **Limits:** Max 1,000 characters per message; read-only chats reject sends inside the DB transaction.

### E. Sessions & Revocation (ADR-08)
* **Server-Side Sessions:** Generate a 256-bit random token, store only its hash, return raw token once.
* **Verification:** Look up token hash + user status on every request (no stale caching).
* **Revocation:** Sign-out deletes that session. Suspend/ban deletes **all** of the user's sessions inside the same transaction and closes open WebSockets immediately.
* **Lifetimes & Transport:**
  * Mobile: 30 days after last use, sent via `Authorization: Bearer <token>` (stored in secure storage).
  * Admin Web: 8 hours after last use, sent via `HttpOnly`, `SameSite=Strict` cookie (`Secure` off only in local HTTP demo).

### F. Cross-Module Events & Unit of Work (ADR-09)
* **One Unit of Work per Request:** Owned by `Platform`; modules never commit transactions independently.
* **In-Transaction Events (All-or-Nothing):**
  * `UserBlocked` → `Seat Requests`, `Chat`
  * `AccountSuspended`, `AccountBanned`, `AccountReinstated` → `Trips`, `Seat Requests`, `Chat`
  * `VerificationRevoked` → `Trips`
  * `TripChanged`, `TripPaused`, `TripRemoved` → `Seat Requests`
  * `SeatAccepted`, `SeatEnded` → `Chat`
* **In-Transaction Listener Rules:** Touch only own module's tables; zero network/email/push calls; must be idempotent and order-independent.
* **Post-Commit Events (Best-Effort):** Notifications, WebSocket hints, closing sockets.
* **Safety:** Events carry IDs only; max recursion depth = **5**.

### G. OTP Delivery, Card Images, Trip Search & Places (ADR-10, ADR-11, ADR-12, ADR-15)
* **OTP (`OtpSender` adapter):**
  * Implementations: `GmailSender`, `ConsoleSender` (dev/demo fallback), `FakeSender` (tests).
  * Rules: 6 digits, stored hashed, 5-min validity, single-use, new code cancels old, 5 attempts & 3 codes/hour enforced via atomic DB updates. Identical response whether email exists or not.
* **Card Images (`FileStore` adapter):**
  * Private local folder outside any publicly served path, random filenames, no public links.
  * JPEG/PNG up to 5 MB; re-saved on upload (`sharp`) to strip metadata (e.g., GPS).
  * Admin views image through an authenticated endpoint that logs to `AuditEntry`; file is deleted immediately after admin decision.
* **Seat-Request & Trip Caps (FR-07 / BR-02 / FR-14):** Maximum 5 active trips per driver, maximum 5 pending seat requests per rider, and maximum 140 characters per seat-request note.
* **Email Normalization & Profile Rules (BR-14 / FR-03 / FR-05 / FR-21):** Gmail dot and `+suffix` normalization before lookup/ban hashing; Terms + 18+ confirmation required and gender locked after initial setup; in-app account deletion (`DELETE /profile/me`) and unblock (`DELETE /blocks/:targetUserId`).
* **Trip Search (`TripSegment`):**
  * One row per route leg (max 4 per trip) with bounding box padded by max radius (`3 km`).
  * Step 1: DB pre-filter (status, day, time, vehicle, gender, verified, `visibilityScope`, leg box).
  * Step 2: `matchRoute` exact distance/direction check in `Places`.
  * Step 3: Rank and paginate (`1.5 km` primary radius, falling back to `3 km` with an on-screen notice when expanded).
* **Places (`LocationProvider` adapter):**
  * Loads the 373 curated places into memory at startup; refreshes on admin edit.
  * Case/punctuation/hyphen/space-insensitive alias matching.

---

## 4. Scheduled Jobs (ADR-14)

`Platform` runs one in-process timer using an injectable clock interface and invokes each module's idempotent cleanup method:

| Job | Owning Module | Rule |
| :--- | :--- | :--- |
| Expire pending requests | Seat Requests | After 72 hours |
| Purge old chats | Chat | 90 days after last message |
| Purge report evidence | Safety & Admin | 90 days after report closes |
| Sweep leftover card images | Identity & Access | Any file with no pending request |
| Remove used/expired OTP codes | Identity & Access | After expiry |
| Auto-pause stale trips | Trips | Owner inactive 30 days |
| Seat drift check | Seat Requests | Reports mismatch (`seats_taken` vs accepted count) without silently fixing |

---

## 5. Verification & Gate Checks (Core Tests)

* **Release Gate:** One-command PostgreSQL + API startup, forbidden import fails `dependency-cruiser`, CI smoke test passes, and two Android phones hit the laptop API + WebSocket over hotspot.
* **Q-01 Seat Race:** 10 parallel accepts on 2 free seats across 100 runs → exactly 2 succeed, 8 fail, drift check passes.
* **Q-03 Search Speed:** 10,000 seeded active trips (including ~30% cross-city) → p95 < 500 ms.
* **Q-04 Chat Delivery:** 50 connections → p95 < 2 s; duplicate UUID retries leave 1 message (`AS-06`).
* **Q-05 Boundaries:** Zero circular dependencies, zero cross-module table imports.
* **Q-06 Privacy:** Viewer-by-action matrix confirms hidden = "not found" across list, count, detail, and request; no leaked contact info, card URLs, or tokens.