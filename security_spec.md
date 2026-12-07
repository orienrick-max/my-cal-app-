# Security Specification — CalRing Pro Firestore Rules

## 1. Data Invariants
1. **Strict Owner-Only PII Isolation**: A `UserProfile` at `/users/{userId}` contains `email` and personal health metrics. Only the authenticated, email-verified user with `request.auth.uid == userId` may `get`, `create`, `update`, or `delete` their own document. Blanket `list` on `/users` is forbidden.
2. **Master Gate Relational Integrity**: Every `DailyLog` (`/users/{userId}/days/{dayId}`) and `WeightLog` (`/users/{userId}/weights/{weightId}`) belongs strictly to an existing parent `/users/{userId}` document whose `uid == request.auth.uid`.
3. **Immutable Identity & Timestamps**: `uid`, `createdAt`, `isoDate`/`iso` are strictly immutable after creation. `createdAt` must equal `request.time` on `create`, and `updatedAt` must equal `request.time` on `create` and `update`.
4. **Strict Key Allowlisting & Bounded Payloads**: No shadow fields allowed (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update). Every string enforces `.size()` limits, every numeric field enforces domain bounds (`targetCalories` 1500–4500, `kg` 30–250, `mealsPerDayTarget` 2–8), and arrays are strictly bounded (`mealTemplate <= 12`, `meals <= 30`).
5. **Path Variable Hardening**: `userId` must satisfy `isValidId()`, and `dayId` / `weightId` must satisfy `isValidIsoDate()` (`^[0-9]{4}-[0-9]{2}-[0-9]{2}$`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-User PII Read**: User B attempts `get(/users/userA)` -> DENIED (owner-only gate).
2. **User Directory Enumeration**: Any user attempts `list(/users)` -> DENIED (`allow list: if false`).
3. **Unverified Email Write**: User with `email_verified: false` attempts to create `/users/{uid}` -> DENIED.
4. **Identity Spoofing on Create**: User A attempts to create `/users/userA/days/2026-12-07` with `uid: "userB"` -> DENIED.
5. **Shadow / Ghost Field Injection**: User A adds `"isAdmin": true` or `"proTier": true` to `/users/userA` -> DENIED (`hasOnly` / `affectedKeys().hasOnly`).
6. **Immutable Field Tampering**: User A attempts to alter `createdAt` or `uid` during update -> DENIED.
7. **Forged Client Timestamp**: User A sends a backdated `updatedAt` instead of `serverTimestamp()` (`request.time`) -> DENIED.
8. **Orphaned Subcollection Record**: User A creates `/users/userA/days/2026-12-07` when parent `/users/userA` does not exist -> DENIED (Master Gate `exists()`).
9. **Path ID Poisoning**: User A writes to `/users/userA/days/invalid-id-123456789` (not `YYYY-MM-DD`) -> DENIED.
10. **Denial-of-Wallet Oversized String**: User A sets `displayName` to a 500-char string -> DENIED (`size() <= 80`).
11. **Unbounded Array Flood**: User A writes 50 items into `meals` array -> DENIED (`size() <= 30`).
12. **Out-of-Range Value Poisoning**: User A updates `targetCalories` to `999999` or `"high"` -> DENIED (`is number && >= 1500 && <= 4500`).
