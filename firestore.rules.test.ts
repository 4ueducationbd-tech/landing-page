// Dirty Dozen Security Rule Audit Specification for 4U Education
// Every test case below documents a payload that MUST evaluate to PERMISSION_DENIED under firestore.rules.

export const DIRTY_DOZEN_PAYLOADS = [
  { name: '01_unauthenticated_lead_read', operation: 'get', path: '/leads/LD-4U-101', auth: null, expected: 'PERMISSION_DENIED' },
  { name: '02_cross_user_lead_list_scrape', operation: 'list', path: '/leads', auth: { uid: 'student-a', email_verified: true }, queryFilter: 'none', expected: 'PERMISSION_DENIED' },
  { name: '03_role_self_escalation', operation: 'create', path: '/users/student-a', auth: { uid: 'student-a', email_verified: true }, data: { uid: 'student-a', role: 'admin' }, expected: 'PERMISSION_DENIED' },
  { name: '04_shadow_field_injection', operation: 'create', path: '/leads/LD-TEST-1', auth: { uid: 'student-a', email_verified: true }, data: { id: 'LD-TEST-1', ownerUid: 'student-a', isVerified: true }, expected: 'PERMISSION_DENIED' },
  { name: '05_identity_spoofing_lead_create', operation: 'create', path: '/leads/LD-TEST-2', auth: { uid: 'student-a', email_verified: true }, data: { id: 'LD-TEST-2', ownerUid: 'student-b' }, expected: 'PERMISSION_DENIED' },
  { name: '06_stage_shortcutting_on_create', operation: 'create', path: '/leads/LD-TEST-3', auth: { uid: 'student-a', email_verified: true }, data: { id: 'LD-TEST-3', ownerUid: 'student-a', lead_stage: 'Fly to MY' }, expected: 'PERMISSION_DENIED' },
  { name: '07_student_status_shortcut_update', operation: 'update', path: '/leads/LD-TEST-4', auth: { uid: 'student-a', email_verified: true }, patch: { lead_status: 'Fly' }, expected: 'PERMISSION_DENIED' },
  { name: '08_unverified_email_admin_spoof', operation: 'update', path: '/leads/LD-TEST-4', auth: { uid: 'attacker', email: '4ueducationbd@gmail.com', email_verified: false }, patch: { lead_stage: 'Fly to MY' }, expected: 'PERMISSION_DENIED' },
  { name: '09_oversized_id_poisoning', operation: 'create', path: `/leads/${'a'.repeat(200)}`, auth: { uid: 'student-a', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { name: '10_string_size_overflow', operation: 'create', path: '/leads/LD-TEST-5', auth: { uid: 'student-a', email_verified: true }, data: { full_name: 'x'.repeat(300) }, expected: 'PERMISSION_DENIED' },
  { name: '11_terminal_fly_state_tampering', operation: 'update', path: '/leads/LD-FLY-1', auth: { uid: 'student-a', email_verified: true }, existingStatus: 'Fly', patch: { whatsapp: '+8801700000000' }, expected: 'PERMISSION_DENIED' },
  { name: '12_client_timestamp_forgery', operation: 'create', path: '/leads/LD-TEST-6', auth: { uid: 'student-a', email_verified: true }, data: { createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
] as const;
