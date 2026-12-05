import { vi } from 'vitest';
vi.mock('../src/lib/firebase', () => ({ db: null }));

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  type Firestore,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  arrayUnion,
} from 'firebase/firestore';

const enabled = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

const HOUSEHOLD_ID = 'household-ab';
const UID_A = 'uid-partner-a';
const UID_B = 'uid-partner-b';
const UID_INTRUDER = 'uid-intruso';
const CYCLE_ID = '2026_11';

const validHouseholdPayload = {
  id: HOUSEHOLD_ID,
  memberUids: [UID_A, UID_B],
  memberTaxIds: ['111.111.111-11', '222.222.222-22'],
  cycleStartDay: 1,
  mandatoryGoalRate: 0.1,
  housingCapRate: 0.3,
  structureCapRate: 0.6,
  installmentCapMin: 0.1,
  installmentCapMax: 0.2,
  installmentCapTarget: 0.15,
  allowanceFloor: 600,
  allowanceCap: 2500,
  shieldFloorMonths: 4,
  shieldTargetMonths: 10,
  defaultShiftTaxRate: 0,
  goalAllocationRules: [{ goalId: 'goal-shield', weight: 1 }],
};

const validBudgetCyclePayload = {
  newNetIncome: 15000,
  previousMonthCarryOver: 500,
  totalAvailableCash: 15500,
  mandatoryGoalAmount: 1500,
  housingTotal: 4200,
  essentialFixedTotal: 1200,
  cancelableFixedTotal: 300,
  installmentsTotal: 900,
  groceriesBudget: 1600,
  routineBudget: 800,
  unexpectedBufferLimit: 500,
  unexpectedBufferSpent: 0,
  unlockedAllowanceA: 1200,
  unlockedAllowanceB: 1200,
  boostTransfers: [],
  closingSurplus: 2100,
  surplusRouting: 'carry_over',
};

const validTransactionPayload = {
  title: 'Aluguel Apartamento',
  bucket: 'housing',
  amount: 3200,
  date: '2026-11-05T10:00:00.000Z',
  paidByUid: UID_A,
  cycleId: CYCLE_ID,
  importHash: null,
};

const validSharedAllowancePayload = {
  title: 'Jantar Especial',
  category: 'lazer',
  totalAmount: 240,
  splitPerPartner: 120,
  paidByUid: UID_A,
  date: '2026-11-12T21:00:00.000Z',
  cycleId: CYCLE_ID,
};

const validShiftPayload = {
  doctorUid: UID_B,
  institution: 'Hospital Santa Casa',
  shiftDate: '2026-11-10',
  hours: 12,
  grossAmount: 1800,
  netAmount: 1800,
  status: 'paid',
  expectedPayDate: '2026-11-20',
  paidAt: '2026-11-20',
};

const validInstallmentPlanPayload = {
  title: 'Geladeira Inox',
  installmentAmount: 450,
  currentInstallment: 2,
  totalInstallments: 10,
  startCycleId: '2026_10',
  endCycleId: '2027_07',
  importHash: null,
};

const validGoalPayload = {
  title: 'Reserva de Emergência',
  pillar: 'shield',
  targetAmount: 60000,
  currentAmount: 20000,
  deadline: null,
  autoAllocateWeight: 100,
};

const validAllowanceWalletPayload = {
  rolloverFromPrevious: 150,
  monthlyAllocation: 1200,
  boostsNet: 0,
  soloSpent: 320,
  jointAllowanceShareSpent: 120,
  sweptToSharedGoals: 100,
  closingBalance: 810,
};

const validAllowanceExpensePayload = {
  title: 'Presente surpresa',
  amount: 180,
  installmentInfo: null,
  date: '2026-11-14T15:30:00.000Z',
  cycleId: CYCLE_ID,
};

describe.skipIf(!enabled)('Firestore v2.3 security & zero-surveillance rules (emulator only)', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: 'demo-junto-v23-rules',
      firestore: { rules: await readFile('firestore.rules', 'utf8') },
    });
  });

  beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, `households/${HOUSEHOLD_ID}`), validHouseholdPayload);
      await setDoc(doc(db, `users/${UID_A}`), {
        uid: UID_A,
        email: 'a@junto.app',
        displayName: 'Parceiro A',
        householdId: HOUSEHOLD_ID,
      });
      await setDoc(doc(db, `users/${UID_B}`), {
        uid: UID_B,
        email: 'b@junto.app',
        displayName: 'Parceiro B',
        householdId: HOUSEHOLD_ID,
      });
      await setDoc(doc(db, `users/${UID_INTRUDER}`), {
        uid: UID_INTRUDER,
        email: 'intruso@junto.app',
        displayName: 'Intruso',
        householdId: 'household-outro',
      });
      await setDoc(doc(db, `users/${UID_B}/allowance_wallets/${CYCLE_ID}`), validAllowanceWalletPayload);
      await setDoc(doc(db, `users/${UID_B}/allowance_expenses/priv-tx-1`), validAllowanceExpensePayload);
    });
  });

  afterAll(async () => {
    await env?.cleanup();
  });

  it('1. Negar leitura e escrita para usuário não autenticado em todas as coleções', async () => {
    const anonDb = env.unauthenticatedContext().firestore();

    await assertFails(getDoc(doc(anonDb, `households/${HOUSEHOLD_ID}`)));
    await assertFails(setDoc(doc(anonDb, `households/${HOUSEHOLD_ID}`), validHouseholdPayload));
    await assertFails(getDoc(doc(anonDb, `households/${HOUSEHOLD_ID}/budget_cycles/${CYCLE_ID}`)));
    await assertFails(setDoc(doc(anonDb, `households/${HOUSEHOLD_ID}/transactions/tx-anon`), validTransactionPayload));
    await assertFails(setDoc(doc(anonDb, `households/${HOUSEHOLD_ID}/shared_allowance_expenses/sh-anon`), validSharedAllowancePayload));
    await assertFails(setDoc(doc(anonDb, `households/${HOUSEHOLD_ID}/shifts/s-anon`), validShiftPayload));
    await assertFails(getDoc(doc(anonDb, `users/${UID_B}`)));
    await assertFails(getDoc(doc(anonDb, `users/${UID_B}/allowance_wallets/${CYCLE_ID}`)));
    await assertFails(getDocs(collection(anonDb, `users/${UID_B}/allowance_expenses`)));
    await assertFails(setDoc(doc(anonDb, `users/${UID_B}/allowance_expenses/tx-anon`), validAllowanceExpensePayload));
  });

  it('2. Negar leitura e escrita para uid_intruso em /households/{hid}/**', async () => {
    const intruderDb = env.authenticatedContext(UID_INTRUDER).firestore();

    await assertFails(getDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}`)));
    await assertFails(updateDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}`), { cycleStartDay: 5 }));
    await assertFails(getDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/budget_cycles/${CYCLE_ID}`)));
    await assertFails(setDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/budget_cycles/${CYCLE_ID}`), validBudgetCyclePayload));
    await assertFails(getDocs(collection(intruderDb, `households/${HOUSEHOLD_ID}/transactions`)));
    await assertFails(setDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/transactions/tx-intruder`), validTransactionPayload));
    await assertFails(setDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/shared_allowance_expenses/sh-intruder`), validSharedAllowancePayload));
    await assertFails(setDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/installment_plans/ip-intruder`), validInstallmentPlanPayload));
    await assertFails(setDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/shifts/shf-intruder`), validShiftPayload));
    await assertFails(setDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/goals/g-intruder`), validGoalPayload));
    await assertFails(
      setDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/goal_contributions/gc-intruder`), {
        goalId: 'goal-shield',
        amount: 500,
        source: 'cycle_surplus',
        contributorUid: UID_INTRUDER,
        date: '2026-11-25T10:00:00.000Z',
        cycleId: CYCLE_ID,
      })
    );
  });

  it('3. Permitir que parceiros A e B leiam e escrevam coleções do seu household', async () => {
    const dbA = env.authenticatedContext(UID_A).firestore();
    const dbB = env.authenticatedContext(UID_B).firestore();

    await assertSucceeds(getDoc(doc(dbA, `households/${HOUSEHOLD_ID}`)));
    await assertSucceeds(getDoc(doc(dbB, `households/${HOUSEHOLD_ID}`)));

    await assertSucceeds(
      setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/budget_cycles/${CYCLE_ID}`), validBudgetCyclePayload)
    );
    await assertSucceeds(
      getDoc(doc(dbB, `households/${HOUSEHOLD_ID}/budget_cycles/${CYCLE_ID}`))
    );

    await assertSucceeds(
      setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/transactions/tx-1`), validTransactionPayload)
    );
    await assertSucceeds(
      getDoc(doc(dbB, `households/${HOUSEHOLD_ID}/transactions/tx-1`))
    );

    await assertSucceeds(
      setDoc(
        doc(dbB, `households/${HOUSEHOLD_ID}/shared_allowance_expenses/shared-1`),
        validSharedAllowancePayload
      )
    );
    await assertSucceeds(
      getDoc(doc(dbA, `households/${HOUSEHOLD_ID}/shared_allowance_expenses/shared-1`))
    );

    await assertSucceeds(
      setDoc(doc(dbB, `households/${HOUSEHOLD_ID}/shifts/shift-1`), validShiftPayload)
    );
    await assertSucceeds(
      getDoc(doc(dbA, `households/${HOUSEHOLD_ID}/shifts/shift-1`))
    );

    await assertSucceeds(
      setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/installment_plans/plan-1`), validInstallmentPlanPayload)
    );
    await assertSucceeds(
      setDoc(doc(dbB, `households/${HOUSEHOLD_ID}/goals/goal-shield`), validGoalPayload)
    );
  });

  it('4. TESTE CRÍTICO DE PRIVACIDADE DA MESADA: Parceiro A recebe PERMISSION_DENIED ao tentar ler carteira ou gastos individuais do Parceiro B', async () => {
    const dbA = env.authenticatedContext(UID_A).firestore();
    const dbB = env.authenticatedContext(UID_B).firestore();

    // Parceiro A NÃO pode ler nem listar nada privado do Parceiro B
    await assertFails(getDoc(doc(dbA, `users/${UID_B}`)));
    await assertFails(getDoc(doc(dbA, `users/${UID_B}/allowance_wallets/${CYCLE_ID}`)));
    await assertFails(getDocs(collection(dbA, `users/${UID_B}/allowance_wallets`)));
    await assertFails(getDoc(doc(dbA, `users/${UID_B}/allowance_expenses/priv-tx-1`)));
    await assertFails(getDocs(collection(dbA, `users/${UID_B}/allowance_expenses`)));
    await assertFails(
      setDoc(doc(dbA, `users/${UID_B}/allowance_expenses/tamper`), validAllowanceExpensePayload)
    );

    // Somente o próprio dono (Parceiro B) acessa e escreve sua carteira e gastos privados
    await assertSucceeds(getDoc(doc(dbB, `users/${UID_B}/allowance_wallets/${CYCLE_ID}`)));
    await assertSucceeds(getDocs(collection(dbB, `users/${UID_B}/allowance_expenses`)));
    await assertSucceeds(
      setDoc(doc(dbB, `users/${UID_B}/allowance_expenses/priv-tx-2`), validAllowanceExpensePayload)
    );
  });

  it('5. Parceiro B pode enviar sobra anônima de mesada para goal_contributions (partner_allowance_sweep) sem expor carteira privada', async () => {
    const dbA = env.authenticatedContext(UID_A).firestore();
    const dbB = env.authenticatedContext(UID_B).firestore();

    const sweepRef = doc(dbB, `households/${HOUSEHOLD_ID}/goal_contributions/sweep-b-1`);
    await assertSucceeds(
      setDoc(sweepRef, {
        goalId: 'goal-dreams-1',
        amount: 250,
        source: 'partner_allowance_sweep',
        contributorUid: UID_B,
        date: '2026-11-28T18:00:00.000Z',
        cycleId: CYCLE_ID,
      })
    );

    // Parceiro A consegue ler a contribuição no ledger comum do casal
    await assertSucceeds(getDoc(doc(dbA, `households/${HOUSEHOLD_ID}/goal_contributions/sweep-b-1`)));

    // Parceiro B não pode falsificar contributorUid como sendo do Parceiro A
    await assertFails(
      setDoc(doc(dbB, `households/${HOUSEHOLD_ID}/goal_contributions/sweep-spoof`), {
        goalId: 'goal-dreams-1',
        amount: 250,
        source: 'partner_allowance_sweep',
        contributorUid: UID_A,
        date: '2026-11-28T18:00:00.000Z',
        cycleId: CYCLE_ID,
      })
    );
  });

  it('6. Rejeitar amount <= 0, splitPerPartner inconsistente, segredos e coleções legadas bloqueadas', async () => {
    const dbA = env.authenticatedContext(UID_A).firestore();

    // amount <= 0 em transactions
    await assertFails(
      setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/transactions/tx-zero`), {
        ...validTransactionPayload,
        amount: 0,
      })
    );
    await assertFails(
      setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/transactions/tx-neg`), {
        ...validTransactionPayload,
        amount: -50,
      })
    );

    // bucket inválido
    await assertFails(
      setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/transactions/tx-bad-bucket`), {
        ...validTransactionPayload,
        bucket: 'farmacia',
      })
    );

    // shared_allowance_expenses com totalAmount <= 0 ou splitPerPartner inconsistente com totalAmount / 2
    await assertFails(
      setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/shared_allowance_expenses/sh-zero`), {
        ...validSharedAllowancePayload,
        totalAmount: 0,
        splitPerPartner: 0,
      })
    );
    await assertFails(
      setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/shared_allowance_expenses/sh-bad-split`), {
        ...validSharedAllowancePayload,
        totalAmount: 200,
        splitPerPartner: 150,
      })
    );

    // allowance_expenses do próprio dono com amount <= 0
    await assertFails(
      setDoc(doc(dbA, `users/${UID_A}/allowance_expenses/priv-zero`), {
        ...validAllowanceExpensePayload,
        amount: 0,
      })
    );

    // shifts com netAmount > grossAmount ou grossAmount <= 0
    await assertFails(
      setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/shifts/shift-bad`), {
        ...validShiftPayload,
        doctorUid: UID_A,
        grossAmount: 1000,
        netAmount: 1200,
      })
    );

    // segredos e catch-all legado (/couples/* bloqueado)
    await assertFails(
      setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/transactions/tx-secret`), {
        ...validTransactionPayload,
        clientSecret: 'forbidden',
      })
    );
    await assertFails(getDoc(doc(dbA, 'couples/legacy-couple')));
  });

  describe('private accountPreferences and Protocolo D.0 /couple_invites atomic merge', () => {
    it('keeps accountPreferences strictly owner-only with monotonic revisions', async () => {
      const ownerDb = env.authenticatedContext(UID_A).firestore();
      const partnerDb = env.authenticatedContext(UID_B).firestore();
      const ref = doc(ownerDb, `accountPreferences/${UID_A}`);
      const record = {
        ownerUid: UID_A,
        version: 1,
        revision: 1,
        preferences: {
          themeMode: 'dark',
          accentTheme: 'emerald',
          coupleTheme: 'emerald',
          partner1Theme: 'sapphire',
          partner2Theme: 'rose',
        },
      };

      await assertSucceeds(setDoc(ref, record));
      await assertSucceeds(getDoc(ref));
      await assertSucceeds(setDoc(ref, { ...record, revision: 2 }));
      await assertFails(setDoc(ref, { ...record, revision: 1 }));
      await assertFails(getDoc(doc(partnerDb, `accountPreferences/${UID_A}`)));
      await assertFails(deleteDoc(ref));
    });

    it('enforces /couple_invites read/list/create/revoke and atomic 1->2 household merge with zero-surveillance allowance isolation', async () => {
      const soloHid = 'household-solo-a';
      await env.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore();
        await setDoc(doc(db, `households/${soloHid}`), {
          ...validHouseholdPayload,
          id: soloHid,
          ownerUid: UID_A,
          memberUids: [UID_A],
          activeInviteCode: null,
        });
        await setDoc(doc(db, `users/${UID_A}/allowance_expenses/priv-a-1`), validAllowanceExpensePayload);
      });

      const dbA = env.authenticatedContext(UID_A).firestore() as unknown as Firestore;
      const dbB = env.authenticatedContext(UID_B).firestore() as unknown as Firestore;
      const anonDb = env.unauthenticatedContext().firestore() as unknown as Firestore;
      const intruderDb = env.authenticatedContext(UID_INTRUDER).firestore() as unknown as Firestore;

      const code = 'JNT-8K4P';
      const inviteRefA = doc(dbA, `couple_invites/${code}`);
      const invitePayload = {
        code,
        householdId: soloHid,
        inviterUid: UID_A,
        inviterName: 'Parceiro A',
        inviterEmail: 'a@junto.app',
        status: 'pending',
        expiresAt: Date.now() + 48 * 60 * 60 * 1000,
        createdAt: new Date().toISOString(),
      };

      // A cria o convite e vincula activeInviteCode no household solo
      await assertSucceeds(setDoc(inviteRefA, invitePayload));
      await assertSucceeds(updateDoc(doc(dbA, `households/${soloHid}`), { activeInviteCode: code }));

      // Usuário autenticado pode consultar convite por código exato; anônimo não; list só para o inviter
      await assertSucceeds(getDoc(doc(dbB, `couple_invites/${code}`)));
      await assertFails(getDoc(doc(anonDb, `couple_invites/${code}`)));
      await assertSucceeds(
        getDocs(query(collection(dbA, 'couple_invites'), where('inviterUid', '==', UID_A)))
      );
      await assertFails(
        getDocs(query(collection(intruderDb, 'couple_invites'), where('inviterUid', '==', UID_A)))
      );

      // Intruso não pode entrar no household sem atualizar o convite atomicamente
      await assertFails(
        updateDoc(doc(intruderDb, `households/${soloHid}`), {
          memberUids: arrayUnion(UID_INTRUDER),
          activeInviteCode: null,
        })
      );

      // Parceiro B executa a fusão atômica (1 -> 2 membros) via runTransaction
      await assertSucceeds(
        runTransaction(dbB, async (tx) => {
          const snap = await tx.get(doc(dbB, `couple_invites/${code}`));
          expect(snap.exists()).toBe(true);
          tx.update(doc(dbB, `couple_invites/${code}`), {
            status: 'accepted',
            acceptedByUid: UID_B,
            acceptedAt: new Date().toISOString(),
          });
          tx.update(doc(dbB, `households/${soloHid}`), {
            memberUids: arrayUnion(UID_B),
            activeInviteCode: null,
          });
        })
      );

      // Pós-fusão: B acessa dados compartilhados de soloHid, mas mesadas privadas seguem isoladas!
      await assertSucceeds(getDoc(doc(dbB, `households/${soloHid}`)));
      await assertSucceeds(getDocs(collection(dbB, `households/${soloHid}/transactions`)));
      await assertFails(getDocs(collection(dbB, `users/${UID_A}/allowance_expenses`)));
      await assertFails(getDocs(collection(dbA, `users/${UID_B}/allowance_expenses`)));
    });
  });

  describe('Schema v2.4: career_costs, rule_proposals co-signing, and D.1/D.2 optional fields', () => {
    const validCareerCost = {
      ownerUid: UID_A,
      title: 'CRM-SP Anuidade',
      category: 'conselho_crm',
      cadence: 'annual',
      amount: 890,
      monthlyEquivalent: 74.17,
      dueMonth: '2026_03',
      isDeductible: true,
      active: true,
    };

    const validProposal = {
      proposedByUid: UID_A,
      targetRuleKey: 'allowanceFloor',
      summary: 'Aumentar piso da mesada para R$ 800',
      proposedValue: { allowanceFloor: 800 },
      previousValue: { allowanceFloor: 600 },
      status: 'pending',
      resolvedByUid: null,
      resolvedAt: null,
      createdAt: '2026-11-29T12:00:00.000Z',
    };

    it('validates v2.4 optional fields on households, transactions, installment_plans, and shifts', async () => {
      const dbA = env.authenticatedContext(UID_A).firestore();

      await assertSucceeds(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}`), {
          ...validHouseholdPayload,
          creditCards: [{ id: 'card-1', name: 'Nubank', closingDay: 3, dueDay: 10 }],
          hospitals: [{ id: 'hosp-1', name: 'Einstein', defaultTaxRegime: 'pj_simples_anexo_iii' }],
          partnerCareerProfiles: {
            [UID_A]: { uid: UID_A, stage: 'residencia' },
          },
          equalizationTransfers: [],
        })
      );

      await assertSucceeds(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/transactions/tx-card-1`), {
          ...validTransactionPayload,
          cardId: 'card-1',
          purchaseDate: '2026-11-04',
          billingCycleId: '2026_12',
          dueDate: '2026-12-10',
        })
      );

      await assertSucceeds(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/installment_plans/plan-card-1`), {
          ...validInstallmentPlanPayload,
          cardId: 'card-1',
          purchaseDate: '2026-11-04',
          billingCycleId: '2026_12',
          dueDate: '2026-12-10',
        })
      );

      await assertSucceeds(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/shifts/shift-disputed`), {
          ...validShiftPayload,
          doctorUid: UID_A,
          status: 'disputed',
          paidAt: null,
          disputedAmount: 300,
          disputeReason: 'Glosa de adicional noturno',
          overdueDays: 12,
        })
      );
    });

    it('allows household members to manage career_costs belonging to members and blocks intruder or spoofed ownerUid', async () => {
      const dbA = env.authenticatedContext(UID_A).firestore();
      const dbB = env.authenticatedContext(UID_B).firestore();
      const intruderDb = env.authenticatedContext(UID_INTRUDER).firestore();

      const costRefA = doc(dbA, `households/${HOUSEHOLD_ID}/career_costs/cost-crm`);
      await assertSucceeds(setDoc(costRefA, validCareerCost));
      await assertSucceeds(getDoc(doc(dbB, `households/${HOUSEHOLD_ID}/career_costs/cost-crm`)));

      // ownerUid precisa pertencer a memberUids
      await assertFails(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/career_costs/cost-spoof`), {
          ...validCareerCost,
          ownerUid: UID_INTRUDER,
        })
      );

      // amount <= 0 ou categoria inválida rejeitados
      await assertFails(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/career_costs/cost-zero`), {
          ...validCareerCost,
          amount: 0,
        })
      );
      await assertFails(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/career_costs/cost-bad-cat`), {
          ...validCareerCost,
          category: 'lazer',
        })
      );

      // Intruso bloqueado
      await assertFails(getDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/career_costs/cost-crm`)));
      await assertFails(setDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/career_costs/cost-int`), validCareerCost));
    });

    it('enforces strict co-signing on rule_proposals (blocks self-approval, requires other partner, locks terminal state)', async () => {
      const dbA = env.authenticatedContext(UID_A).firestore();
      const dbB = env.authenticatedContext(UID_B).firestore();
      const intruderDb = env.authenticatedContext(UID_INTRUDER).firestore();

      const propRefA = doc(dbA, `households/${HOUSEHOLD_ID}/rule_proposals/prop-1`);
      const propRefB = doc(dbB, `households/${HOUSEHOLD_ID}/rule_proposals/prop-1`);

      // A não pode criar já aprovado nem falsificando proposedByUid
      await assertFails(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/rule_proposals/prop-preapproved`), {
          ...validProposal,
          status: 'approved',
          resolvedByUid: UID_B,
        })
      );
      await assertFails(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/rule_proposals/prop-spoof`), {
          ...validProposal,
          proposedByUid: UID_B,
        })
      );

      // A cria proposta pendente
      await assertSucceeds(setDoc(propRefA, validProposal));

      // CRÍTICO: A NÃO pode auto-aprovar nem auto-rejeitar sua própria proposta
      await assertFails(
        updateDoc(propRefA, {
          status: 'approved',
          resolvedByUid: UID_A,
          resolvedAt: '2026-11-29T12:05:00.000Z',
        })
      );
      await assertFails(
        updateDoc(propRefA, {
          status: 'rejected',
          resolvedByUid: UID_A,
          resolvedAt: '2026-11-29T12:05:00.000Z',
        })
      );

      // B NÃO pode alterar campos imutáveis da proposta durante a resolução
      await assertFails(
        updateDoc(propRefB, {
          status: 'approved',
          resolvedByUid: UID_B,
          resolvedAt: '2026-11-29T12:06:00.000Z',
          summary: 'Resumo adulterado',
        })
      );

      // B aprova a proposta de A com co-assinatura válida
      await assertSucceeds(
        updateDoc(propRefB, {
          status: 'approved',
          resolvedByUid: UID_B,
          resolvedAt: '2026-11-29T12:07:00.000Z',
        })
      );

      // Estado terminal bloqueado: ninguém pode alterar após approved
      await assertFails(
        updateDoc(propRefB, {
          status: 'rejected',
          resolvedByUid: UID_B,
          resolvedAt: '2026-11-29T12:08:00.000Z',
        })
      );
      await assertFails(deleteDoc(propRefA));

      // B pode rejeitar uma segunda proposta pendente criada por A
      const prop2RefA = doc(dbA, `households/${HOUSEHOLD_ID}/rule_proposals/prop-2`);
      await assertSucceeds(setDoc(prop2RefA, validProposal));
      await assertSucceeds(
        updateDoc(doc(dbB, `households/${HOUSEHOLD_ID}/rule_proposals/prop-2`), {
          status: 'rejected',
          resolvedByUid: UID_B,
          resolvedAt: '2026-11-29T12:09:00.000Z',
        })
      );

      // Intruso bloqueado
      await assertFails(getDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/rule_proposals/prop-1`)));
      await assertFails(
        setDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/rule_proposals/prop-int`), {
          ...validProposal,
          proposedByUid: UID_INTRUDER,
        })
      );

      // Zero-surveillance permanece íntegro
      await assertFails(getDocs(collection(dbA, `users/${UID_B}/allowance_wallets`)));
      await assertFails(getDocs(collection(dbB, `users/${UID_A}/allowance_expenses`)));
    });
  });

  describe('Schema v2.4 (Etapa 7): investmentPolicy, goals v2.4, goal_contributions CRUD, goal_redemptions & pillar_transfers', () => {
    it('allows investmentPolicy and shieldRecoveryMode on households and v2.4 fields on goals, blocking invalid policy modes', async () => {
      const dbA = env.authenticatedContext(UID_A).firestore();

      await assertSucceeds(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}`), {
          ...validHouseholdPayload,
          shieldRecoveryMode: false,
          investmentPolicy: {
            mode: 'temporary_focus',
            dreamDistributionMode: 'sequential_priority',
            yieldRoutingStrategy: 'accelerate_dreams',
            potMode: 'unified_daily_liquidity',
            potInstitutionLabel: 'CDB Banco Inter 100% CDI',
            temporaryFocusGoalId: 'dream-apt',
            temporaryFocusRatio: 0.75,
            temporaryFocusReason: 'Acelerar entrada do apartamento',
            updatedAt: '2026-12-04T12:00:00.000Z',
          },
        })
      );

      await assertFails(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}`), {
          ...validHouseholdPayload,
          investmentPolicy: {
            mode: 'invalid_mode',
            dreamDistributionMode: 'sequential_priority',
            updatedAt: '2026-12-04T12:00:00.000Z',
          },
        })
      );

      await assertFails(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}`), {
          ...validHouseholdPayload,
          investmentPolicy: {
            mode: 'auto_shield_phases',
            dreamDistributionMode: 'sequential_priority',
            potMode: 'invalid_pot_mode',
            updatedAt: '2026-12-04T12:00:00.000Z',
          },
        })
      );

      await assertSucceeds(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/goals/vault_shield`), {
          ...validGoalPayload,
          isSystemVault: true,
          totalPrincipalContributed: 18500,
          totalYieldEarned: 1500,
          priorityOrder: 0,
          lastMarkToMarketAt: '2026-12-04T12:00:00.000Z',
        })
      );

      await assertSucceeds(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}`), {
          ...validHouseholdPayload,
          shieldRecoveryMode: false,
          investmentPolicy: {
            mode: 'auto_shield_phases',
            dreamDistributionMode: 'sequential_priority',
            yieldRoutingStrategy: 'accelerate_dreams',
            potMode: 'three_real_pots',
            costExpansionSplit: { shield: 0.65, dreams: 0.25, wealth: 0.1 },
            expectedAnnualNetYieldPct: { shield: 10.5, dreams: 10.5, wealth: 11.5 },
            wealthCpfSplitTarget: { partnerAPct: 50, partnerBPct: 50 },
            wealthAssetClasses: [
              { assetClass: 'Tesouro IPCA+', targetPct: 40, currentPct: 45 },
              { assetClass: 'ETFs Globais', targetPct: 60, currentPct: 55 },
            ],
            updatedAt: '2026-12-05T12:00:00.000Z',
          },
        })
      );

      await assertSucceeds(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/goals/dream-apt-x`), {
          title: 'Entrada Apartamento',
          pillar: 'dreams',
          targetAmount: 180000,
          currentAmount: 25000,
          deadline: '2029-12',
          autoAllocateWeight: 50,
          dreamLiquidityLayer: 'medium_term_fixed',
          adjustForIpca: true,
          annualIpcaRatePct: 4.5,
          custodyByPartner: { [UID_A]: 15000, [UID_B]: 10000 },
        })
      );
    });

    it('allows household members to update and delete goal_contributions while blocking intruder', async () => {
      const dbA = env.authenticatedContext(UID_A).firestore();
      const dbB = env.authenticatedContext(UID_B).firestore();
      const intruderDb = env.authenticatedContext(UID_INTRUDER).firestore();

      const contribRefA = doc(dbA, `households/${HOUSEHOLD_ID}/goal_contributions/gc-edit-1`);
      const contribRefB = doc(dbB, `households/${HOUSEHOLD_ID}/goal_contributions/gc-edit-1`);

      await assertSucceeds(
        setDoc(contribRefA, {
          goalId: 'vault_shield',
          amount: 500,
          source: 'mandatory_10_percent',
          contributorUid: UID_A,
          date: '2026-11-20',
          cycleId: CYCLE_ID,
          note: 'Aporte mensal no Pote Único',
        })
      );

      await assertSucceeds(
        updateDoc(contribRefB, {
          amount: 750,
          goalId: 'vault_wealth',
          note: 'Ajuste de aporte',
        })
      );

      await assertFails(deleteDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/goal_contributions/gc-edit-1`)));
      await assertSucceeds(deleteDoc(contribRefA));
    });

    it('validates goal_redemptions and pillar_transfers (enforces auth uid match, reason, distinct goals, and blocks intruder)', async () => {
      const dbA = env.authenticatedContext(UID_A).firestore();
      const dbB = env.authenticatedContext(UID_B).firestore();
      const intruderDb = env.authenticatedContext(UID_INTRUDER).firestore();

      const validRedemption = {
        goalId: 'vault_shield',
        pillar: 'shield',
        amount: 2000,
        reason: 'Emergência veterinária',
        destination: 'cash_emergency',
        isEmergencyFloorBreach: true,
        opportunityCost30y: 20125.31,
        redeemedByUid: UID_A,
        date: '2026-11-22',
        cycleId: CYCLE_ID,
        createdAt: '2026-12-04T12:00:00.000Z',
      };

      await assertSucceeds(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/goal_redemptions/red-1`), validRedemption)
      );
      await assertSucceeds(
        getDoc(doc(dbB, `households/${HOUSEHOLD_ID}/goal_redemptions/red-1`))
      );

      // Falsificação de redeemedByUid, motivo vazio ou cycleId inválido
      await assertFails(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/goal_redemptions/red-spoof`), {
          ...validRedemption,
          redeemedByUid: UID_B,
        })
      );
      await assertFails(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/goal_redemptions/red-no-reason`), {
          ...validRedemption,
          reason: '',
        })
      );
      await assertFails(
        setDoc(doc(dbA, `households/${HOUSEHOLD_ID}/goal_redemptions/red-bad-cycle`), {
          ...validRedemption,
          cycleId: '2026-11',
        })
      );
      await assertFails(
        setDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/goal_redemptions/red-intr`), {
          ...validRedemption,
          redeemedByUid: UID_INTRUDER,
        })
      );

      const validTransfer = {
        fromGoalId: 'vault_shield',
        toGoalId: 'vault_wealth',
        fromPillar: 'shield',
        toPillar: 'wealth',
        amount: 3000,
        reason: 'Alocação de excesso',
        transferredByUid: UID_B,
        date: '2026-11-23',
        cycleId: CYCLE_ID,
        createdAt: '2026-12-04T12:05:00.000Z',
      };

      await assertSucceeds(
        setDoc(doc(dbB, `households/${HOUSEHOLD_ID}/pillar_transfers/tr-1`), validTransfer)
      );
      await assertSucceeds(
        getDoc(doc(dbA, `households/${HOUSEHOLD_ID}/pillar_transfers/tr-1`))
      );

      // Mesma origem e destino ou uid falsificado devem falhar
      await assertFails(
        setDoc(doc(dbB, `households/${HOUSEHOLD_ID}/pillar_transfers/tr-same`), {
          ...validTransfer,
          toGoalId: 'vault_shield',
        })
      );
      await assertFails(
        setDoc(doc(dbB, `households/${HOUSEHOLD_ID}/pillar_transfers/tr-spoof`), {
          ...validTransfer,
          transferredByUid: UID_A,
        })
      );
      await assertFails(
        getDoc(doc(intruderDb, `households/${HOUSEHOLD_ID}/pillar_transfers/tr-1`))
      );
    });
  });
});
