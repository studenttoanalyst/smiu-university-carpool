# Screens, behaviour and assets
Image names match `design/screens/`. Drawables are in `res/drawable-nodpi` or `res/drawable`.

| Screen | Behaviour and states | Assets |
|---|---|---|
| 01 splash | System splash, then route by sign-in state | ic_splash, wordmark_en_light |
| 02 onboarding | First launch only | art_smiu_arches |
| 03 sign_in | Validate email; disable button while sending | wordmark_en_light |
| 04 otp | 6 digits, valid 5 minutes, single use; show wrong and expired errors inline | |
| 05 profile_setup | Gender is required for women-only access | |
| 06-08 verification | Upload, pending, rejected with reason. Approval shows the Verified badge | art_empty_verification_*, ic_verified_badge |
| 09 home | Next ride, or art_empty_no_rides if none | avatars |
| 10 find_results | Radius 1.5 km; expand to 3 km with the notice shown | |
| 11 no_rides | Nothing within 3 km | art_empty_no_rides |
| 12 request_seat | One seat; note up to 140 characters; handle "ride just filled" | |
| 13 post_ride | Curated stops (373), up to 3 via stops, weekly days. Women-only only for verified female accounts | |
| 14-15 requests | Accept or decline; never exceed seat count | art_empty_no_requests |
| 16-18 chat | Exists only after the driver accepts | art_empty_no_messages |
| 19 report_block | Report keeps attached messages; confirm before blocking | |
| 20 profile | Links to rides, requests, blocked users, sign out | |
| 21 offline | Any screen without a connection | art_empty_offline |

Avatars: `avatar_terracotta`, `avatar_sage`, `avatar_pine` are sample portraits. For real users with no photo show their initials in a sage circle; never assign a portrait by gender.

Accents (`accent_*`) and `texture_paper` are optional decoration: at most one accent per screen.

Admin panel (web): verification, reports, moderation, places, audit log. Same palette and fonts; see `design/admin/`.

No screen shows fares or payments.
