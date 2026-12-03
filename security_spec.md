# Firestore Security Specification — Motera 3D

## 1. Data Invariants
1. **Verified Identity Gate**: Every read or write requires an authenticated Firebase user with `request.auth.token.email_verified == true`. Guest Mode performs zero Firestore reads or writes.
2. **Strict PII Isolation**: `/users/{userId}` contains private email and profile details; only the matching authenticated owner (`request.auth.uid == userId`) can `get`, `create`, or `update` their own profile. Listing `/users` is strictly denied.
3. **Booking Ownership & Query Enforcement**: `/bookings/{bookingId}` documents strictly require `userId == request.auth.uid`. Both `get` and `list` evaluate `resource.data.userId == request.auth.uid`, blocking cross-user queries or scraping.
4. **Immutable Core & Terminal Cancellation**: Once a booking is created with `status == 'confirmed'`, the only permitted update transitions `status` from `'confirmed'` to `'cancelled'` (plus server-validated `updatedAt == request.time`). Once `status == 'cancelled'`, all further updates are permanently rejected.
5. **Bounded Payloads & ID Hardening**: Every document ID matches `^[a-zA-Z0-9_\-]+$` with max length 128; every string has explicit min/max length bounds; every array (`seatIds`, `seatLabels`, `seatPrices`, `entryGatePath`) is strictly bounded in size and type-checked.

## 2. The Dirty Dozen Adversarial Payloads
1. **Unauthenticated Booking Create (Guest Bypass)**: `{ "bookingId": "NMS-2026-GUEST", "userId": "anon" }` without `request.auth` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Authenticated token with `email_verified: false` attempting `/bookings` create -> `PERMISSION_DENIED`.
3. **Cross-User Identity Spoofing**: Authenticated User A creating `/bookings/NMS-2026-ABCDE` with `userId: "user-B-uid"` -> `PERMISSION_DENIED`.
4. **Shadow Ghost Field Injection**: Creating `/users/{uid}` or `/bookings/{id}` with extra field `{ "isAdmin": true }` -> `PERMISSION_DENIED` (`hasOnly` rejection).
5. **PII Cross-User Read**: User A attempting `get(/users/user-B-uid)` -> `PERMISSION_DENIED`.
6. **Blanket User List Scraping**: User A attempting `list(/users)` -> `PERMISSION_DENIED`.
7. **Unfiltered Booking List Scraping**: User A querying `collection(db, 'bookings')` without `where('userId', '==', uid)` -> `PERMISSION_DENIED`.
8. **ID Poisoning Attack**: Creating `/bookings/invalid id with spaces and 200 chars...` -> `PERMISSION_DENIED` (`isValidId`).
9. **Array Flood / Seat Limit Bypass**: Creating a booking with 25 entries in `seatIds` (exceeds max 6) -> `PERMISSION_DENIED`.
10. **Price Tampering on Update**: Owner updating `totalPaidInr: 1` on an existing booking -> `PERMISSION_DENIED` (`affectedKeys().hasOnly(['status', 'updatedAt'])`).
11. **Terminal State Re-Opening**: Owner attempting to update a `'cancelled'` booking back to `'confirmed'` -> `PERMISSION_DENIED` (`existing().status == 'confirmed'`).
12. **Client Timestamp Forgery**: Creating or updating a booking with a backdated `createdAt` or `updatedAt != request.time` -> `PERMISSION_DENIED`.
