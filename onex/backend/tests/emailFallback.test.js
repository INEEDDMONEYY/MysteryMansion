import { jest } from '@jest/globals';
import env from '../src/config/env.js';
import AdminSettings from '../src/models/AdminSettings.js';
import { sendEmail } from '../src/common/utils/unosend.js';

const message = { to: 'someonetothinkabout@gmail.com', subject: 'Hello', html: '<p>Hi</p>' };
const realFetch = global.fetch;
const saved = {};
const previousForced = process.env.EMAIL_FORCE_PROVIDER;

beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(AdminSettings, 'findOne').mockReturnValue({
    select: () => ({ lean: async () => null }),
  });
  for (const key of ['UNOSEND_API_KEY', 'MAILGUN_API_KEY', 'MAILGUN_DOMAIN', 'MAILGUN_BASE_URL', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) saved[key] = env[key];
});

beforeEach(() => {
  Object.assign(env, {
    UNOSEND_API_KEY: 'uno-test',
    MAILGUN_API_KEY: 'mg-test',
    MAILGUN_DOMAIN: 'mysterymansion.app',
    MAILGUN_BASE_URL: 'https://api.mailgun.net',
    CLOUDFLARE_API_TOKEN: 'cf-test',
    CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
  });
  delete process.env.EMAIL_FORCE_PROVIDER;
});

afterAll(() => {
  global.fetch = realFetch;
  Object.assign(env, saved);
  if (previousForced === undefined) delete process.env.EMAIL_FORCE_PROVIDER;
  else process.env.EMAIL_FORCE_PROVIDER = previousForced;
  jest.restoreAllMocks();
});

const json = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });

test('uses Unosend when it succeeds', async () => {
  global.fetch = jest.fn(async () => json(200, { id: 'uno_1' }));
  const result = await sendEmail(message);
  expect(result).toMatchObject({ provider: 'unosend', id: 'uno_1' });
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(global.fetch.mock.calls[0][0]).toBe('https://api.unosend.co/emails');
  expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({
    from: 'TopEscortNetwork <no-reply@topescortnetwork.com>',
    to: [message.to],
    subject: message.subject,
    html: message.html,
  });
});

test('falls back to Cloudflare when Unosend errors', async () => {
  const cfResult = { delivered: [message.to], queued: [], permanent_bounces: [] };
  global.fetch = jest.fn(async (url) => (String(url).includes('unosend')
    ? json(404, { error: 'not found' })
    : json(200, { success: true, result: cfResult })));

  const result = await sendEmail(message);
  expect(result).toMatchObject({ provider: 'cloudflare', ...cfResult });

  const [url, init] = global.fetch.mock.calls[1];
  expect(url).toBe(`https://api.cloudflare.com/client/v4/accounts/${'a'.repeat(32)}/email/sending/send`);
  expect(init.headers.Authorization).toBe('Bearer cf-test');
  expect(JSON.parse(init.body)).toEqual({
    from: { address: 'no-reply@topescortnetwork.com', name: 'TopEscortNetwork' },
    to: [message.to], subject: message.subject, html: message.html,
  });
});

test('falls back to Cloudflare when Unosend throws (network/timeout)', async () => {
  const cfResult = { delivered: [], queued: [message.to], permanent_bounces: [] };
  global.fetch = jest.fn(async (url) => {
    if (String(url).includes('unosend')) throw new Error('timeout');
    return json(200, { success: true, result: cfResult });
  });
  await expect(sendEmail(message)).resolves.toMatchObject({ provider: 'cloudflare', ...cfResult });
});

test('does not use Cloudflare if credentials are incomplete', async () => {
  env.CLOUDFLARE_API_TOKEN = undefined;
  global.fetch = jest.fn(async () => json(503, { error: 'down' }));
  await expect(sendEmail(message)).rejects.toThrow('Unosend API error 503');
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test('EMAIL_FORCE_PROVIDER=mailgun explicitly selects Mailgun', async () => {
  process.env.EMAIL_FORCE_PROVIDER = 'mailgun';
  global.fetch = jest.fn(async () => json(200, { id: 'mg_3' }));
  await expect(sendEmail(message)).resolves.toMatchObject({ provider: 'mailgun' });
  expect(String(global.fetch.mock.calls[0][0])).toContain('mailgun');
});

test('EMAIL_FORCE_PROVIDER=unosend skips Cloudflare fallback', async () => {
  process.env.EMAIL_FORCE_PROVIDER = 'unosend';
  global.fetch = jest.fn(async () => json(503, { error: 'down' }));
  await expect(sendEmail(message)).rejects.toThrow('Unosend API error 503');
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test('successful Unosend remains primary when Cloudflare is configured', async () => {
  global.fetch = jest.fn(async () => json(200, { id: 'uno_primary' }));
  await expect(sendEmail(message)).resolves.toMatchObject({ provider: 'unosend', id: 'uno_primary' });
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(global.fetch.mock.calls[0][0]).toBe('https://api.unosend.co/emails');
});

test('surfaces Cloudflare failure when both providers fail', async () => {
  global.fetch = jest.fn(async (url) => (String(url).includes('unosend')
    ? json(503, { error: 'Unosend unavailable' })
    : json(502, { success: false, errors: [{ code: 1, message: 'Cloudflare unavailable' }] })));
  await expect(sendEmail(message)).rejects.toThrow('Cloudflare Email API error 502');
  expect(global.fetch).toHaveBeenCalledTimes(2);
});

test.each(['delivered', 'queued'])('Cloudflare accepts %s recipients and preserves the message', async (status) => {
  process.env.EMAIL_FORCE_PROVIDER = 'cloudflare';
  env.CLOUDFLARE_API_TOKEN = 'cf-test';
  const result = { delivered: [], queued: [], permanent_bounces: [], [status]: [message.to] };
  global.fetch = jest.fn(async () => json(200, { success: true, result }));
  await expect(sendEmail(message)).resolves.toMatchObject({ provider: 'cloudflare', ...result });
  expect(global.fetch).toHaveBeenCalledTimes(1);
  const [url, init] = global.fetch.mock.calls[0];
  expect(url).toBe(`https://api.cloudflare.com/client/v4/accounts/${'a'.repeat(32)}/email/sending/send`);
  expect(init.headers.Authorization).toBe('Bearer cf-test');
  expect(JSON.parse(init.body)).toEqual({
    from: { address: 'no-reply@topescortnetwork.com', name: 'TopEscortNetwork' },
    to: [message.to], subject: message.subject, html: message.html,
  });
});

test('Cloudflare API failures surface without falling back to another provider', async () => {
  process.env.EMAIL_FORCE_PROVIDER = 'cloudflare';
  env.CLOUDFLARE_API_TOKEN = 'cf-test';
  global.fetch = jest.fn(async () => json(403, {
    success: false, errors: [{ code: 10105, message: 'not_entitled' }],
  }));
  await expect(sendEmail(message)).rejects.toThrow('Cloudflare Email API error 403: 10105: not_entitled');
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test.each([
  { delivered: [], queued: [], permanent_bounces: [message.to] },
  { delivered: [], queued: [], permanent_bounces: [] },
  {},
])('Cloudflare does not treat rejected or malformed delivery results as success', async (result) => {
  process.env.EMAIL_FORCE_PROVIDER = 'cloudflare';
  env.CLOUDFLARE_API_TOKEN = 'cf-test';
  global.fetch = jest.fn(async () => json(200, { success: true, result }));
  await expect(sendEmail(message)).rejects.toThrow('Cloudflare Email');
});

test('Cloudflare requires an account ID before sending', async () => {
  process.env.EMAIL_FORCE_PROVIDER = 'cloudflare';
  env.CLOUDFLARE_API_TOKEN = 'cf-test';
  env.CLOUDFLARE_ACCOUNT_ID = undefined;
  global.fetch = jest.fn();
  await expect(sendEmail(message)).rejects.toThrow('CLOUDFLARE_ACCOUNT_ID');
  expect(global.fetch).not.toHaveBeenCalled();
});
