// @vitest-environment node
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { doc, setDoc, getDoc, addDoc, collection, updateDoc, deleteDoc } from 'firebase/firestore';

const PROJECT_ID = 'demo-wedding-rules-test';
const ADMIN_EMAIL = 'admin@test.com';
const NON_ADMIN_EMAIL = 'guest@example.com';

/**
 * Builds a valid historical transaction object. Override fields via `overrides`.
 */
function buildValidTransaction(overrides = {}) {
  return {
    guestName: 'João Silva',
    totalAmount: 150.00,
    listChosen: 'Groom',
    status: 'pending',
    timestamp: new Date().toISOString(),
    message: 'Felicidades ao casal!',
    isPublic: true,
    items: [{ name: 'Ingresso Disney', price: 150.00, quantity: 1 }],
    ...overrides,
  };
}

let testEnv;

beforeAll(async () => {
  const rulesPath = resolve(import.meta.dirname, '../../firestore.rules');
  const rules = readFileSync(rulesPath, 'utf8');

  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules, host: 'localhost', port: 8080 },
  });
});

afterAll(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────

/** Returns a Firestore instance for an unauthenticated user. */
function getUnauthedDb() {
  return testEnv.unauthenticatedContext().firestore();
}

/** Returns a Firestore instance for an authenticated admin (verified email in allowlist). */
function getAdminDb() {
  return testEnv.authenticatedContext('admin-user', {
    email: ADMIN_EMAIL,
    email_verified: true,
  }).firestore();
}

/** Returns a Firestore instance for a non-admin authenticated user. */
function getNonAdminDb() {
  return testEnv.authenticatedContext('regular-user', {
    email: NON_ADMIN_EMAIL,
    email_verified: true,
  }).firestore();
}

/** Returns a Firestore instance for an admin whose email is NOT verified. */
function getUnverifiedAdminDb() {
  return testEnv.authenticatedContext('unverified-admin', {
    email: ADMIN_EMAIL,
    email_verified: false,
  }).firestore();
}

/** Seeds the config/admins document, bypassing security rules. */
async function seedAdminsDoc() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'config', 'admins'), { emails: [ADMIN_EMAIL] });
  });
}

async function seedTransaction(id, data) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'transactions', id), data);
  });
}

// ──────────────────────────────────────────────
// /transactions — Create (read-only mode)
// ──────────────────────────────────────────────

describe('/transactions — Create', () => {
  beforeEach(async () => {
    await seedAdminsDoc();
  });

  it('rejects unauthenticated create even with valid payload', async () => {
    const db = getUnauthedDb();
    await assertFails(addDoc(collection(db, 'transactions'), buildValidTransaction()));
  });

  it('rejects non-admin create', async () => {
    const db = getNonAdminDb();
    await assertFails(addDoc(collection(db, 'transactions'), buildValidTransaction()));
  });

  it('rejects verified admin create', async () => {
    const db = getAdminDb();
    await assertFails(addDoc(collection(db, 'transactions'), buildValidTransaction()));
  });

  it('rejects unverified admin create', async () => {
    const db = getUnverifiedAdminDb();
    await assertFails(addDoc(collection(db, 'transactions'), buildValidTransaction()));
  });
});

// ──────────────────────────────────────────────
// /transactions — Read
// ──────────────────────────────────────────────

describe('/transactions — Read', () => {
  beforeEach(async () => {
    await seedAdminsDoc();
    await seedTransaction('tx-read-test', buildValidTransaction());
  });

  it('rejects unauthenticated read', async () => {
    const db = getUnauthedDb();
    await assertFails(getDoc(doc(db, 'transactions', 'tx-read-test')));
  });

  it('rejects non-admin authenticated read', async () => {
    const db = getNonAdminDb();
    await assertFails(getDoc(doc(db, 'transactions', 'tx-read-test')));
  });

  it('rejects admin read without email_verified', async () => {
    const db = getUnverifiedAdminDb();
    await assertFails(getDoc(doc(db, 'transactions', 'tx-read-test')));
  });

  it('allows authenticated admin read', async () => {
    const db = getAdminDb();
    await assertSucceeds(getDoc(doc(db, 'transactions', 'tx-read-test')));
  });
});

// ──────────────────────────────────────────────
// /transactions — Update (read-only mode)
// ──────────────────────────────────────────────

describe('/transactions — Update', () => {
  const TX_ID = 'tx-update-test';

  beforeEach(async () => {
    await seedAdminsDoc();
    await seedTransaction(TX_ID, buildValidTransaction());
  });

  it('rejects verified admin update', async () => {
    const db = getAdminDb();
    await assertFails(updateDoc(doc(db, 'transactions', TX_ID), { status: 'approved' }));
  });

  it('rejects non-admin update', async () => {
    const db = getNonAdminDb();
    await assertFails(updateDoc(doc(db, 'transactions', TX_ID), { status: 'approved' }));
  });

  it('rejects unauthenticated update', async () => {
    const db = getUnauthedDb();
    await assertFails(updateDoc(doc(db, 'transactions', TX_ID), { status: 'approved' }));
  });

  it('rejects admin without email_verified', async () => {
    const db = getUnverifiedAdminDb();
    await assertFails(updateDoc(doc(db, 'transactions', TX_ID), { status: 'approved' }));
  });
});

// ──────────────────────────────────────────────
// /transactions — Delete (read-only mode)
// ──────────────────────────────────────────────

describe('/transactions — Delete', () => {
  const TX_ID = 'tx-delete-test';

  beforeEach(async () => {
    await seedAdminsDoc();
    await seedTransaction(TX_ID, buildValidTransaction());
  });

  it('rejects admin delete', async () => {
    const db = getAdminDb();
    await assertFails(deleteDoc(doc(db, 'transactions', TX_ID)));
  });

  it('rejects non-admin delete', async () => {
    const db = getNonAdminDb();
    await assertFails(deleteDoc(doc(db, 'transactions', TX_ID)));
  });

  it('rejects unauthenticated delete', async () => {
    const db = getUnauthedDb();
    await assertFails(deleteDoc(doc(db, 'transactions', TX_ID)));
  });

  it('rejects admin without email_verified', async () => {
    const db = getUnverifiedAdminDb();
    await assertFails(deleteDoc(doc(db, 'transactions', TX_ID)));
  });
});

// ──────────────────────────────────────────────
// /config/admins
// ──────────────────────────────────────────────

describe('/config/admins', () => {
  describe('Read', () => {
    beforeEach(async () => {
      await seedAdminsDoc();
    });

    it('allows authenticated admin to read', async () => {
      const db = getAdminDb();
      await assertSucceeds(getDoc(doc(db, 'config', 'admins')));
    });

    it('rejects non-admin read', async () => {
      const db = getNonAdminDb();
      await assertFails(getDoc(doc(db, 'config', 'admins')));
    });

    it('rejects unauthenticated read', async () => {
      const db = getUnauthedDb();
      await assertFails(getDoc(doc(db, 'config', 'admins')));
    });

    it('rejects admin without email_verified', async () => {
      const db = getUnverifiedAdminDb();
      await assertFails(getDoc(doc(db, 'config', 'admins')));
    });
  });

  describe('Write', () => {
    it('rejects write when document does not exist (no auto-seed)', async () => {
      const db = getUnauthedDb();
      await assertFails(setDoc(doc(db, 'config', 'admins'), {
        emails: ['new-admin@test.com'],
      }));
    });

    it('rejects admin overwrite when document exists', async () => {
      await seedAdminsDoc();
      const db = getAdminDb();
      await assertFails(setDoc(doc(db, 'config', 'admins'), {
        emails: [ADMIN_EMAIL, 'another@test.com'],
      }));
    });

    it('rejects non-admin write when document exists', async () => {
      await seedAdminsDoc();
      const db = getNonAdminDb();
      await assertFails(setDoc(doc(db, 'config', 'admins'), {
        emails: [NON_ADMIN_EMAIL],
      }));
    });

    it('rejects unauthenticated write when document exists', async () => {
      await seedAdminsDoc();
      const db = getUnauthedDb();
      await assertFails(setDoc(doc(db, 'config', 'admins'), {
        emails: ['hacker@evil.com'],
      }));
    });

    it('rejects unverified admin write when document exists', async () => {
      await seedAdminsDoc();
      const db = getUnverifiedAdminDb();
      await assertFails(setDoc(doc(db, 'config', 'admins'), {
        emails: [ADMIN_EMAIL, 'extra@test.com'],
      }));
    });
  });
});

// ──────────────────────────────────────────────
// /scoreboard
// ──────────────────────────────────────────────

describe('/scoreboard', () => {
  it('allows unauthenticated read on totals', async () => {
    const db = getUnauthedDb();
    await assertSucceeds(getDoc(doc(db, 'scoreboard', 'totals')));
  });

  it('rejects client write (unauthenticated)', async () => {
    const db = getUnauthedDb();
    await assertFails(setDoc(doc(db, 'scoreboard', 'totals'), { groomTotal: 100 }));
  });

  it('rejects client write (authenticated admin)', async () => {
    await seedAdminsDoc();
    const db = getAdminDb();
    await assertFails(setDoc(doc(db, 'scoreboard', 'totals'), { groomTotal: 100 }));
  });
});

// ──────────────────────────────────────────────
// /publicMessages
// ──────────────────────────────────────────────

describe('/publicMessages', () => {
  it('allows unauthenticated read on message doc', async () => {
    const db = getUnauthedDb();
    await assertSucceeds(getDoc(doc(db, 'publicMessages', 'msg-123')));
  });

  it('rejects client write (unauthenticated)', async () => {
    const db = getUnauthedDb();
    await assertFails(setDoc(doc(db, 'publicMessages', 'msg-123'), { message: 'hi' }));
  });

  it('rejects client write (authenticated admin)', async () => {
    await seedAdminsDoc();
    const db = getAdminDb();
    await assertFails(setDoc(doc(db, 'publicMessages', 'msg-123'), { message: 'hi' }));
  });
});
