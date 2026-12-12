# 4U Education Firestore Security Specification (Two-Zone Backend-Enforced Model)

## 1. Data Zones & Invariants
1. **Zone 1 — Public Catalog Collections (`/universities`, `/programs`, `/blog`, `/faqs`)**:
   - Anyone may read (`allow read: if true`).
   - Nobody may write from client SDKs (`allow write: if false`). Updates happen solely via the Node.js backend (`firebase-admin`) or Firebase Console.
2. **Zone 2 — Private CRM Collections (`/leads`, `/leads/*/activities`, `/leadActivities`, `/users`, `/admins`, `/settings`, `/auditLogs`)**:
   - **Zero client access** (`allow read, write: if false`) regardless of authentication status or custom claims.
   - All reads, queries, counselor scoping (`assignedTo === uid`), lead creation, updates, activities, and audit logging happen exclusively on the Express backend using `firebase-admin` after verifying Firebase ID tokens (`checkRevoked: true`) and Zod schemas.
3. **Default Deny Catch-All**:
   - Any unmatched collection path (`/{document=**}`) denies both reads and writes (`allow read, write: if false`).

## 2. Adversarial Test Matrix (All Blocked Operations Must Return `PERMISSION_DENIED`)
1. `public_read_universities_unauth`: Unauthenticated `get /universities/msu` -> **ALLOW**.
2. `public_write_universities_unauth`: Unauthenticated `create /universities/fake` -> **PERMISSION_DENIED**.
3. `public_write_programs_authed`: Authenticated `update /programs/p1` -> **PERMISSION_DENIED**.
4. `public_write_blog_authed`: Authenticated `delete /blog/post-1` -> **PERMISSION_DENIED**.
5. `public_write_faqs_authed`: Authenticated `create /faqs/faq-1` -> **PERMISSION_DENIED**.
6. `private_lead_read_unauth`: Unauthenticated `get /leads/LD-4U-101` -> **PERMISSION_DENIED**.
7. `private_lead_list_authed_staff`: Client SDK `list /leads` even with `role: 'owner'` claim -> **PERMISSION_DENIED**.
8. `private_lead_create_client`: Client SDK `create /leads/LD-TEST` -> **PERMISSION_DENIED**.
9. `private_lead_activity_write_client`: Client SDK `create /leadActivities/ACT-1` or `/leads/LD-1/activities/ACT-1` -> **PERMISSION_DENIED**.
10. `private_user_read_self`: Authenticated client `get /users/{uid}` -> **PERMISSION_DENIED**.
11. `private_user_role_escalation`: Authenticated client `create /users/{uid}` with `role: 'owner'` -> **PERMISSION_DENIED**.
12. `private_settings_auditlogs_client`: Authenticated client `get /settings/counters` or `create /auditLogs/A-1` -> **PERMISSION_DENIED**.
