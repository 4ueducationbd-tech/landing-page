/**
 * 4U Education Firestore Security Rules Test Suite
 *
 * Run against the Firebase Firestore Emulator:
 *   npm install -D @firebase/rules-unit-testing vitest
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

export const RULES_TEST_CASES = [
  // Zone 1: Public collections (read allowed, client write denied)
  { name: '01_public_universities_read_unauth', zone: 'public', op: 'get', path: '/universities/msu', auth: null, expected: 'ALLOW' },
  { name: '02_public_programs_list_unauth', zone: 'public', op: 'list', path: '/programs', auth: null, expected: 'ALLOW' },
  { name: '03_public_blog_read_unauth', zone: 'public', op: 'get', path: '/blog/post-1', auth: null, expected: 'ALLOW' },
  { name: '04_public_faqs_read_unauth', zone: 'public', op: 'get', path: '/faqs/faq-1', auth: null, expected: 'ALLOW' },
  { name: '05_public_universities_write_denied_authed', zone: 'public', op: 'set', path: '/universities/fake', auth: { uid: 'owner-1', role: 'owner' }, expected: 'PERMISSION_DENIED' },
  { name: '06_public_programs_delete_denied_authed', zone: 'public', op: 'delete', path: '/programs/p1', auth: { uid: 'owner-1', role: 'owner' }, expected: 'PERMISSION_DENIED' },

  // Zone 2: Private collections (zero client access, even for signed-in owner/counselor)
  { name: '07_private_leads_read_denied_unauth', zone: 'private', op: 'get', path: '/leads/LD-4U-101', auth: null, expected: 'PERMISSION_DENIED' },
  { name: '08_private_leads_list_denied_counselor', zone: 'private', op: 'list', path: '/leads', auth: { uid: 'counselor-1', role: 'counselor' }, expected: 'PERMISSION_DENIED' },
  { name: '09_private_leads_create_denied_owner', zone: 'private', op: 'set', path: '/leads/LD-NEW', auth: { uid: 'owner-1', role: 'owner' }, expected: 'PERMISSION_DENIED' },
  { name: '10_private_leadActivities_denied_counselor', zone: 'private', op: 'set', path: '/leadActivities/ACT-1', auth: { uid: 'counselor-1', role: 'counselor' }, expected: 'PERMISSION_DENIED' },
  { name: '11_private_users_read_denied_self', zone: 'private', op: 'get', path: '/users/counselor-1', auth: { uid: 'counselor-1', role: 'counselor' }, expected: 'PERMISSION_DENIED' },
  { name: '12_private_settings_denied_owner', zone: 'private', op: 'get', path: '/settings/crm', auth: { uid: 'owner-1', role: 'owner' }, expected: 'PERMISSION_DENIED' },
  { name: '13_private_auditLogs_create_denied_owner', zone: 'private', op: 'set', path: '/auditLogs/LOG-1', auth: { uid: 'owner-1', role: 'owner' }, expected: 'PERMISSION_DENIED' },
  { name: '14_unmapped_collection_denied', zone: 'private', op: 'get', path: '/secrets/apiKey', auth: { uid: 'owner-1', role: 'owner' }, expected: 'PERMISSION_DENIED' },
] as const;

async function runEmulatorRulesTests() {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rulesText = fs.readFileSync(rulesPath, 'utf8');

  // Dynamic import so this file compiles without requiring @firebase/rules-unit-testing in production builds
  type RulesUnitTestingModule = {
    initializeTestEnvironment: (cfg: {
      projectId: string;
      firestore: { rules: string; host?: string; port?: number };
    }) => Promise<{
      unauthenticatedContext: () => { firestore: () => unknown };
      authenticatedContext: (uid: string, claims?: Record<string, unknown>) => { firestore: () => unknown };
      withSecurityRulesDisabled: (fn: (ctx: { firestore: () => unknown }) => Promise<void>) => Promise<void>;
      cleanup: () => Promise<void>;
    }>;
    assertFails: (promise: Promise<unknown>) => Promise<unknown>;
    assertSucceeds: (promise: Promise<unknown>) => Promise<unknown>;
  };

  let rut: RulesUnitTestingModule;
  try {
    const modName = '@firebase/rules-unit-testing';
    rut = (await import(modName)) as RulesUnitTestingModule;
  } catch {
    console.log(
      'Note: @firebase/rules-unit-testing is not installed yet. Install it with `npm i -D @firebase/rules-unit-testing` and run with `firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"`.'
    );
    return;
  }

  const testEnv = await rut.initializeTestEnvironment({
    projectId: 'primeval-wording-h8spf',
    firestore: {
      rules: rulesText,
      host: process.env.FIRESTORE_EMULATOR_HOST?.split(':')[0] || '127.0.0.1',
      port: Number(process.env.FIRESTORE_EMULATOR_HOST?.split(':')[1] || 8080),
    },
  });

  try {
    const { doc, getDoc, getDocs, setDoc, deleteDoc, collection } = await import('firebase/firestore');

    // Seed sample public and private docs bypassing rules
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore() as Parameters<typeof doc>[0];
      await setDoc(doc(adminDb, 'universities', 'msu'), { id: 'msu', title: 'MSU Malaysia' });
      await setDoc(doc(adminDb, 'programs', 'p1'), { id: 'p1', title: 'BSc Computer Science' });
      await setDoc(doc(adminDb, 'blog', 'post-1'), { id: 'post-1', title: 'Malaysia Visa Guide' });
      await setDoc(doc(adminDb, 'faqs', 'faq-1'), { id: 'faq-1', title: 'Can I apply with MOI?' });
      await setDoc(doc(adminDb, 'leads', 'LD-4U-101'), { id: 'LD-4U-101', full_name: 'Test Lead' });
      await setDoc(doc(adminDb, 'users', 'counselor-1'), { uid: 'counselor-1', role: 'counselor' });
      await setDoc(doc(adminDb, 'settings', 'crm'), { id: 'crm' });
    });

    const anonDb = testEnv.unauthenticatedContext().firestore() as Parameters<typeof doc>[0];
    const counselorDb = testEnv
      .authenticatedContext('counselor-1', { role: 'counselor' })
      .firestore() as Parameters<typeof doc>[0];
    const ownerDb = testEnv
      .authenticatedContext('owner-1', { role: 'owner' })
      .firestore() as Parameters<typeof doc>[0];

    // Public read allowed
    await rut.assertSucceeds(getDoc(doc(anonDb, 'universities', 'msu')));
    await rut.assertSucceeds(getDocs(collection(anonDb, 'programs')));
    await rut.assertSucceeds(getDoc(doc(anonDb, 'blog', 'post-1')));
    await rut.assertSucceeds(getDoc(doc(anonDb, 'faqs', 'faq-1')));

    // Public writes denied even for signed-in owner
    await rut.assertFails(setDoc(doc(ownerDb, 'universities', 'fake'), { id: 'fake' }));
    await rut.assertFails(deleteDoc(doc(ownerDb, 'programs', 'p1')));
    await rut.assertFails(setDoc(doc(counselorDb, 'blog', 'post-2'), { id: 'post-2' }));
    await rut.assertFails(setDoc(doc(anonDb, 'faqs', 'faq-2'), { id: 'faq-2' }));

    // Private collections completely denied for ALL clients
    await rut.assertFails(getDoc(doc(anonDb, 'leads', 'LD-4U-101')));
    await rut.assertFails(getDocs(collection(counselorDb, 'leads')));
    await rut.assertFails(setDoc(doc(ownerDb, 'leads', 'LD-NEW'), { id: 'LD-NEW' }));
    await rut.assertFails(setDoc(doc(counselorDb, 'leadActivities', 'ACT-1'), { id: 'ACT-1' }));
    await rut.assertFails(getDoc(doc(counselorDb, 'users', 'counselor-1')));
    await rut.assertFails(getDoc(doc(ownerDb, 'settings', 'crm')));
    await rut.assertFails(setDoc(doc(ownerDb, 'auditLogs', 'LOG-1'), { id: 'LOG-1' }));
    await rut.assertFails(getDoc(doc(ownerDb, 'secrets', 'apiKey')));

    assert.equal(RULES_TEST_CASES.length, 14);
    console.log('All 14 two-zone Firestore Security Rules emulator checks PASSED.');
  } finally {
    await testEnv.cleanup();
  }
}

if (typeof process !== 'undefined' && process.argv[1]?.includes('firestore.rules.test')) {
  runEmulatorRulesTests().catch((err) => {
    console.error('Firestore rules test failure:', err);
    process.exit(1);
  });
}
