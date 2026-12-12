# 4U Education CRM — Free Starter Tier Firestore Security Specification

## 1. Data Invariants & Access Matrix
1. **Default-Deny Safety Net**: Every unmapped path is denied (`match /{document=**} { allow read, write: if false; }`).
2. **Email Verification Mandate**: Every authenticated write and privileged read requires `request.auth.token.email_verified == true`.
3. **Owner Bootstrapping**: `4ueducationbd@gmail.com` (verified) or UID present in `/admins/{uid}` has full Owner CRM control.
4. **Counselor RBAC**: A user is a Counselor ONLY when `/users/{uid}` exists with `role == 'counselor'` and `active == true`. Users can NEVER self-assign `owner` or `counselor` roles.
5. **PII Isolation**: `/users/{uid}` can only be read by `request.auth.uid == uid` or `isOwner()`. Students can only read `/leads/{leadId}` where `resource.data.ownerUid == request.auth.uid`.
6. **Counselor Lead Scoping**: Counselors can list/get/update only leads assigned to them (`assignedTo == request.auth.uid`) or newly unassigned (`assignedTo == 'unassigned'`), and cannot mutate leads already finalized in terminal `'Fly'` status (Owner override allowed).
7. **Master Gate on Subcollections**: `/leads/{leadId}/activities/{activityId}` verifies the parent `/leads/{leadId}` exists via `get()` and checks caller role/assignment against the parent lead.
8. **Immutability**: `auditLogs`, `whatsapp_messages`, and `leads/{id}/activities` cannot be updated after creation. `id`, `ownerUid`, and `created_at` on `leads` are immutable.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Auth email=`4ueducationbd@gmail.com`, `email_verified=false` attempting to read `/leads`.
2. **Student Role Self-Escalation on Create**: Student creating `/users/{uid}` with `role: 'owner'` or `role: 'counselor'`.
3. **Student Role Self-Escalation on Update**: Student updating `/users/{uid}` to change `role` or `active`.
4. **Shadow Field Injection on Lead Create**: Valid lead payload plus ghost key `isApproved: true`.
5. **Cross-Student PII Read**: Student A trying to `get` or `list` Student B's `/leads/{leadId}`.
6. **Counselor Cross-Assignment Read**: Counselor A trying to read a lead assigned to Counselor B (`assignedTo == 'counselor_b'`).
7. **Counselor Terminal State Override**: Counselor trying to mutate a lead whose `lead_status == 'Fly'`.
8. **ID Poisoning Attack**: Writing to `/leads/invalid$$id..123` or 200-char doc ID.
9. **Value Poisoning / Size Overflow**: Setting `notes` to a 10,000-character string or `recommended_universities` with 25 elements.
10. **Immutable Field Tampering**: Updating `created_at` or `ownerUid` on an existing lead.
11. **Orphaned Activity Creation**: Creating `/leads/nonexistent-lead/activities/act-1` where parent lead does not exist.
12. **Audit Log Tampering**: Updating or deleting an existing `/auditLogs/{logId}` document.
