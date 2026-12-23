# API Documentation — SMIU University Carpool (Humraah)

> **Baseline Version:** v2.3 · **OpenAPI Spec:** [`openapi.yaml`](../../openapi.yaml) · **Base URL:** `http://localhost:3000/api/v1`

## Endpoint Groups

- **Auth (`/auth`)**: `POST /auth/otp/request`, `POST /auth/otp/verify`, `POST /auth/logout`
- **Profile & Verification (`/profile`, `/verification`)**: `GET /profile/me`, `PATCH /profile/me` (includes 18+ confirmation & initial gender lock), `DELETE /profile/me` (BR-15), `POST /verification/card` (JPEG/PNG max 5 MB, EXIF stripped)
- **Places (`/places`)**: `GET /places?q=`, `POST /places/suggestions`
- **Trips (`/trips`)**: `GET /trips` (`1.5 km -> 3 km` fallback), `POST /trips` (max 5 active), `GET /trips/mine`, `GET /trips/:tripId`, `PATCH /trips/:tripId`, `DELETE /trips/:tripId`
- **Seat Requests (`/seat-requests`)**: `POST /seat-requests` (max 5 pending, 140-char note), `GET /seat-requests/bookings`, `POST /seat-requests/:requestId/accept`, `POST /seat-requests/:requestId/reject`, `POST /seat-requests/:requestId/withdraw`
- **Chat (`/conversations`)**: `GET /conversations`, `GET /conversations/:conversationId/messages?afterSeq=`, `POST /conversations/:conversationId/messages`
- **Notifications (`/notifications`)**: `GET /notifications`, `POST /notifications/:notificationId/read`
- **Safety (`/blocks`, `/reports`)**: `GET /blocks`, `POST /blocks`, `DELETE /blocks/:targetUserId`, `POST /reports`
- **Admin (`/admin`)**:
  - `POST /admin/auth/login`
  - `GET /admin/verifications`, `GET /admin/verifications/:verificationId/card`, `POST /admin/verifications/:verificationId/decision`
  - `GET /admin/reports`, `GET /admin/reports/:reportId/evidence`, `POST /admin/reports/:reportId/decision`
  - `POST /admin/users/:userId/moderate`, `POST /admin/trips/:tripId/takedown`
  - `GET /admin/places`, `POST /admin/places`, `PATCH /admin/places/:placeId`, `DELETE /admin/places/:placeId`
  - `GET /admin/places/suggestions`, `POST /admin/places/suggestions/:suggestionId/decision`
  - `GET /admin/settings`, `PATCH /admin/settings`, `GET /admin/stats`, `GET /admin/audit-log`
