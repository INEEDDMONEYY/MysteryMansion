import multer from 'multer';
import streamifier from 'streamifier';
import Advertisement from '../../models/Advertisement.js';
import cloudinary from '../../common/utils/cloudinary.js';
import { cloudinaryImageUploadOptions, isHeicImage } from '../../common/utils/cloudinaryImage.js';

const AD_FORMATS = {
  header: ['leaderboard', 'large_leaderboard', 'billboard', 'banner'],
  sidebar: ['medium_rectangle', 'large_rectangle', 'half_page', 'wide_skyscraper', 'skyscraper'],
};

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const allowedImageTypes = /^image\/(jpeg|png|gif|webp|avif|heic|heif)$/i;
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (allowedImageTypes.test(file.mimetype) || isHeicImage(file)) return callback(null, true);
    callback(new Error('Upload a JPEG, PNG, GIF, WebP, AVIF, HEIC, or HEIF image.'));
  },
}).single('image');

function isValidClickUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const url = value.trim();
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

function validateAdvertisement(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const placement = body?.placement;
  const size = body?.size;
  const imageUrl = typeof body?.imageUrl === 'string' ? body.imageUrl.trim() : '';
  const imagePublicId = typeof body?.imagePublicId === 'string' ? body.imagePublicId.trim() : '';
  const clickUrl = typeof body?.clickUrl === 'string' ? body.clickUrl.trim() : '';

  if (!name || name.length > 100) {
    return { error: 'Ad name is required and must be 100 characters or fewer.' };
  }
  if (!AD_FORMATS[placement]?.includes(size)) {
    return { error: 'Select a valid ad size for the chosen placement.' };
  }
  if (!/^https:\/\//i.test(imageUrl)) {
    return { error: 'Upload an ad image before saving.' };
  }
  if (!isValidClickUrl(clickUrl)) {
    return { error: 'Enter a valid http(s) URL or a site path beginning with /.' };
  }
  if (body?.isActive !== undefined && typeof body.isActive !== 'boolean') {
    return { error: 'isActive must be a boolean.' };
  }

  return {
    advertisement: {
      name,
      placement,
      size,
      imageUrl,
      imagePublicId,
      clickUrl,
      isActive: body.isActive !== false,
    },
  };
}

export function parseAdvertisementImageUpload(req, res, next) {
  imageUpload(req, res, (error) => {
    if (!error) return next();
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'Advertisement images must be 8 MB or smaller.'
      : error.message || 'Image upload failed.';
    return res.status(status).json({ success: false, error: message });
  });
}

export async function uploadAdvertisementImage(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'Select an image to upload.' });
    }

    const result = await new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        cloudinaryImageUploadOptions(req.file, { folder: 'advertisements' }),
        (error, uploaded) => (error ? reject(error) : resolve(uploaded)),
      );
      uploadStream.on('error', reject);
      streamifier.createReadStream(req.file.buffer).pipe(uploadStream);
    });

    if (!result?.secure_url || !result?.public_id) {
      throw new Error('Cloudinary returned incomplete image details.');
    }

    req.file.buffer = null;
    return res.status(201).json({
      success: true,
      data: { imageUrl: result.secure_url, imagePublicId: result.public_id },
    });
  } catch (error) {
    console.error('[Advertisements] Image upload failed:', error?.message || error);
    return res.status(502).json({ success: false, error: 'Image upload failed. Please try again.' });
  }
}

export async function getAdminAdvertisements(_req, res) {
  try {
    const advertisements = await Advertisement.find().sort({ placement: 1, createdAt: -1 }).lean();
    return res.json({ success: true, data: advertisements });
  } catch (error) {
    console.error('[Advertisements] Failed to fetch admin ads:', error);
    return res.status(500).json({ success: false, error: 'Failed to load advertisements.' });
  }
}

export async function createAdvertisement(req, res) {
  try {
    const validation = validateAdvertisement(req.body);
    if (validation.error) {
      return res.status(400).json({ success: false, error: validation.error });
    }
    const advertisement = await Advertisement.create(validation.advertisement);
    return res.status(201).json({ success: true, data: advertisement });
  } catch (error) {
    console.error('[Advertisements] Failed to create ad:', error);
    return res.status(500).json({ success: false, error: 'Failed to create advertisement.' });
  }
}

export async function updateAdvertisement(req, res) {
  try {
    const validation = validateAdvertisement(req.body);
    if (validation.error) {
      return res.status(400).json({ success: false, error: validation.error });
    }
    const advertisement = await Advertisement.findByIdAndUpdate(
      req.params.id,
      validation.advertisement,
      { new: true, runValidators: true },
    );
    if (!advertisement) {
      return res.status(404).json({ success: false, error: 'Advertisement not found.' });
    }
    return res.json({ success: true, data: advertisement });
  } catch (error) {
    console.error('[Advertisements] Failed to update ad:', error);
    return res.status(500).json({ success: false, error: 'Failed to update advertisement.' });
  }
}

export async function deleteAdvertisement(req, res) {
  try {
    const advertisement = await Advertisement.findByIdAndDelete(req.params.id);
    if (!advertisement) {
      return res.status(404).json({ success: false, error: 'Advertisement not found.' });
    }
    return res.json({ success: true });
  } catch (error) {
    console.error('[Advertisements] Failed to delete ad:', error);
    return res.status(500).json({ success: false, error: 'Failed to delete advertisement.' });
  }
}

export async function getHomepageAdvertisements(_req, res) {
  try {
    const activeAdvertisements = await Advertisement.find({ isActive: true })
      .select('name placement size imageUrl clickUrl')
      .lean();
    const chooseRandom = (placement) => {
      const candidates = activeAdvertisements.filter((ad) => ad.placement === placement);
      return candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : null;
    };

    return res.json({
      success: true,
      data: {
        header: chooseRandom('header'),
        sidebar: chooseRandom('sidebar'),
      },
    });
  } catch (error) {
    console.error('[Advertisements] Failed to choose homepage ads:', error);
    return res.status(500).json({ success: false, error: 'Failed to load homepage advertisements.' });
  }
}
