import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loginUserAccount,
  registerUserAccount,
  verifySessionFromHeaders,
} from './_authCore.ts';
import {
  addUserExpense,
  deleteUserCycle,
  deleteUserExpense,
  listUserCycles,
  listUserExpenses,
  saveUserCycle,
} from './_dataCore.ts';

test('authCore registers, logs in, verifies token, and rejects bad passwords', async () => {
  const uname = `petani_${Date.now()}`;
  const reg = await registerUserAccount({
    username: uname,
    password: 'password123',
    fullName: 'Pak Slamet',
  });
  assert.equal(reg.status, 201);
  assert.ok(reg.user?.id);
  assert.ok(reg.token);

  const dup = await registerUserAccount({
    username: uname,
    password: 'password123',
  });
  assert.equal(dup.status, 409);

  const badLogin = await loginUserAccount({
    username: uname,
    password: 'wrongpassword',
  });
  assert.equal(badLogin.status, 401);

  const okLogin = await loginUserAccount({
    username: uname,
    password: 'password123',
  });
  assert.equal(okLogin.status, 200);
  assert.equal(okLogin.user?.username, uname);

  const verified = verifySessionFromHeaders(`Bearer ${okLogin.token}`, undefined);
  assert.equal(verified?.id, reg.user?.id);
  assert.equal(verified?.full_name, 'Pak Slamet');
});

test('dataCore saves, lists, and deletes cycles and expenses scoped by user ownership', async () => {
  const userA = await registerUserAccount({
    username: `usera_${Date.now()}`,
    password: 'password123',
  });
  const userB = await registerUserAccount({
    username: `userb_${Date.now()}`,
    password: 'password123',
  });
  const uidA = userA.user!.id;
  const uidB = userB.user!.id;

  const cycleId = `cycle_${Date.now()}`;
  const saveRes = await saveUserCycle(uidA, {
    id: cycleId,
    commodity_name: 'Cabai Merah Keriting',
    land_area: 1.5,
    land_unit: 'ha',
    planting_days: 105,
    target_yield_kg: 12000,
    target_price_per_kg: 28000,
    fixed_costs: [{ id: 'fc-1', item_name: 'Sewa Lahan', amount: 8000000 }],
    variable_costs: [
      {
        id: 'vc-1',
        category: 'Pupuk',
        item_name: 'NPK Phonska',
        quantity: 10,
        unit: 'sak',
        unit_price: 150000,
      },
    ],
  });
  assert.equal(saveRes.status, 200);
  assert.equal(saveRes.saved?.commodity_name, 'Cabai Merah Keriting');

  // Cross-user overwrite rejected
  const hijackRes = await saveUserCycle(uidB, {
    id: cycleId,
    commodity_name: 'Bajakan',
  });
  assert.equal(hijackRes.status, 403);

  const listA = await listUserCycles(uidA);
  assert.equal(listA.status, 200);
  assert.equal(listA.cycles?.length, 1);
  assert.equal(listA.cycles?.[0].fixed_costs.length, 1);
  assert.equal(listA.cycles?.[0].variable_costs.length, 1);

  const listB = await listUserCycles(uidB);
  assert.equal(listB.cycles?.length, 0);

  const expRes = await addUserExpense(uidA, {
    cycle_id: cycleId,
    expense_date: '2026-11-01',
    category: 'Pupuk',
    description: 'Beli Urea tambahan',
    amount: 320000,
  });
  assert.equal(expRes.status, 200);
  const expId = expRes.expense!.id;

  const listExpA = await listUserExpenses(uidA, cycleId);
  assert.equal(listExpA.expenses?.length, 1);
  assert.equal(listExpA.expenses?.[0].amount, 320000);

  await deleteUserExpense(uidB, expId);
  const stillThere = await listUserExpenses(uidA, cycleId);
  assert.equal(stillThere.expenses?.length, 1);

  await deleteUserExpense(uidA, expId);
  const afterDelExp = await listUserExpenses(uidA, cycleId);
  assert.equal(afterDelExp.expenses?.length, 0);

  await deleteUserCycle(uidA, cycleId);
  const afterDelCycle = await listUserCycles(uidA);
  assert.equal(afterDelCycle.cycles?.length, 0);
});
