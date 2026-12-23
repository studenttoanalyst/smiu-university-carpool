# Specifications — SMIU University Carpool (Humraah)

> **Baseline Version:** v2.3 (Unified across Requirements Baseline, Roadmap, ADR-01 to ADR-15, and Design Guide)

## Architecture & Domain Specs

- **System Specification:** [`backend_specification.md`](../../backend_specification.md)
- **API Contract:** [`openapi.yaml`](../../openapi.yaml) & `packages/contract/`
- **Design Tokens & Handoff:** `packages/design-tokens/` & `humraah-design-handoff/`
- **Architecture Diagrams:** [`docs/diagrams/architecture-and-activity.md`](../diagrams/architecture-and-activity.md)

## Key Architectural Decisions (ADR-01 to ADR-15)

- `ADR-01`: Modular monolith (1 NestJS 12 API + 1 PostgreSQL 16 database).
- `ADR-02`: 7 domain modules + `packages/platform`; module boundaries enforced by `dependency-cruiser` (`pnpm check:boundaries`).
- `ADR-03`: Central `visibilityScope(viewer)`; hidden/blocked/women-only resources return identical `404 Not Found`.
- `ADR-04`: Atomic seat reservation (`0 <= seats_taken <= seats_offered`), `SeatRequest` -> `Trip` lock order, single `endRequest` release funnel.
- `ADR-06` / `ADR-07`: Consecutive per-conversation `sequence_number` + `client_message_id` idempotent deduplication + 2s polling fallback.
- `ADR-08`: Server-side hashed opaque sessions (`expo-secure-store` on mobile, `HttpOnly SameSite=Strict` cookie on admin web).
- `ADR-09`: Transactional Unit of Work + in-transaction/post-commit `EventBus` + `audit_entry` persistence.
- `ADR-10` / `ADR-11`: SMTP/Gmail OTP sender (`ConsoleOtpSender` dev fallback); private disk card storage with `sharp` EXIF stripping.
- `ADR-12` / `ADR-15`: `TripSegment` bounding-box pre-filter + `matchRoute` (`1.5 km -> 3 km` fallback); 373 curated Karachi places (`places_fixed.csv`, `lon -> lng`).
- `ADR-14`: 7 scheduled retention/expiry/integrity jobs via `ScheduledJobRunner`.
