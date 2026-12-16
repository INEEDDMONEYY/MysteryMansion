import {
  getAdminEmailCategory,
  hasEmailContent,
  plainTextToEmailHtml,
  sanitizeAdminEmailHtml,
} from '../src/common/utils/adminEmailContent.js';
import { EMAIL_CATEGORIES } from '../src/common/utils/notificationPreferences.js';

describe('admin email content', () => {
  it('sanitizes rich text, rejects embeds, and only allows HTTPS Cloudinary images', () => {
    const safeHtml = sanitizeAdminEmailHtml(`
      <p><strong>Hello</strong><script>alert(1)</script></p>
      <a href="javascript:alert(2)" onclick="alert(3)">bad link</a>
      <iframe src="https://www.instagram.com/p/example/embed" onload="alert(4)"></iframe>
      <img src="https://res.cloudinary.com/demo/image/upload/example.jpg" alt="Uploaded image">
      <img src="https://evil.example/example.jpg" alt="External image">
    `);

    expect(safeHtml).toContain('<strong>Hello</strong>');
    expect(safeHtml).toContain('https://res.cloudinary.com/demo/image/upload/example.jpg');
    expect(safeHtml).toContain('max-width:100%');
    expect(safeHtml).not.toContain('instagram.com');
    expect(safeHtml).not.toContain('<script');
    expect(safeHtml).not.toContain('javascript:');
    expect(safeHtml).not.toContain('onload');
    expect(safeHtml).not.toContain('evil.example');
  });

  it('maps normal and promotional mail to their matching recipient preference categories', () => {
    expect(getAdminEmailCategory('normal')).toBe(EMAIL_CATEGORIES.ENGAGEMENT);
    expect(getAdminEmailCategory('promotional')).toBe(EMAIL_CATEGORIES.PROMOTIONAL);
  });

  it('keeps legacy plain-text messages escaped and detects empty rich content', () => {
    expect(plainTextToEmailHtml('<script>alert(1)</script>')).toBe(
      '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>',
    );
    expect(hasEmailContent('<p><br></p>')).toBe(false);
    expect(hasEmailContent('<img src="https://res.cloudinary.com/demo/example.jpg">')).toBe(true);
    expect(hasEmailContent('<iframe src="https://www.instagram.com/p/example/embed"></iframe>')).toBe(false);
  });
});
