import { jest } from '@jest/globals';
import { MongoMemoryServer } from 'mongodb-memory-server';
import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import User from '../src/models/User.js';
import Membership from '../src/models/Membership.js';
import MembershipTransaction from '../src/models/MembershipTransaction.js';
import SiteDiscount from '../src/models/SiteDiscount.js';

jest.unstable_mockModule('../src/modules/notifications/notificationController.js', () => ({
  createNotification: jest.fn().mockResolvedValue(null),
}));
jest.unstable_mockModule('../src/modules/credits/creditAlerts.js', () => ({
  notifyIfLowCredits: jest.fn().mockResolvedValue(false),
}));
jest.unstable_mockModule('../src/common/utils/sendMembershipEmail.js', () => ({
  sendMembershipEmail: jest.fn().mockResolvedValue(null),
}));
jest.unstable_mockModule('../src/common/utils/sendPromotionEmail.js', () => ({
  sendPromotionEmail: jest.fn().mockResolvedValue(null),
}));

const { subscribe, upgrade, processMembershipRenewals } = await import('../src/modules/membership/membershipService.js');
const { MEMBERSHIP_TIERS } = await import('../src/modules/membership/membershipCatalog.js');
const membershipRoutes = (await import('../src/modules/membership/routes.js')).default;
const { purchaseTier } = await import('../src/modules/promotions/promotionService.js');

const app = express();
app.use('/api/membership', membershipRoutes);

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
  await mongoose.connect(mongoServer.getUri());
}, 60000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  await Promise.all([User, Membership, MembershipTransaction, SiteDiscount].map((model) => model.deleteMany({})));
});

const makeUser = (username, credits) => User.create({
  username,
  email: `${username}@example.test`,
  password: 'test-password',
  credits,
});

test('a membership subscription charges the server-calculated discounted price', async () => {
  const user = await makeUser('discounted-member', 1000);
  await SiteDiscount.create({
    label: 'Standard sale',
    discountPercent: 50,
    appliesTo: ['membership'],
    targetMembershipTiers: ['Standard'],
  });

  const result = await subscribe(user, 'Standard');

  expect(result).toMatchObject({
    ok: true,
    data: { cost: 600, discountPercent: 50 },
  });
  expect((await User.findById(user._id)).credits).toBe(600);
  expect(await MembershipTransaction.findOne({ userId: user._id, type: 'subscribe' })).toMatchObject({
    amount: -600,
  });
});

test('public membership plan prices expose the current discount and expiration', async () => {
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await SiteDiscount.create({
    label: 'Limited Premium sale',
    discountPercent: 20,
    appliesTo: ['membership'],
    targetMembershipTiers: ['Premium'],
    expiresAt,
  });

  const response = await request(app).get('/api/membership/plans');
  const premium = response.body.find((plan) => plan.id === 'Premium');

  expect(response.status).toBe(200);
  expect(premium).toMatchObject({
    baseMonthlyCoinCost: MEMBERSHIP_TIERS.Premium.monthlyCoinCost,
    monthlyCoinCost: Math.round(MEMBERSHIP_TIERS.Premium.monthlyCoinCost * 0.8),
    discountPercent: 20,
    discountLabel: 'Limited Premium sale',
    discountExpiresAt: expiresAt.toISOString(),
  });
});

test('an upgrade uses the discounted difference between current and target plan prices', async () => {
  const user = await makeUser('upgrading-member', 5000);
  await Membership.create({
    userId: user._id,
    tier: 'Standard',
    status: 'active',
    renewsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
  });
  await SiteDiscount.create({
    label: 'Premium upgrade sale',
    discountPercent: 50,
    appliesTo: ['membership'],
    targetMembershipTiers: ['Premium'],
  });

  const expectedCost = Math.max(
    0,
    Math.round(MEMBERSHIP_TIERS.Premium.monthlyCoinCost * 0.5)
      - MEMBERSHIP_TIERS.Standard.monthlyCoinCost,
  );
  const result = await upgrade(user, 'Premium');

  expect(result).toMatchObject({
    ok: true,
    data: { cost: expectedCost, discountPercent: 50, tier: 'Premium' },
  });
  expect((await User.findById(user._id)).credits)
    .toBe(5000 - expectedCost + MEMBERSHIP_TIERS.Premium.monthlyCoinAllocation - MEMBERSHIP_TIERS.Standard.monthlyCoinAllocation);
});

test('membership discounts no longer reduce promotion-tier prices', async () => {
  const user = await makeUser('promo-buyer', 1000);
  await SiteDiscount.create({
    label: 'Membership only',
    discountPercent: 100,
    appliesTo: ['membership'],
  });

  const result = await purchaseTier(user._id, 'promo-1w');

  expect(result).toMatchObject({ ok: true, data: { cost: 250 } });
  expect((await User.findById(user._id)).credits).toBe(750);
});

test('membership renewal applies only discounts active when the renewal runs', async () => {
  const discountedUser = await makeUser('renewal-sale', 700);
  const expiredUser = await makeUser('renewal-expired-sale', 700);
  const past = new Date(Date.now() - 1000);
  await Promise.all([
    Membership.create({
      userId: discountedUser._id,
      tier: 'Standard',
      status: 'active',
      autoRenew: true,
      renewsAt: past,
    }),
    Membership.create({
      userId: expiredUser._id,
      tier: 'Standard',
      status: 'active',
      autoRenew: true,
      renewsAt: past,
    }),
    SiteDiscount.create({
      label: 'Active sale',
      discountPercent: 50,
      appliesTo: ['membership'],
      targetMembershipTiers: ['Standard'],
    }),
    SiteDiscount.create({
      label: 'Expired sale',
      discountPercent: 50,
      appliesTo: ['membership'],
      targetMembershipTiers: ['Standard'],
      expiresAt: past,
    }),
  ]);

  // The best active discount still applies to both memberships; expire it before testing
  // the full-price renewal separately.
  await processMembershipRenewals();
  expect((await User.findById(discountedUser._id)).credits).toBe(300);
  expect(await MembershipTransaction.findOne({ userId: discountedUser._id, type: 'renew' })).toMatchObject({
    amount: -600,
  });

  await SiteDiscount.updateOne({ label: 'Active sale' }, { $set: { expiresAt: past } });
  const expiredMembership = await Membership.findOne({ userId: expiredUser._id });
  expiredMembership.status = 'active';
  expiredMembership.renewsAt = past;
  await Promise.all([
    expiredMembership.save(),
    User.updateOne({ _id: expiredUser._id }, { $set: { credits: 700 } }),
  ]);
  await processMembershipRenewals();
  expect((await Membership.findById(expiredMembership._id)).status).toBe('grace');
  expect((await User.findById(expiredUser._id)).credits).toBe(700);
});
