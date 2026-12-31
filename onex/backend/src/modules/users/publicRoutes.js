import express from 'express';
import mongoose from 'mongoose';
import User from '../../models/User.js';
import PromoCode from '../../models/PromoCode.js';
import profileActivityRoutes from './profileActivityRoutes.js';
import { applyContactMask } from '../../common/utils/contactPrivacy.js';
import { getLiveMembership } from '../membership/membershipService.js';
import { MEMBERSHIP_TIERS } from '../membership/membershipCatalog.js';

// Tier name for profiles whose plan includes the profile badge perk, else ''.
const publicMembershipPresentation = async (user) => {
  const membership = await getLiveMembership(user._id);
  const perks = membership ? MEMBERSHIP_TIERS[membership.tier]?.perks : null;
  const isProvider = user.role !== 'admin' && user.accountType !== 'client';
  const promotionBadge = Boolean(isProvider && perks?.promotionBadge);
  const promotionCardStyle = Boolean(isProvider && perks?.promotionCardStyle);
  return {
    membershipTier: perks?.profileBadge ? membership.tier : '',
    badgeType: promotionBadge ? 'blue' : user.badgeType || '',
    membershipPerks: { promotionBadge, promotionCardStyle },
  };
};

const router = express.Router();

// Last-active is opt-in: only exposed when the member enabled showLastActive.
// Contact details are left out of list endpoints entirely; single-profile
// endpoints send masked versions (see contactPrivacy.js).
const PRIVATE_FIELDS = '-password -resetPasswordToken -resetPasswordExpires -email -phoneNumber -lastActiveAt -lastLogin -lastLogoutAt';

const normalizeUsername = (value = '') => String(value).trim().toLowerCase();
const escapeRegex = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET currently promoted users (public, no auth)
router.get('/promoted', async (req, res) => {
  try {
    const now = new Date();

    const promoCodes = await PromoCode.find({
      isActive: true,
      redemptions: { $elemMatch: { expiresAt: { $gt: now } } },
    }).select('redemptions');

    const expiryByUserId = new Map();

    promoCodes.forEach((promo) => {
      const redemptions = Array.isArray(promo.redemptions) ? promo.redemptions : [];
      redemptions.forEach((entry) => {
        if (!entry?.userId || !entry?.expiresAt) return;
        const expiresAt = new Date(entry.expiresAt);
        if (Number.isNaN(expiresAt.getTime()) || expiresAt <= now) return;
        const key = entry.userId.toString();
        const current = expiryByUserId.get(key);
        if (!current || expiresAt > current) {
          expiryByUserId.set(key, expiresAt);
        }
      });
    });

    const directlyPromoted = await User.find({
      activePromoExpiry: { $gt: now },
      status: { $ne: 'suspended' },
    }).select(PRIVATE_FIELDS);

    directlyPromoted.forEach((user) => {
      const key = String(user._id);
      const expiresAt = new Date(user.activePromoExpiry);
      const current = expiryByUserId.get(key);
      if (!current || expiresAt > current) {
        expiryByUserId.set(key, expiresAt);
      }
    });

    const promotedUserIds = [...expiryByUserId.keys()];
    if (promotedUserIds.length === 0) {
      return res.status(200).json({ success: true, data: [] });
    }

    const users = await User.find({
      _id: { $in: promotedUserIds },
      status: { $ne: 'suspended' },
    }).select(PRIVATE_FIELDS);

    const promotedUsers = users
      .map((user) => {
        const obj = user.toObject();
        const expiresAt = expiryByUserId.get(String(user._id));
        return {
          ...obj,
          activePromoExpiry: expiresAt ? expiresAt.toISOString() : obj.activePromoExpiry,
        };
      })
      .sort((a, b) => new Date(a.activePromoExpiry) - new Date(b.activePromoExpiry));

    return res.status(200).json({ success: true, data: promotedUsers });
  } catch (err) {
    console.error('❌ Failed to fetch promoted users', err);
    return res.status(500).json({ error: 'Failed to fetch promoted users' });
  }
});

// GET top-6 providers ranked by posts + comments on posts + reviews
router.get('/popular', async (req, res) => {
  try {
    const ranked = await User.aggregate([
      { $match: { role: 'user', status: { $ne: 'suspended' } } },

      // Count posts by this user
      { $lookup: {
        from: 'posts',
        let: { uid: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$userId', '$$uid'] } } },
          { $project: { _id: 1 } },
        ],
        as: '_posts',
      }},
      { $addFields: { postCount: { $size: '$_posts' } } },

      // Count reviews targeting this user
      { $lookup: {
        from: 'reviews',
        let: { uid: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$targetUserId', '$$uid'] } } },
          { $project: { _id: 1 } },
        ],
        as: '_reviews',
      }},
      { $addFields: { reviewCount: { $size: '$_reviews' } } },

      // Count comments on this user's posts
      { $lookup: {
        from: 'comments',
        let: { postIds: '$_posts._id' },
        pipeline: [
          { $match: { $expr: { $in: ['$postId', '$$postIds'] } } },
          { $count: 'total' },
        ],
        as: '_commentData',
      }},
      { $addFields: {
        commentCount: { $ifNull: [{ $arrayElemAt: ['$_commentData.total', 0] }, 0] },
      }},

      // Score: each post=1pt, each comment=2pt, each review=3pt
      { $addFields: {
        score: { $add: [
          '$postCount',
          { $multiply: ['$commentCount', 2] },
          { $multiply: ['$reviewCount', 3] },
        ]},
      }},

      { $sort: { score: -1 } },
      { $limit: 6 },
      { $project: {
        password: 0, email: 0, phoneNumber: 0, lastActiveAt: 0, lastLogin: 0, lastLogoutAt: 0,
        resetPasswordToken: 0, resetPasswordExpires: 0,
        _posts: 0, _reviews: 0, _commentData: 0,
      }},
    ]);

    res.status(200).json(ranked);
  } catch (err) {
    console.error('❌ Failed to fetch popular providers', err);
    res.status(500).json({ error: 'Failed to fetch popular providers' });
  }
});

// Public activity tabs for a profile (forum activity, library, reviews, comments)
router.use('/id/:userId', profileActivityRoutes);

// GET user by id (public, no auth)
router.get('/id/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ error: 'Invalid user id' });
    }
    const user = await User.findById(userId).select(
      '-password -resetPasswordToken -resetPasswordExpires -lastLogin -lastLogoutAt'
    );
    if (!user) return res.status(404).json({ error: 'User not found' });
    const profile = applyContactMask(user.toObject());
    if (!profile.showLastActive) delete profile.lastActiveAt;
    return res.status(200).json({ ...profile, ...(await publicMembershipPresentation(profile)) });
  } catch (err) {
    console.error('❌ Failed to fetch user by id', err);
    return res.status(500).json({ error: 'Failed to fetch user' });
  }
});

// GET user by username (public, no auth)
router.get('/:username', async (req, res) => {
  try {
    const username = normalizeUsername(req.params.username);
    if (!username) {
      return res.status(400).json({ error: 'Username is required' });
    }
    const user = await User.findOne({
      username: { $regex: `^${escapeRegex(username)}$`, $options: 'i' },
    }).select('-password -resetPasswordToken -resetPasswordExpires -lastLogin -lastLogoutAt');
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    const profile = applyContactMask(user.toObject());
    if (!profile.showLastActive) delete profile.lastActiveAt;
    return res.status(200).json({ ...profile, ...(await publicMembershipPresentation(profile)) });
  } catch (err) {
    console.error('❌ Failed to fetch user by username', err);
    return res.status(500).json({ error: 'Failed to fetch user' });
  }
});

// GET all users (public, no auth)
router.get('/', async (req, res) => {
  try {
    const users = await User.find({ role: 'user', status: { $ne: 'suspended' } }).select(PRIVATE_FIELDS);
    res.status(200).json(users);
  } catch (err) {
    console.error('❌ Failed to fetch users', err);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

export default router;
