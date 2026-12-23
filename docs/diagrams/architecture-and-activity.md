# Humraah Architecture & Activity Diagrams (Baseline v2.3)

## 1. C4 Level 2 — Container Diagram

```mermaid
flowchart TB
    student["SMIU Student (Android / Expo App)"]
    admin["SMIU Student Affairs Admin (Web Browser)"]

    subgraph monorepo["Humraah Modular Monolith System"]
        mobile["Expo React Native App\n(apps/mobile)\nexpo-secure-store, @smiu/design-tokens"]
        adminweb["React + Vite Admin Panel\n(apps/admin)\nHttpOnly Cookie Auth, @smiu/design-tokens"]
        api["NestJS 12 Modular-Monolith API\n(apps/api)\n7 Domain Modules + ScheduledJobRunner"]
        db[("PostgreSQL 16\n23 Tables, 8 CHECK Constraints\nDrizzle ORM + Unit of Work")]
        storage[("Private Disk Storage\n(.private-storage/cards)\nsharp EXIF-stripped IDs")]
        smtp["Gmail / SMTP Relay\n(Nodemailer OtpSender)"]
    end

    student --> mobile
    admin --> adminweb
    mobile -- "HTTPS + Bearer Token (/api/v1)" --> api
    adminweb -- "HTTPS + SameSite=Strict Cookie (/api/v1/admin)" --> api
    api -- "Drizzle SQL Transactions" --> db
    api -- "Private Read/Write/Delete" --> storage
    api -- "6-digit OTP" --> smtp
```

## 2. D-10 Activity Diagram A — Atomic Seat Request & Acceptance (BR-04 / ADR-04)

```mermaid
flowchart TD
    start([Rider taps Request Seat]) --> noteCheck["Validate note <= 140 chars (FR-14)"]
    noteCheck --> capCheck{"Pending requests < 5? (BR-02)"}
    capCheck -- No --> errCap([409 Conflict: Max 5 pending requests])
    capCheck -- Yes --> visCheck{"Driver/Trip visible in visibilityScope?"}
    visCheck -- No --> err404([404 Not Found: ADR-03])
    visCheck -- Yes --> insertReq["Insert SeatRequest (status = pending)"]
    insertReq --> driverAction([Driver taps Accept])
    driverAction --> txStart["Begin PostgreSQL Transaction (UoW)"]
    txStart --> lockReq["SELECT SeatRequest FOR UPDATE (Lock Order 1)"]
    lockReq --> condReq["UPDATE SeatRequest SET status = accepted WHERE status = pending"]
    condReq --> reqOk{"1 row updated?"}
    reqOk -- No --> rollback([Rollback Transaction -> 409 Conflict])
    reqOk -- Yes --> reserveSeat["UPDATE Trip SET seats_taken = seats_taken + 1\nWHERE status = active AND seats_taken < seats_offered (Lock Order 2)"]
    reserveSeat --> seatOk{"1 row updated?"}
    seatOk -- No --> rollback
    seatOk -- Yes --> pubEvent["Publish SeatAccepted (in-tx) -> Create Conversation + Notification"]
    pubEvent --> commit([Commit Transaction -> 200 OK])
```

## 3. D-10 Activity Diagram B — Student Card Verification & Privacy Lifecycle (ADR-11)

```mermaid
flowchart TD
    upload([Student selects JPEG/PNG <= 5 MB]) --> validate["Validate MIME type & byte size"]
    validate -- Invalid --> err400([400 Bad Request])
    validate -- Valid --> strip["Re-encode via sharp (strip EXIF/GPS metadata)"]
    strip --> savePrivate["Save under random UUID in private disk folder"]
    savePrivate --> insertVr["Insert VerificationRequest (status = pending)"]
    insertVr --> adminView([Admin opens Verification Queue])
    adminView --> auditView["Append AuditEntry (verification.card.view)"]
    auditView --> stream["Stream image with Cache-Control: no-store"]
    stream --> decide([Admin submits Approve / Reject])
    decide --> txDecide["Update VerificationRequest + Append AuditEntry"]
    txDecide --> deleteFile["Delete private card file immediately"]
    deleteFile --> done([Done])
```
