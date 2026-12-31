import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import CreditPackage from '../src/models/CreditPackage.js';
import SiteDiscount from '../src/models/SiteDiscount.js';
import {
  applyPercentOff,
  bestDiscountDetails,
  bestDiscountPercent,
  getActiveDiscounts,
  withCreditPackageDiscounts,
} from '../src/modules/discounts/discountService.js';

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
  await Promise.all([SiteDiscount, CreditPackage].map((model) => model.deleteMany({})));
});

test('discounts target memberships and credit packages independently', async () => {
  const creditPackage = await CreditPackage.create({
    name: 'Starter',
    credits: 200,
    priceCents: 999,
  });
  await SiteDiscount.create({
    label: 'Premium sale',
    discountPercent: 20,
    appliesTo: ['membership'],
    targetMembershipTiers: ['Premium'],
  });
  await SiteDiscount.create({
    label: 'Package sale',
    discountPercent: 10,
    appliesTo: ['credit_package'],
    targetCreditPackages: [creditPackage._id],
  });

  const discounts = await getActiveDiscounts();
  expect(bestDiscountPercent(discounts, 'membership', 'Premium')).toBe(20);
  expect(bestDiscountPercent(discounts, 'membership', 'Elite')).toBe(0);
  expect(bestDiscountPercent(discounts, 'credit_package', creditPackage._id)).toBe(10);

  const [pricedPackage] = withCreditPackageDiscounts([creditPackage.toObject()], discounts);
  expect(pricedPackage).toMatchObject({
    credits: 200,
    originalPriceCents: 999,
    priceCents: 899,
    discountPercent: 10,
    discountLabel: 'Package sale',
  });
});

test('legacy active promotion discounts default to all memberships, not credit packages', async () => {
  await SiteDiscount.collection.insertOne({
    label: 'Legacy promotion sale',
    discountPercent: 30,
    targetTiers: ['1 Week Promotion'],
    active: true,
    expiresAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const discounts = await getActiveDiscounts();
  expect(bestDiscountPercent(discounts, 'membership', 'Standard')).toBe(30);
  expect(bestDiscountPercent(discounts, 'credit_package', new mongoose.Types.ObjectId())).toBe(0);
});

test('expired discounts are excluded and percent-off rounds cents safely', async () => {
  await SiteDiscount.create({
    label: 'Expired',
    discountPercent: 100,
    appliesTo: ['membership'],
    expiresAt: new Date(Date.now() - 1000),
  });

  expect(await getActiveDiscounts()).toHaveLength(0);
  expect(applyPercentOff(999, 10)).toBe(899);
  expect(applyPercentOff(1200, 100)).toBe(0);
  expect(() => applyPercentOff(100, 101)).toThrow('Discount percent must be between 0 and 100.');
});

test('a same-percent offer remains valid through its latest active expiration', () => {
  const firstExpiry = new Date('2030-01-01T00:00:00.000Z');
  const lastExpiry = new Date('2030-02-01T00:00:00.000Z');
  expect(bestDiscountDetails([
    {
      label: 'Earlier sale',
      discountPercent: 20,
      appliesTo: ['membership'],
      targetMembershipTiers: ['Elite'],
      expiresAt: firstExpiry,
    },
    {
      label: 'Later sale',
      discountPercent: 20,
      appliesTo: ['membership'],
      targetMembershipTiers: ['Elite'],
      expiresAt: lastExpiry,
    },
  ], 'membership', 'Elite')).toMatchObject({
    discountPercent: 20,
    discountLabel: 'Later sale',
    discountExpiresAt: lastExpiry,
  });
});
