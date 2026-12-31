import mongoose from 'mongoose';

const VALID_PERCENTS = [3, 5, 10, 20, 30, 50, 60, 80, 100];

const MEMBERSHIP_TIERS = ['Standard', 'Premium', 'Elite'];
const DISCOUNT_TARGETS = ['membership', 'credit_package'];

const siteDiscountSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    discountPercent: {
      type: Number,
      required: true,
      enum: VALID_PERCENTS,
    },
    appliesTo: {
      type: [String],
      enum: DISCOUNT_TARGETS,
      default: ['membership'],
    },
    // An empty target list applies to every item in that category.
    targetMembershipTiers: {
      type: [String],
      enum: [...MEMBERSHIP_TIERS, ''],
      default: [],
    },
    targetCreditPackages: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CreditPackage',
    }],
    // Kept so existing promotion discounts can be read during migration.
    targetTiers: { type: [String], default: [] },
    active: { type: Boolean, default: true, index: true },
    expiresAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export { VALID_PERCENTS, MEMBERSHIP_TIERS, DISCOUNT_TARGETS };
export default mongoose.model('SiteDiscount', siteDiscountSchema);
