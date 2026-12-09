# 4U Education Firestore Security Specification

## 1. Data Invariants
1. Every document in `/users/{userId}` belongs to `userId == request.auth.uid`, must have `uid == request.auth.uid`, and can never self-assign elevated roles (`role == 'student'` only).
2. Every document in `/leads/{leadId}` must belong to a verified authenticated owner (`ownerUid == request.auth.uid`), must start at `lead_stage == 'New Application'` and `lead_status == 'Ongoing process'` on creation, and can only advance stages or transition to `'Fly'` / `'Lost'` via an authenticated admin (`4ueducationbd@gmail.com` with `email_verified == true` or `/admins/{uid}`).
3. Once a lead reaches terminal `lead_status == 'Fly'`, non-admin owners cannot mutate it.
4. `createdAt` is strictly validated against `request.time` on creation and immutable on update; `updatedAt` must always equal `request.time`.
5. No user can list or read another user's `/users/{userId}` or `/leads/{leadId}` PII unless they are a verified admin.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Lead Read**: `get /leads/LD-101` with `auth == null` -> DENIED.
2. **Cross-User Lead List Scrape**: `list /leads` without `where('ownerUid', '==', uid)` by a regular student -> DENIED.
3. **Role Self-Escalation on User Create**: `create /users/uid1` with `role: 'admin'` -> DENIED.
4. **Ghost / Shadow Field Injection**: `create /leads/LD-1` with extra `isVerified: true` -> DENIED (`hasOnly` rejects).
5. **Identity Spoofing on Lead Create**: `create /leads/LD-1` with `ownerUid: 'other_user'` -> DENIED.
6. **Stage Shortcutting on Create**: `create /leads/LD-1` with `lead_stage: 'Fly to MY'` -> DENIED.
7. **Status Shortcutting by Student on Update**: `update /leads/LD-1` changing `lead_status: 'Fly'` as student -> DENIED.
8. **Unverified Email Spoofing Admin**: `update /leads/LD-1` with `token.email == '4ueducationbd@gmail.com'` and `email_verified: false` -> DENIED.
9. **Resource Poisoning via Oversized ID**: `create /leads/${'a'.repeat(300)}` -> DENIED (`isValidId` rejects > 128 chars).
10. **String Size Overflow**: `create /leads/LD-1` with `full_name` of 500 chars -> DENIED.
11. **Terminal State Tampering**: `update /leads/LD-1` where `existing().lead_status == 'Fly'` as non-admin student -> DENIED.
12. **Client Timestamp Forgery**: `create /leads/LD-1` with backdated `createdAt` (`!= request.time`) -> DENIED.
