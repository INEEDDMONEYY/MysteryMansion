import SiteDiscount from '../../models/SiteDiscount.js';

export async function getActiveDiscounts(now = new Date()) {
  return SiteDiscount.find({
    active: true,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  }).lean();
}

function appliesToTarget(discount, category, target) {
  const appliesTo = discount.appliesTo?.length
    ? discount.appliesTo
    : ['membership'];
  if (!appliesTo.includes(category)) return false;

  if (category === 'membership') {
    return !discount.targetMembershipTiers?.length
      || discount.targetMembershipTiers.includes(target);
  }

  return !discount.targetCreditPackages?.length
    || discount.targetCreditPackages.some((id) => String(id) === String(target));
}

export function bestDiscountPercent(discounts, category, target) {
  return bestDiscountDetails(discounts, category, target).discountPercent;
}

export function bestDiscountDetails(discounts, category, target) {
  const applicable = discounts.filter((discount) => appliesToTarget(discount, category, target));
  const discountPercent = applicable
    .reduce((best, discount) => Math.max(best, Number(discount.discountPercent) || 0), 0);
  if (!discountPercent) {
    return { discountPercent: 0, discountLabel: '', discountExpiresAt: null };
  }

  const bestOffers = applicable.filter((discount) => Number(discount.discountPercent) === discountPercent);
  const discountExpiresAt = bestOffers.some((discount) => !discount.expiresAt)
    ? null
    : bestOffers.reduce((latest, discount) => (
      !latest || new Date(discount.expiresAt) > latest
        ? new Date(discount.expiresAt)
        : latest
    ), null);
  const bestOffer = bestOffers.find((discount) => (
    discountExpiresAt
      ? new Date(discount.expiresAt).getTime() === discountExpiresAt.getTime()
      : !discount.expiresAt
  )) || bestOffers[0];

  return {
    discountPercent,
    discountLabel: bestOffer.label || '',
    discountExpiresAt,
  };
}

export function applyPercentOff(amount, percent) {
  const numericAmount = Number(amount);
  const numericPercent = Number(percent);
  if (!Number.isFinite(numericAmount) || numericAmount < 0) {
    throw new TypeError('Discount amount must be a non-negative number.');
  }
  if (!Number.isFinite(numericPercent) || numericPercent < 0 || numericPercent > 100) {
    throw new TypeError('Discount percent must be between 0 and 100.');
  }
  return Math.round(numericAmount * (100 - numericPercent) / 100);
}

export function withCreditPackageDiscounts(packages, discounts) {
  return packages.map((creditPackage) => {
    const discount = bestDiscountDetails(discounts, 'credit_package', creditPackage._id);
    return {
      ...creditPackage,
      originalPriceCents: creditPackage.priceCents,
      priceCents: applyPercentOff(creditPackage.priceCents, discount.discountPercent),
      ...discount,
    };
  });
}
