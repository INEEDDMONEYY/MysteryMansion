import User from '../../../models/User.js';
import PromoCode from '../../../models/PromoCode.js';
import multer from 'multer';
import streamifier from 'streamifier';
import cloudinary from '../../../common/utils/cloudinary.js';
import { sendEmail, FROM_ADDRESS } from '../../../common/utils/unosend.js';
import env from '../../../config/env.js';
import { cloudinaryImageUploadOptions, isHeicImage } from '../../../common/utils/cloudinaryImage.js';
import {
  escapeHtml,
  getAdminEmailCategory,
  hasEmailContent,
  plainTextToEmailHtml,
  sanitizeAdminEmailHtml,
} from '../../../common/utils/adminEmailContent.js';

const EMAIL_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
const emailImageTypes = /^image\/(jpeg|png|gif|webp|avif|heic|heif)$/i;
const emailImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: EMAIL_IMAGE_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (emailImageTypes.test(file.mimetype) || isHeicImage(file)) return callback(null, true);
    callback(new Error('Upload a JPEG, PNG, GIF, WebP, AVIF, HEIC, or HEIF image.'));
  },
}).single('image');

function getEmailMessage(message, messageHtml) {
  if (messageHtml !== undefined && typeof messageHtml !== 'string') {
    return { error: 'Message body must be HTML text.' };
  }
  if (message !== undefined && typeof message !== 'string') {
    return { error: 'Message body must be text.' };
  }
  if ((messageHtml?.length || message?.length || 0) > 50000) {
    return { error: 'Message body must be 50,000 characters or fewer.' };
  }

  const safeMessage = messageHtml === undefined
    ? plainTextToEmailHtml(message)
    : sanitizeAdminEmailHtml(messageHtml);
  if (!hasEmailContent(safeMessage)) return { error: 'Message body is required.' };
  return { safeMessage };
}

async function getPromoBlock(promoCode) {
  if (!promoCode?.trim()) return '';
  const promoDetails = await PromoCode.findOne({
    code: promoCode.trim().toUpperCase(),
    isActive: true,
  });
  if (!promoDetails) return '';

  return `
    <div style="margin:24px 0;padding:20px 24px;background:#f9f0ff;border-left:4px solid #a855f7;border-radius:8px;">
      <p style="margin:0 0 6px;font-size:13px;color:#7e22ce;font-weight:600;text-transform:uppercase;letter-spacing:.05em;">Exclusive Promo Code</p>
      <p style="margin:0;font-size:28px;font-weight:700;letter-spacing:.15em;color:#111;">${escapeHtml(promoDetails.code)}</p>
      <p style="margin:6px 0 0;font-size:13px;color:#555;">
        Grants <strong>${Number(promoDetails.durationDays)} day${promoDetails.durationDays !== 1 ? 's' : ''}</strong> of promotion.
        Valid for the next available redemption.
      </p>
    </div>
  `;
}

function getEmailPreferencesUrl(accountType) {
  const settingsPath = accountType === 'client'
    ? '/client/settings#email-preferences'
    : '/user/settings#notifications';
  return `${(env.CLIENT_URL || 'https://topescortnetwork.com').replace(/\/+$/, '')}${settingsPath}`;
}

function buildEmailHtml({ username, messageHtml, promoBlock, accountType }) {
  const preferencesUrl = escapeHtml(getEmailPreferencesUrl(accountType));
  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#111;">
      <div style="background:#111;padding:28px 32px;border-radius:12px 12px 0 0;">
        <h1 style="margin:0;font-size:20px;color:#fff;font-weight:700;letter-spacing:-.3px;">
          TopEscortNetwork
        </h1>
      </div>
      <div style="padding:32px;background:#fff;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 12px 12px;">
        <p style="margin:0 0 20px;font-size:15px;color:#555;">Hi ${escapeHtml(username || 'there')},</p>
        <div style="line-height:1.7;color:#333;">${messageHtml}</div>
        ${promoBlock}
        <div style="margin-top:28px;">
          <a
            href="${env.CLIENT_URL || 'https://topescortnetwork.com'}/home"
            style="display:inline-block;background:#111;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600;"
          >
            Visit TopEscortNetwork
          </a>
        </div>
        <hr style="margin:28px 0;border:none;border-top:1px solid #e5e7eb;" />
        <p style="margin:0;font-size:11px;color:#9ca3af;">
          © ${new Date().getFullYear()} TopEscortNetwork. You are receiving this because you have an account on our platform.
        </p>
        <p style="margin:12px 0 0;font-size:11px;line-height:1.6;color:#6b7280;">
          You can opt out of optional emails or update your email preferences at any time in your
          <a href="${preferencesUrl}" style="color:#6b7280;text-decoration:underline;">account settings</a>.
          Essential account and security emails may still be sent.
        </p>
      </div>
    </div>
  `;
}

export function parseEmailImageUpload(req, res, next) {
  emailImageUpload(req, res, (error) => {
    if (!error) return next();
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'Email images must be 8 MB or smaller.'
      : error.message || 'Image upload failed.';
    return res.status(status).json({ error: message });
  });
}

export async function uploadEmailImage(req, res) {
  try {
    if (!req.file) return res.status(400).json({ error: 'Select an image to upload.' });

    const result = await new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        cloudinaryImageUploadOptions(req.file, { folder: 'admin_email' }),
        (error, uploaded) => (error ? reject(error) : resolve(uploaded)),
      );
      uploadStream.on('error', reject);
      const source = streamifier.createReadStream(req.file.buffer);
      source.on('error', reject);
      source.pipe(uploadStream);
    });

    const url = result?.secure_url;
    if (!url) throw new Error('Cloudinary returned no image URL.');
    req.file.buffer = null;
    return res.status(201).json({ url, width: result.width, height: result.height });
  } catch (error) {
    console.error('[emailUsers] image upload failed:', error?.message || error);
    return res.status(502).json({ error: 'Image upload failed. Please try again.' });
  }
}

export const previewEmailUsers = async (req, res) => {
  try {
    const {
      subject,
      message,
      messageHtml,
      promoCode,
      emailType = 'promotional',
      username = 'there',
      accountType = 'provider',
    } = req.body || {};

    if (typeof subject !== 'string' || !subject.trim()) {
      return res.status(400).json({ error: 'Subject is required.' });
    }
    if (subject.length > 150) {
      return res.status(400).json({ error: 'Subject must be 150 characters or fewer.' });
    }
    if (!['normal', 'promotional'].includes(emailType)) {
      return res.status(400).json({ error: 'emailType must be "normal" or "promotional".' });
    }
    if (typeof username !== 'string' || username.length > 100) {
      return res.status(400).json({ error: 'Preview username must be 100 characters or fewer.' });
    }
    if (!['provider', 'client'].includes(accountType)) {
      return res.status(400).json({ error: 'Preview accountType must be "provider" or "client".' });
    }

    const { safeMessage, error } = getEmailMessage(message, messageHtml);
    if (error) return res.status(400).json({ error });

    const promoBlock = await getPromoBlock(promoCode);
    return res.status(200).json({
      success: true,
      subject: subject.trim(),
      emailType,
      accountType,
      html: buildEmailHtml({ username, messageHtml: safeMessage, promoBlock, accountType }),
    });
  } catch (error) {
    console.error('[emailUsers] preview failed:', error?.message || error);
    return res.status(500).json({ error: 'Failed to generate email preview.' });
  }
};

/**
 * POST /api/admin/email-users
 * Send a custom email to all users or a specific set of users.
 *
 * Body:
 *   target      "all" | "individual"
 *   userIds     string[]   (required when target === "individual")
 *   subject     string     (required)
 *   message     string     (legacy plain-text body)
 *   messageHtml string     (sanitized rich-text body)
 *   emailType   "normal" | "promotional"
 *   promoCode   string     (optional — code string, looked up for details)
 */
export const emailUsers = async (req, res) => {
  try {
    const {
      target,
      userIds,
      subject,
      message,
      messageHtml,
      emailType = 'promotional',
      promoCode,
    } = req.body || {};

    if (typeof subject !== 'string' || !subject.trim()) {
      return res.status(400).json({ error: 'Subject is required.' });
    }
    if (subject.length > 150) return res.status(400).json({ error: 'Subject must be 150 characters or fewer.' });
    if (!['normal', 'promotional'].includes(emailType)) {
      return res.status(400).json({ error: 'emailType must be "normal" or "promotional".' });
    }
    const { safeMessage, error } = getEmailMessage(message, messageHtml);
    if (error) return res.status(400).json({ error });
    if (!['all', 'individual'].includes(target))
      return res.status(400).json({ error: 'target must be "all" or "individual".' });

    // Resolve recipients
    let recipients = [];
    if (target === 'all') {
      recipients = await User.find({ role: { $ne: 'admin' } }).select('email username accountType');
    } else {
      if (!Array.isArray(userIds) || userIds.length === 0)
        return res.status(400).json({ error: 'userIds is required when target is "individual".' });
      recipients = await User.find({ _id: { $in: userIds } }).select('email username accountType');
    }

    if (recipients.length === 0)
      return res.status(404).json({ error: 'No recipients found.' });

    // Optionally look up the promo code for display details
    const promoBlock = await getPromoBlock(promoCode);

    // Send emails (fire all in parallel, collect results)
    const results = await Promise.allSettled(
      recipients.map((user) =>
        sendEmail({
          category: getAdminEmailCategory(emailType),
          from: FROM_ADDRESS,
          to: user.email,
          subject: subject.trim(),
          html: buildEmailHtml({
            username: user.username,
            messageHtml: safeMessage,
            promoBlock,
            accountType: user.accountType,
          }),
        }),
      ),
    );

    const sent = results.filter((r) => r.status === 'fulfilled' && !r.value?.skipped).length;
    const skipped = results.filter((r) => r.status === 'fulfilled' && r.value?.skipped).length;
    const failures = results.filter((r) => r.status === 'rejected');
    const failed = failures.length;

    failures.forEach((r) => console.error('[emailUsers] send failed:', r.reason?.message || r.reason));
    const errors = [...new Set(failures.map((r) => String(r.reason?.message || r.reason).slice(0, 300)))].slice(0, 3);

    res.status(200).json({
      success: true,
      sent,
      skipped,
      failed,
      errors,
      total: recipients.length,
    });
  } catch (err) {
    console.error('emailUsers error:', err);
    res.status(500).json({ error: 'Server error while sending emails.' });
  }
};
