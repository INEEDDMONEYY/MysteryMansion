import mongoose from 'mongoose';
import CreditPackage from '../../models/CreditPackage.js';
import SiteDiscount, {
  DISCOUNT_TARGETS,
  MEMBERSHIP_TIERS,
  VALID_PERCENTS,
} from '../../models/SiteDiscount.js';
import { getActiveDiscounts as findActiveDiscounts } from './discountService.js';

/* ── Public: active discounts ── */
export const getActiveDiscounts = async (req, res) => {
  try {
    const now = new Date();
    const discounts = await findActiveDiscounts(now);
    discounts.sort((a, b) => b.discountPercent - a.discountPercent);
    res.json({ success: true, data: discounts });
  } catch (err) {
    console.error('❌ GET /discounts/public:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch discounts' });
  }
};

/* ── Admin: all discounts ── */
export const getAllDiscounts = async (req, res) => {
  try {
    const discounts = await SiteDiscount.find().sort({ createdAt: -1 }).lean();
    res.json({
      success: true,
      data: discounts,
      meta: {
        validPercents: VALID_PERCENTS,
        membershipTiers: MEMBERSHIP_TIERS,
        targets: DISCOUNT_TARGETS,
      },
    });
  } catch (err) {
    console.error('❌ GET /discounts:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch discounts' });
  }
};

/* ── Admin: create ── */
export const createDiscount = async (req, res) => {
  try {
    const {
      label,
      discountPercent,
      appliesTo,
      targetMembershipTiers,
      targetCreditPackages,
      expiresAt,
    } = req.body;

    if (typeof label !== 'string' || !label.trim() || label.trim().length > 100) {
      return res.status(400).json({ success: false, error: 'Label is required and must be 100 characters or fewer.' });
    }
    if (!VALID_PERCENTS.includes(Number(discountPercent))) {
      return res.status(400).json({ success: false, error: `Discount must be one of: ${VALID_PERCENTS.join(', ')}` });
    }
    if (!Array.isArray(appliesTo) || !appliesTo.length
      || appliesTo.some((target) => !DISCOUNT_TARGETS.includes(target))) {
      return res.status(400).json({ success: false, error: 'Select memberships, credit packages, or both.' });
    }

    const membershipTiers = Array.isArray(targetMembershipTiers) ? targetMembershipTiers : [];
    if (membershipTiers.some((tier) => !MEMBERSHIP_TIERS.includes(tier))) {
      return res.status(400).json({ success: false, error: 'Select valid membership plans.' });
    }
    const packageIds = Array.isArray(targetCreditPackages) ? targetCreditPackages : [];
    if (packageIds.some((id) => !mongoose.isValidObjectId(id))) {
      return res.status(400).json({ success: false, error: 'Select valid credit packages.' });
    }
    if (packageIds.length) {
      const count = await CreditPackage.countDocuments({ _id: { $in: packageIds } });
      if (count !== new Set(packageIds.map(String)).size) {
        return res.status(400).json({ success: false, error: 'One or more selected credit packages no longer exist.' });
      }
    }

    const expiration = expiresAt ? new Date(expiresAt) : null;
    if (expiresAt && Number.isNaN(expiration.getTime())) {
      return res.status(400).json({ success: false, error: 'Enter a valid expiration date.' });
    }

    const discount = await SiteDiscount.create({
      label: label.trim(),
      discountPercent: Number(discountPercent),
      appliesTo,
      targetMembershipTiers: membershipTiers,
      targetCreditPackages: packageIds,
      expiresAt: expiration,
      createdBy: req.user?._id,
    });
    res.status(201).json({ success: true, data: discount });
  } catch (err) {
    console.error('❌ POST /discounts:', err);
    res.status(500).json({ success: false, error: 'Failed to create discount' });
  }
};

/* ── Admin: toggle active ── */
export const toggleDiscount = async (req, res) => {
  try {
    const discount = await SiteDiscount.findById(req.params.id);
    if (!discount) return res.status(404).json({ success: false, error: 'Discount not found' });
    discount.active = !discount.active;
    await discount.save();
    res.json({ success: true, data: discount });
  } catch (err) {
    console.error('❌ PATCH /discounts/:id/toggle:', err);
    res.status(500).json({ success: false, error: 'Failed to toggle discount' });
  }
};

/* ── Admin: delete ── */
export const deleteDiscount = async (req, res) => {
  try {
    await SiteDiscount.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error('❌ DELETE /discounts/:id:', err);
    res.status(500).json({ success: false, error: 'Failed to delete discount' });
  }
};
