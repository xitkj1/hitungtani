import crypto from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSandboxAccountState,
  handleCreatePayment,
  handlePaymentWebhook,
  PLAN_CATALOG,
} from './_paymentCore.ts';

test('handleCreatePayment rejects invalid plan IDs', async () => {
  const res = await handleCreatePayment({
    authHeader: 'Bearer sandbox:petani_test_1',
    planId: 'ultra_vip_hack',
  });
  assert.equal(res.status, 400);
});

test('handleCreatePayment computes server-side price and upgrades via sandbox webhook', async () => {
  const userId = `petani_test_${Date.now()}`;
  const createRes = await handleCreatePayment({
    authHeader: `Bearer sandbox:${userId}`,
    planId: 'season',
  });
  assert.equal(createRes.status, 200);
  assert.equal(createRes.body.amount, PLAN_CATALOG.season.amount);
  const orderId = String(createRes.body.order_id);
  assert.ok(orderId.startsWith('TH-PRO-'));

  // Before webhook: still free
  const before = getSandboxAccountState(userId);
  assert.equal(before.subscription.plan_tier, 'free');
  assert.equal(before.transactions.length, 1);
  assert.equal(before.transactions[0].status, 'pending');

  // Sandbox webhook from wrong user is rejected
  const wrongUserRes = await handlePaymentWebhook({
    authHeader: 'Bearer sandbox:attacker_user',
    body: { order_id: orderId, sandbox_trigger: true },
  });
  assert.equal(wrongUserRes.status, 403);

  // Sandbox webhook from owner succeeds and grants Pro
  const okRes = await handlePaymentWebhook({
    authHeader: `Bearer sandbox:${userId}`,
    body: { order_id: orderId, sandbox_trigger: true },
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.status, 'paid');

  const after = getSandboxAccountState(userId);
  assert.equal(after.subscription.plan_tier, 'pro');
  assert.equal(after.transactions[0].status, 'paid');
  assert.ok(after.subscription.valid_until);
});

test('handlePaymentWebhook verifies Midtrans SHA-512 signature_key and gross_amount', async () => {
  const userId = `petani_midtrans_${Date.now()}`;
  const prevKey = process.env.MIDTRANS_SERVER_KEY;
  process.env.MIDTRANS_SERVER_KEY = 'SB-Mid-server-TESTKEY123';

  try {
    const createRes = await handleCreatePayment({
      authHeader: `Bearer sandbox:${userId}`,
      planId: 'monthly',
    });
    const orderId = String(createRes.body.order_id);
    const grossAmount = '29000.00';
    const statusCode = '200';

    // Invalid signature rejected
    const badSigRes = await handlePaymentWebhook({
      body: {
        order_id: orderId,
        status_code: statusCode,
        gross_amount: grossAmount,
        transaction_status: 'settlement',
        signature_key: 'deadbeef',
      },
    });
    assert.equal(badSigRes.status, 403);

    // Valid SHA-512 signature accepted
    const validSig = crypto
      .createHash('sha512')
      .update(`${orderId}${statusCode}${grossAmount}${process.env.MIDTRANS_SERVER_KEY}`)
      .digest('hex');

    const goodSigRes = await handlePaymentWebhook({
      body: {
        order_id: orderId,
        status_code: statusCode,
        gross_amount: grossAmount,
        transaction_status: 'settlement',
        transaction_id: 'mid-tx-001',
        signature_key: validSig,
      },
    });
    assert.equal(goodSigRes.status, 200);
    assert.equal(goodSigRes.body.status, 'paid');

    const state = getSandboxAccountState(userId);
    assert.equal(state.subscription.plan_tier, 'pro');
  } finally {
    if (prevKey === undefined) {
      delete process.env.MIDTRANS_SERVER_KEY;
    } else {
      process.env.MIDTRANS_SERVER_KEY = prevKey;
    }
  }
});
