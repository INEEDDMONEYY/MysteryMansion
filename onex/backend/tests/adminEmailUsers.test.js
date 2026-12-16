import { jest } from '@jest/globals';
import { PassThrough } from 'node:stream';

const sendEmail = jest.fn();
const findUsers = jest.fn();
const findPromoCode = jest.fn();
const uploadStream = jest.fn();
const cloudinaryImageUploadOptions = jest.fn((file, options) => ({
  ...options,
  resource_type: 'image',
  ...(file.originalname.endsWith('.heic') ? { format: 'jpg' } : {}),
}));

jest.unstable_mockModule('../src/models/User.js', () => ({ default: { find: findUsers } }));
jest.unstable_mockModule('../src/models/PromoCode.js', () => ({ default: { findOne: findPromoCode } }));
jest.unstable_mockModule('../src/common/utils/cloudinary.js', () => ({
  default: { uploader: { upload_stream: uploadStream } },
}));
jest.unstable_mockModule('../src/common/utils/cloudinaryImage.js', () => ({
  cloudinaryImageUploadOptions,
  isHeicImage: (file) => /\.hei[cf]$/i.test(file.originalname),
}));
jest.unstable_mockModule('../src/common/utils/unosend.js', () => ({
  sendEmail,
  FROM_ADDRESS: 'TopEscortNetwork <no-reply@example.test>',
}));

const {
  emailUsers,
  previewEmailUsers,
  uploadEmailImage,
} = await import('../src/modules/admin/controllers/emailUsersController.js');

const makeResponse = () => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn(),
});

beforeEach(() => {
  sendEmail.mockReset().mockResolvedValue({});
  findPromoCode.mockReset().mockResolvedValue(null);
  findUsers.mockReset().mockReturnValue({
    select: jest.fn().mockResolvedValue([{ email: 'member@example.test', username: '<Member>' }]),
  });
  uploadStream.mockReset();
  cloudinaryImageUploadOptions.mockClear();
});

test.each([
  ['normal', 'accountEngagementEmails'],
  ['promotional', 'promotionalEmails'],
])('sends %s messages under the matching preference category', async (emailType, category) => {
  const req = {
    body: {
      target: 'individual',
      userIds: ['user-id'],
      emailType,
      subject: 'Update',
      messageHtml: '<p><strong>Hello</strong><script>alert(1)</script></p>',
    },
  };
  const res = makeResponse();

  await emailUsers(req, res);

  expect(res.status).toHaveBeenCalledWith(200);
  expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({
    category,
    to: 'member@example.test',
    html: expect.stringContaining('<strong>Hello</strong>'),
  }));
  const sentHtml = sendEmail.mock.calls[0][0].html;
  expect(sentHtml).not.toContain('<script');
  expect(sentHtml).toContain('&lt;Member&gt;');
  expect(sentHtml).toContain('You can opt out of optional emails');
  expect(sentHtml).toContain('/user/settings#notifications');
});

test('rejects an empty message body before sending', async () => {
  const req = {
    body: {
      target: 'individual',
      userIds: ['user-id'],
      subject: 'Update',
      messageHtml: '<iframe src="https://example.test/embed"></iframe>',
    },
  };
  const res = makeResponse();

  await emailUsers(req, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(sendEmail).not.toHaveBeenCalled();
});

test('previews the sanitized email template and promo code without sending', async () => {
  findPromoCode.mockResolvedValue({ code: 'PREVIEW25', durationDays: 25 });
  const req = {
    body: {
      subject: 'Preview subject',
      emailType: 'promotional',
      accountType: 'client',
      username: '<Member>',
      messageHtml: '<p><strong>Hello</strong><script>alert(1)</script></p>',
      promoCode: 'preview25',
    },
  };
  const res = makeResponse();

  await previewEmailUsers(req, res);

  expect(res.status).toHaveBeenCalledWith(200);
  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
    success: true,
    subject: 'Preview subject',
    emailType: 'promotional',
    accountType: 'client',
    html: expect.stringContaining('PREVIEW25'),
  }));
  const previewHtml = res.json.mock.calls[0][0].html;
  expect(previewHtml).toContain('&lt;Member&gt;');
  expect(previewHtml).toContain('<strong>Hello</strong>');
  expect(previewHtml).not.toContain('<script');
  expect(previewHtml).toContain('You can opt out of optional emails');
  expect(previewHtml).toContain('/client/settings#email-preferences');
  expect(sendEmail).not.toHaveBeenCalled();
});

test('links client recipients to their email preference settings', async () => {
  findUsers.mockReturnValue({
    select: jest.fn().mockResolvedValue([{
      email: 'client@example.test',
      username: 'Client',
      accountType: 'client',
    }]),
  });
  const res = makeResponse();

  await emailUsers({
    body: {
      target: 'individual',
      userIds: ['client-id'],
      emailType: 'promotional',
      subject: 'Update',
      messageHtml: '<p>Hello</p>',
    },
  }, res);

  expect(res.status).toHaveBeenCalledWith(200);
  expect(sendEmail.mock.calls[0][0].html).toContain('/client/settings#email-preferences');
});

test('uploads HEIC email images as browser-compatible Cloudinary JPEGs', async () => {
  const result = { secure_url: 'https://res.cloudinary.com/demo/image/upload/email.jpg', width: 1200, height: 800 };
  uploadStream.mockImplementation((options, callback) => {
    const stream = new PassThrough();
    stream.on('finish', () => callback(null, result));
    expect(options).toEqual({ folder: 'admin_email', resource_type: 'image', format: 'jpg' });
    return stream;
  });
  const req = {
    file: {
      originalname: 'photo.heic',
      mimetype: 'image/heic',
      buffer: Buffer.from('image bytes'),
    },
  };
  const res = makeResponse();

  await uploadEmailImage(req, res);

  expect(res.status).toHaveBeenCalledWith(201);
  expect(res.json).toHaveBeenCalledWith({
    url: result.secure_url,
    width: result.width,
    height: result.height,
  });
  expect(req.file.buffer).toBeNull();
  expect(cloudinaryImageUploadOptions).toHaveBeenCalledWith(req.file, { folder: 'admin_email' });
});
