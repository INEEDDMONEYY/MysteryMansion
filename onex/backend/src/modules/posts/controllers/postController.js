// backend/controllers/postController.js
import Post from '../../../models/Post.js';
import { applyContactMask } from '../../../common/utils/contactPrivacy.js';
import Comment from '../../../models/Comment.js';
import User from '../../../models/User.js';
import cloudinary from '../../../common/utils/cloudinary.js';
import streamifier from 'streamifier';
import env from '../../../config/env.js';
import {
  normalizeLocation,
  parseLocationString,
  reverseGeocode,
  hasLocation,
  exactMatch,
} from '../../../common/utils/locationNormalizer.js';
import { createNotification } from '../../notifications/notificationController.js';
import { sendAccountActivityEmail } from '../../../common/utils/sendAccountActivityEmail.js';
import { uploadBackupCopy } from '../../../common/utils/backupStorage.js';
import { awardCredits } from '../../credits/creditEarnService.js';
import { syncRpInBackground } from '../../progression/rpEngine.js';
import {
  attachMembershipDisplayPerks,
  consumeBoost,
  notifyBoostApplied,
} from '../../membership/membershipService.js';
import { BOOST_DURATION_MS } from '../../membership/membershipCatalog.js';
import { orderBoostedFirst } from '../postBoost.js';
import { detectMediaKind } from '../mediaKind.js';
import { cloudinaryImageUploadOptions } from '../../../common/utils/cloudinaryImage.js';

// Maps the account-level gender (set on the user's profile) to the post-level
// gender enum, used as a fallback when a post itself doesn't specify one.
const ACCOUNT_GENDER_TO_POST_GENDER = {
  'Woman escort': 'female',
  'Man escort': 'male',
  'TS escort': 'ts',
};

// Author fields shown on cards/feeds.
export const AUTHOR_LIST_FIELDS =
  'username bio profilePic age availability incallPrice outcallPrice overnightPrice flyOutPrice gender activePromoExpiry createdAt badgeType location accountType role';

// Post details also show the author's profile details (body type, height, ...).
// phoneNumber/email are selected only so they can be masked before sending.
const AUTHOR_DETAIL_FIELDS = `${AUTHOR_LIST_FIELDS} phoneNumber email catersTo bodyType height weight ethnicity cupSize hairColor eyeColor tourSchedule activities showLastActive lastActiveAt`;

// Last-active is opt-in; never expose it unless the author enabled it.
const stripPrivateAuthorFields = (postDoc) => {
  if (!postDoc) return postDoc;
  const post = typeof postDoc.toObject === 'function' ? postDoc.toObject() : postDoc;
  if (post.userId && typeof post.userId === 'object') {
    if (!post.userId.showLastActive) delete post.userId.lastActiveAt;
    applyContactMask(post.userId);
  }
  return post;
};

/**
 * Works out where a post is being made from, most reliable source first:
 * device coordinates (reverse-geocoded server-side) -> location the client
 * already detected -> the location on the author's profile.
 */
async function resolvePostLocation(body = {}, user = {}) {
  if (body.latitude !== undefined && body.longitude !== undefined) {
    const geocoded = await reverseGeocode(body.latitude, body.longitude);
    if (geocoded) return geocoded;
  }

  const fromClient = normalizeLocation({ city: body.city, state: body.state, country: body.country });
  if (hasLocation(fromClient)) return fromClient;

  return normalizeLocation(parseLocationString(user?.location));
}

// "body-rubs" -> /^\s*body[^a-z0-9]+rubs\s*$/i, matching "Body Rubs", "body_rubs", etc.
const categorySlugMatcher = (value) => {
  const parts = String(value || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (!parts.length) return null;
  const pattern = parts
    .map((part) => (part === 'and' ? '(?:and|&)' : part))
    .join('[^a-z0-9]+');
  return new RegExp(`^\\s*${pattern}\\s*$`, 'i');
};

const normalizeCategories = ({ categories, category }) => {
  const rawCategories = Array.isArray(categories)
    ? categories
    : typeof categories === 'string'
      ? [categories]
      : [];

  const cleaned = rawCategories
    .map((value) => String(value || '').trim())
    .filter(Boolean);

  if (!cleaned.length && category?.trim()) {
    cleaned.push(category.trim());
  }

  if (!cleaned.length) {
    cleaned.push('uncategorized');
  }

  return Array.from(new Set(cleaned));
};

// ---------------- Create a new post ----------------
export async function createPost(req, res) {
  try {
    if (!req.user?._id) return res.status(401).json({ error: 'Unauthorized' });

    const { category, categories, gender } = req.body;
    const postType = req.body.postType === 'profile' ? 'profile' : 'listing';
    const title = String(req.body.title || '').trim();
    const description = String(req.body.description || '').trim();

    if (postType === 'listing' && (!title || !description))
      return res.status(400).json({ error: 'Title and description required' });

    const promoExpiry = req.user.activePromoExpiry ? new Date(req.user.activePromoExpiry) : null;
    const hasActivePromo = Boolean(promoExpiry && !Number.isNaN(promoExpiry.getTime()) && promoExpiry > new Date());
    const effectiveCategories = normalizeCategories({ categories, category });
    const effectiveCategory = effectiveCategories[0];
    const location = await resolvePostLocation(req.body, req.user);
    const normalizedGender = ['female', 'male', 'ts'].includes(gender)
      ? gender
      : ACCOUNT_GENDER_TO_POST_GENDER[req.user.gender] || '';

    if (postType === 'profile') {
      return saveProfilePost(req, res, {
        categories: effectiveCategories,
        location,
        gender: normalizedGender,
        hasActivePromo,
        promoExpiry,
      });
    }

    let imageUrls = [];
    let videoUrls = [];
    let imageBackupUrls = [];
    let videoBackupUrls = [];

    const uploadedFiles = Array.isArray(req.files)
      ? req.files
      : [
          ...(Array.isArray(req.files?.media) ? req.files.media : []),
          ...(Array.isArray(req.files?.pictures) ? req.files.pictures : []),
          ...(Array.isArray(req.files?.videos) ? req.files.videos : []),
        ];

    // Images go to Cloudinary (+ a redundant backup copy on Cloudflare R2).
    // Videos go straight to Cloudflare R2 as the primary store, since
    // Cloudinary's moderation has been flagging/removing legitimate videos.
    if (uploadedFiles.length > 0) {
      const uploadPromises = uploadedFiles.map((file) => {
        const isVideo = detectMediaKind(file) === 'video';

        if (isVideo) {
          return uploadBackupCopy({
            buffer: file.buffer,
            folder: 'posts',
            userId: req.user._id,
            originalName: file.originalname,
            contentType: file.mimetype || 'video/mp4',
          }).then((uploaded) => {
            if (!uploaded) throw new Error('Video upload failed: Cloudflare storage is not configured');
            return { url: uploaded.url, backupUrl: '', type: 'video' };
          });
        }

        return new Promise((resolve, reject) => {
          const stream = cloudinary.uploader.upload_stream(
            cloudinaryImageUploadOptions(file, {
              folder: 'posts',
              resource_type: 'auto',
            }),
            async (error, result) => {
              if (error) return reject(error);
              const backup = await uploadBackupCopy({
                buffer: file.buffer,
                folder: 'posts',
                userId: req.user._id,
                originalName: file.originalname,
                contentType: file.mimetype,
              });
              resolve({
                url: result.secure_url,
                backupUrl: backup?.url || '',
                type: 'image',
              });
            }
          );
          stream.on('error', reject);
          streamifier.createReadStream(file.buffer).on('error', reject).pipe(stream);
        }).catch(async (error) => {
          // Cloudinary can refuse uploads (moderation/account restrictions);
          // keep posting working by storing the image on R2 instead.
          console.error('⚠️ Cloudinary image upload failed, storing on R2 instead:', error?.message || error);
          const fallback = await uploadBackupCopy({
            buffer: file.buffer,
            folder: 'posts',
            userId: req.user._id,
            originalName: file.originalname,
            contentType: file.mimetype,
          });
          if (!fallback) throw error;
          return { url: fallback.url, backupUrl: '', type: 'image' };
        });
      });

      const uploadedMedia = await Promise.all(uploadPromises);
      imageUrls = uploadedMedia.filter((m) => m.type === 'image').map((m) => m.url);
      imageBackupUrls = uploadedMedia.filter((m) => m.type === 'image').map((m) => m.backupUrl);
      videoUrls = uploadedMedia.filter((m) => m.type === 'video').map((m) => m.url);
      videoBackupUrls = uploadedMedia.filter((m) => m.type === 'video').map((m) => m.backupUrl);
      console.log('✅ Uploaded images to Cloudinary:', imageUrls);
      console.log('✅ Uploaded videos to Cloudflare R2:', videoUrls);
    }

    const newPost = new Post({
      userId: req.user._id,
      postType,
      title,
      description,
      city: location.city,
      state: location.state,
      country: location.country,
      gender: normalizedGender,
      category: effectiveCategory,
      categories: effectiveCategories,
      pictures: imageUrls,
      videos: videoUrls,
      pictureBackups: imageBackupUrls,
      videoBackups: videoBackupUrls,
      isPromo: hasActivePromo,
      promoExpiresAt: hasActivePromo ? promoExpiry : null,
      // Set badgeType to match the user's badgeType (e.g., 'blue', 'pink', or '')
      badgeType: req.user.badgeType || '',
    });

    const savedPost = await newPost.save();

    awardCredits({ userId: req.user._id, eventKey: 'create_post', refId: String(savedPost._id) });
    syncRpInBackground(req.user._id);

    // Reset inactivity tracking now that the user has posted again.
    await User.findByIdAndUpdate(req.user._id, {
      lastPostAt: savedPost.createdAt,
      lastInactivityEmailDays: 0,
    }).catch((err) => console.error('❌ Failed to update lastPostAt:', err.message));

    const populatedPost = await Post.findById(savedPost._id).populate({
      path: 'userId',
      select: AUTHOR_LIST_FIELDS,
    });

    const responsePost = populatedPost.toObject();
    await attachMembershipDisplayPerks([responsePost]);
    res.status(201).json(responsePost);
  } catch (err) {
    console.error('❌ [createPost] Error:', err);

    const rawMessage = String(err?.message || '').toLowerCase();
    if (
      rawMessage.includes('file size too large') ||
      rawMessage.includes('request entity too large') ||
      err?.http_code === 413
    ) {
      return res.status(413).json({ error: 'Uploaded media exceeds size limits.' });
    }

    if (
      rawMessage.includes('invalid image file') ||
      rawMessage.includes('unsupported') ||
      rawMessage.includes('invalid file')
    ) {
      return res.status(400).json({ error: 'One or more media files are invalid or unsupported.' });
    }

    res
      .status(500)
      .json({ error: 'Failed to create post', details: err.message });
  }
}

// ---------------- Profile posts ----------------
// Each "post profile" creates a new profile post, so members can list their
// profile in several categories or locations; earlier ones are kept. Avatar,
// prices and bio are read live from the author's profile when rendered.
async function saveProfilePost(req, res, { categories, location, gender, hasActivePromo, promoExpiry }) {
  const saved = await new Post({
    title: `${req.user.username || 'Member'}'s profile`,
    description: String(req.user.bio || '').trim(),
    city: location.city,
    state: location.state,
    country: location.country,
    gender,
    category: categories[0],
    categories,
    isPromo: hasActivePromo,
    promoExpiresAt: hasActivePromo ? promoExpiry : null,
    badgeType: req.user.badgeType || '',
    userId: req.user._id,
    postType: 'profile',
  }).save();

  awardCredits({ userId: req.user._id, eventKey: 'create_post', refId: String(saved._id) });
  syncRpInBackground(req.user._id);
  await User.findByIdAndUpdate(req.user._id, {
    lastPostAt: saved.createdAt,
    lastInactivityEmailDays: 0,
  }).catch((err) => console.error('❌ Failed to update lastPostAt:', err.message));

  const populated = await Post.findById(saved._id).populate({ path: 'userId', select: AUTHOR_LIST_FIELDS });
  const responsePost = populated.toObject();
  await attachMembershipDisplayPerks([responsePost]);
  return res.status(201).json(responsePost);
}

// ---------------- Resolve the poster's location ----------------
// Lets the post form show "Posting in <city, state>" before submitting.
export async function resolveLocation(req, res) {
  try {
    const location = await resolvePostLocation(req.query, req.user);
    res.json({ location: hasLocation(location) ? location : null });
  } catch (err) {
    console.error('❌ [resolveLocation] Error:', err);
    res.status(500).json({ error: 'Failed to resolve location' });
  }
}

// ---------------- Get filter options (states + cities from real posts) ----------------
export async function getFilterOptions(req, res) {
  try {
    const raw = await Post.find(
      { state: { $exists: true, $ne: '' } },
      { state: 1, city: 1, country: 1 }
    ).lean();

    // Normalize so "colorado springs, CO" and "Colorado Springs, Colorado"
    // collapse into one entry.
    const stateSet = new Set();
    const citiesByState = {};

    for (const post of raw) {
      const { city, state } = normalizeLocation(post);
      if (!state) continue;
      stateSet.add(state);
      if (!citiesByState[state]) citiesByState[state] = new Set();
      if (city) citiesByState[state].add(city);
    }

    const citiesByStateArr = {};
    for (const [st, set] of Object.entries(citiesByState)) {
      citiesByStateArr[st] = [...set].sort();
    }

    res.json({
      states: [...stateSet].sort(),
      citiesByState: citiesByStateArr,
    });
  } catch (err) {
    console.error('❌ [getFilterOptions] Error:', err);
    res.status(500).json({ error: 'Failed to fetch filter options' });
  }
}

/**
 * Location filter for the feed.
 * - match=near (discovery): everything in the viewer's state/province, falling
 *   back to city, then country, when the broader part is unknown. Results are
 *   ordered with the viewer's own city first.
 * - default (explicit filters): every provided part must match.
 */
const buildLocationFilter = (query) => {
  const loc = normalizeLocation({ city: query.city, state: query.state, country: query.country });

  if (query.match === 'near') {
    if (loc.state) return { filter: { state: exactMatch(loc.state) }, loc };
    if (loc.city) return { filter: { city: exactMatch(loc.city) }, loc };
    if (loc.country) return { filter: { country: exactMatch(loc.country) }, loc };
    return { filter: {}, loc };
  }

  const filter = {};
  if (loc.state) filter.state = exactMatch(loc.state);
  if (loc.city) filter.city = exactMatch(loc.city);
  if (loc.country && !loc.state && !loc.city) filter.country = exactMatch(loc.country);
  return { filter, loc };
};

// ---------------- Get all posts ----------------
export async function getPosts(req, res) {
  try {
    const { userId, gender, category, postType } = req.query;
    const conditions = [];

    if (userId) conditions.push({ userId });
    if (['listing', 'profile'].includes(postType)) {
      conditions.push(
        postType === 'listing'
          ? { postType: { $in: ['listing', null] } }
          : { postType: 'profile' }
      );
    }

    const { filter: locationFilter, loc } = buildLocationFilter(req.query);
    if (Object.keys(locationFilter).length) conditions.push(locationFilter);

    const categoryMatcher = categorySlugMatcher(category);
    if (categoryMatcher) {
      conditions.push({ $or: [{ categories: categoryMatcher }, { category: categoryMatcher }] });
    }

    if (gender && ['female', 'male', 'ts'].includes(gender)) {
      // Many posts predate the per-post gender field or skip it, so also match
      // posts owned by a provider whose profile gender maps to the same value.
      const accountGender = Object.entries(ACCOUNT_GENDER_TO_POST_GENDER)
        .find(([, mapped]) => mapped === gender)?.[0];
      const genderOwnerIds = accountGender
        ? await User.find({ gender: accountGender }).select('_id').lean()
        : [];

      conditions.push({
        $or: [
          { gender },
          { gender: { $in: ['', null] }, userId: { $in: genderOwnerIds.map((u) => u._id) } },
        ],
      });
    }

    const filter = conditions.length ? { $and: conditions } : {};

    let posts = await Post.find(filter)
      .sort({ createdAt: -1 })
      .populate({ path: 'userId', select: AUTHOR_LIST_FIELDS })
      .lean();

    await attachMembershipDisplayPerks(posts);

    if (req.query.match === 'near' && loc.city) {
      const cityRe = exactMatch(loc.city);
      const local = [];
      const rest = [];
      for (const post of posts) (cityRe.test(post.city || '') ? local : rest).push(post);
      posts = [...local, ...rest];
    }

    res.json(orderBoostedFirst(posts));
  } catch (err) {
    console.error('❌ [getPosts] Error:', err);
    res.status(500).json({ error: 'Failed to fetch posts', details: err.message });
  }
}

// ---------------- Get post by ID ----------------
export async function getPostById(req, res) {
  try {
    const post = await Post.findById(req.params.id).populate({
      path: 'userId',
      select: AUTHOR_DETAIL_FIELDS,
    });

    if (!post) return res.status(404).json({ error: 'Post not found' });

    const responsePost = stripPrivateAuthorFields(post);
    await attachMembershipDisplayPerks([responsePost]);
    res.json(responsePost);
  } catch (err) {
    console.error('❌ [getPostById] Error:', err);
    res.status(500).json({ error: 'Failed to fetch post', details: err.message });
  }
}

// ---------------- Boost post ----------------
export async function boostPost(req, res) {
  try {
    const post = await Post.findById(req.params.id).select('userId title boostedUntil').lean();
    if (!post) return res.status(404).json({ error: 'Post not found' });

    const isAdmin = req.user.role === 'admin';
    if (!isAdmin && String(post.userId) !== String(req.user._id)) {
      return res.status(403).json({ error: 'You can only boost your own posts.' });
    }

    if (post.boostedUntil && new Date(post.boostedUntil) > new Date()) {
      return res.status(409).json({ error: 'This post is already boosted.', boostedUntil: post.boostedUntil });
    }

    const used = await consumeBoost(req.user);
    if (!used.ok) {
      return res.status(used.status).json({ error: used.error, upgradeRequired: used.status === 403 });
    }

    const boostedUntil = new Date(Date.now() + BOOST_DURATION_MS);
    await Post.updateOne({ _id: post._id }, { $set: { boostedUntil } });
    notifyBoostApplied(post.userId, 'Post', post.title, boostedUntil, { postId: String(post._id) });

    return res.json({ boostedUntil, boostsRemaining: used.data.boostsRemaining });
  } catch (err) {
    console.error('❌ [boostPost] Error:', err);
    return res.status(500).json({ error: 'Failed to boost post' });
  }
}

// ---------------- Update post ----------------
const EDITABLE_POST_TEXT_FIELDS = ['title', 'description', 'city', 'state', 'country'];

export async function updatePost(req, res) {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found' });

    if (post.userId.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to update this post' });
    }

    // Only content fields are editable. Ownership, post type, media, promo,
    // boost, badge and moderation fields are managed by dedicated endpoints.
    const body = req.body || {};
    const has = (key) => Object.prototype.hasOwnProperty.call(body, key);
    const updateData = {};

    for (const key of EDITABLE_POST_TEXT_FIELDS) {
      if (!has(key)) continue;
      if (body[key] !== null && typeof body[key] !== 'string') {
        return res.status(400).json({ error: `${key} must be text.` });
      }
      updateData[key] = String(body[key] ?? '').trim();
    }

    if (post.postType !== 'profile') {
      if (has('title') && !updateData.title) return res.status(400).json({ error: 'Title cannot be empty.' });
      if (has('description') && !updateData.description) {
        return res.status(400).json({ error: 'Description cannot be empty.' });
      }
    }

    if (has('gender')) updateData.gender = String(body.gender ?? '').trim().toLowerCase();
    if (has('categories')) updateData.categories = body.categories;
    if (has('category')) updateData.category = body.category;

    if (['city', 'state', 'country'].some((key) => Object.prototype.hasOwnProperty.call(updateData, key))) {
      const location = normalizeLocation({
        city: updateData.city ?? post.city,
        state: updateData.state ?? post.state,
        country: updateData.country ?? post.country,
      });
      Object.assign(updateData, location);
    }

    if (Object.prototype.hasOwnProperty.call(updateData, 'categories') || Object.prototype.hasOwnProperty.call(updateData, 'category')) {
      const effectiveCategories = normalizeCategories({
        categories: updateData.categories,
        category: updateData.category,
      });
      updateData.categories = effectiveCategories;
      updateData.category = effectiveCategories[0];
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ error: 'No editable post fields were provided.' });
    }

    const updatedPost = await Post.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true, runValidators: true }
    ).populate({
      path: 'userId',
      select: AUTHOR_LIST_FIELDS,
    });

    const responsePost = updatedPost.toObject();
    await attachMembershipDisplayPerks([responsePost]);
    res.json(responsePost);
  } catch (err) {
    if (err?.name === 'ValidationError' || err?.name === 'CastError') {
      return res.status(400).json({ error: err.message });
    }
    console.error('❌ [updatePost] Error:', err);
    res.status(500).json({ error: 'Failed to update post' });
  }
}

// ---------------- Restore a single flagged/broken media file (admin) ----------------
// Re-uploads a replacement file (images to Cloudinary + R2 backup, videos
// straight to Cloudflare R2) and swaps it into the post's pictures/videos
// array at the given index, so a takedown of one asset doesn't require
// recreating the whole post.
export async function restorePostMedia(req, res) {
  try {
    const { id, mediaType, index } = req.params;
    if (!['pictures', 'videos'].includes(mediaType)) {
      return res.status(400).json({ error: "mediaType must be 'pictures' or 'videos'" });
    }

    const idx = Number(index);
    if (!Number.isInteger(idx) || idx < 0) {
      return res.status(400).json({ error: 'Invalid media index' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'A replacement file is required' });
    }

    const post = await Post.findById(id);
    if (!post) return res.status(404).json({ error: 'Post not found' });

    const urls = post[mediaType] || [];
    if (idx >= urls.length) {
      return res.status(400).json({ error: 'Media index out of range' });
    }

    let primaryUrl;
    let backupUrl = '';

    if (mediaType === 'videos') {
      const uploaded = await uploadBackupCopy({
        buffer: req.file.buffer,
        folder: 'posts',
        userId: post.userId,
        originalName: req.file.originalname,
        contentType: req.file.mimetype,
      });
      if (!uploaded) {
        return res.status(500).json({ error: 'Video upload failed: Cloudflare storage is not configured' });
      }
      primaryUrl = uploaded.url;
    } else {
      const uploadResult = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          cloudinaryImageUploadOptions(req.file, { folder: 'posts', resource_type: 'auto' }),
          (error, result) => (error ? reject(error) : resolve(result))
        );
        stream.on('error', reject);
        streamifier.createReadStream(req.file.buffer).on('error', reject).pipe(stream);
      });
      primaryUrl = uploadResult.secure_url;

      const backup = await uploadBackupCopy({
        buffer: req.file.buffer,
        folder: 'posts',
        userId: post.userId,
        originalName: req.file.originalname,
        contentType: req.file.mimetype,
      });
      backupUrl = backup?.url || '';
    }

    const backupField = mediaType === 'pictures' ? 'pictureBackups' : 'videoBackups';
    if (!Array.isArray(post[backupField])) post[backupField] = [];

    post[mediaType][idx] = primaryUrl;
    post[backupField][idx] = backupUrl;
    post.markModified(mediaType);
    post.markModified(backupField);

    await post.save();
    return res.json({ success: true, post });
  } catch (err) {
    console.error('❌ [restorePostMedia] Error:', err);
    return res.status(500).json({ error: 'Failed to restore media', details: err.message });
  }
}

// ---------------- Delete post ----------------
export async function deletePost(req, res) {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found' });

    if (post.userId.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to delete this post' });
    }

    await Post.findByIdAndDelete(req.params.id);
    res.json({ message: 'Post deleted successfully' });
  } catch (err) {
    console.error('❌ [deletePost] Error:', err);
    res.status(500).json({ error: 'Failed to delete post', details: err.message });
  }
}

// ---------------- Get comments for a post ----------------
export async function getPostComments(req, res) {
  try {
    const { id: postId } = req.params;

    const postExists = await Post.exists({ _id: postId });
    if (!postExists) {
      return res.status(404).json({ error: 'Post not found' });
    }

    const comments = await Comment.find({ postId })
      .populate({ path: 'userId', select: 'username profilePic role' })
      .sort({ createdAt: -1 });

    return res.json(comments);
  } catch (err) {
    console.error('❌ [getPostComments] Error:', err);
    return res.status(500).json({ error: 'Failed to fetch comments', details: err.message });
  }
}

// ---------------- Create comment ----------------
export async function createPostComment(req, res) {
  try {
    const { id: postId } = req.params;
    const userId = req.user?._id;
    const text = String(req.body?.text || '').trim();

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!text) {
      return res.status(400).json({ error: 'Comment text is required' });
    }

    const postExists = await Post.exists({ _id: postId });
    if (!postExists) {
      return res.status(404).json({ error: 'Post not found' });
    }

    const created = await Comment.create({ postId, userId, text });
    const populated = await Comment.findById(created._id).populate({
      path: 'userId',
      select: 'username profilePic role',
    });

    // Notify the post owner (skip if they commented on their own post)
    const post = await Post.findById(postId).select('userId title').lean();
    if (post && String(post.userId) !== String(userId)) {
      awardCredits({ userId, eventKey: 'comment_post', refId: String(created._id) });

      const commenterName = populated.userId?.username || 'Someone';
      const commentPreview = `${text.slice(0, 80)}${text.length > 80 ? '…' : ''}`;
      createNotification({
        audience: 'user',
        type: 'new_comment',
        title: 'New Comment on Your Post',
        message: `${commenterName} commented: "${commentPreview}"`,
        userId: post.userId,
        meta: { postId, commentId: created._id, commenterId: userId },
      }).catch(() => {});

      const owner = await User.findById(post.userId).select('email username status').lean();
      if (owner?.email && owner.status !== 'suspended') {
        sendAccountActivityEmail({
          to: owner.email,
          username: owner.username,
          type: 'new_comment',
          message: `${commenterName} commented on your post: "${commentPreview}"`,
          ctaUrl: `${env.CLIENT_URL}/posts/${postId}`,
        }).catch((err) => console.error('❌ New-comment email failed:', err.message));
      }
    }

    return res.status(201).json(populated);
  } catch (err) {
    console.error('❌ [createPostComment] Error:', err);
    return res.status(500).json({ error: 'Failed to create comment', details: err.message });
  }
}

// ---------------- Update comment ----------------
export async function updatePostComment(req, res) {
  try {
    const { id: postId, commentId } = req.params;
    const userId = req.user?._id;
    const text = String(req.body?.text || '').trim();

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!text) {
      return res.status(400).json({ error: 'Comment text is required' });
    }

    const comment = await Comment.findOne({ _id: commentId, postId });
    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    const isOwner = String(comment.userId) === String(userId);
    const isAdmin = req.user?.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ error: 'Not authorized to edit this comment' });
    }

    comment.text = text;
    await comment.save();

    const populated = await Comment.findById(comment._id).populate({
      path: 'userId',
      select: 'username profilePic role',
    });

    return res.json(populated);
  } catch (err) {
    console.error('❌ [updatePostComment] Error:', err);
    return res.status(500).json({ error: 'Failed to update comment', details: err.message });
  }
}

// ---------------- Delete comment ----------------
export async function deletePostComment(req, res) {
  try {
    const { id: postId, commentId } = req.params;
    const userId = req.user?._id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const comment = await Comment.findOne({ _id: commentId, postId });
    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    const isOwner = String(comment.userId) === String(userId);
    const isAdmin = req.user?.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ error: 'Not authorized to delete this comment' });
    }

    await Comment.findByIdAndDelete(comment._id);
    return res.json({ message: 'Comment deleted successfully' });
  } catch (err) {
    console.error('❌ [deletePostComment] Error:', err);
    return res.status(500).json({ error: 'Failed to delete comment', details: err.message });
  }
}