import { EMAIL_CATEGORIES } from './notificationPreferences.js';

const nodeRequire = process.getBuiltinModule('module').createRequire(import.meta.url);
const sanitizeHtml = nodeRequire('sanitize-html');

const EMAIL_ALLOWED_TAGS = [
  'a', 'b', 'br', 'div', 'em', 'h1', 'h2', 'h3', 'h4',
  'hr', 'i', 'img', 'li', 'ol', 'p', 'span', 'strong', 'u', 'ul',
];

const EMAIL_ALLOWED_ATTRIBUTES = {
  a: ['href', 'name', 'rel', 'target'],
  img: ['src', 'alt', 'width', 'height', 'style'],
};

function isTrustedImageUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'res.cloudinary.com';
  } catch {
    return false;
  }
}

export function sanitizeAdminEmailHtml(html) {
  return sanitizeHtml(String(html || ''), {
    allowedTags: EMAIL_ALLOWED_TAGS,
    allowedAttributes: EMAIL_ALLOWED_ATTRIBUTES,
    allowedSchemes: ['https', 'mailto'],
    allowedSchemesByTag: { img: ['https'] },
    allowedStyles: {
      img: {
        'max-width': [/^100%$/],
        height: [/^auto$/],
        display: [/^block$/],
      },
    },
    allowProtocolRelative: false,
    exclusiveFilter: (frame) => frame.tag === 'img' && !isTrustedImageUrl(frame.attribs.src),
    transformTags: {
      a: (tagName, attributes) => ({
        tagName,
        attribs: {
          ...attributes,
          ...(attributes.target === '_blank' ? { rel: 'noopener noreferrer' } : {}),
        },
      }),
      img: (tagName, attributes) => ({
        tagName,
        attribs: {
          ...attributes,
          style: 'max-width:100%;height:auto;display:block;',
        },
      }),
    },
  });
}

export function plainTextToEmailHtml(message) {
  return String(message || '')
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('');
}

export function hasEmailContent(html) {
  const content = String(html || '');
  return /<img\b/i.test(content)
    || Boolean(content.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim());
}

export function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getAdminEmailCategory(emailType) {
  return emailType === 'normal' ? EMAIL_CATEGORIES.ENGAGEMENT : EMAIL_CATEGORIES.PROMOTIONAL;
}
