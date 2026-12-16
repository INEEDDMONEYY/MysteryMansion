import { jest } from '@jest/globals';

const sendEmail = jest.fn();
jest.unstable_mockModule('../src/common/utils/unosend.js', () => ({
  sendEmail,
  FROM_ADDRESS: 'TopEscortNetwork <no-reply@example.test>',
}));

const { sendEmailChangeNotification } = await import('../src/common/services/emailService.js');

beforeEach(() => {
  sendEmail.mockClear();
});

test('sends an account email-change notice to the new address', async () => {
  await sendEmailChangeNotification({ to: 'new@example.test', username: '<Member>' });

  expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({
    to: 'new@example.test',
    subject: 'Your TopEscortNetwork account email was changed',
    html: expect.stringContaining('&lt;Member&gt;'),
  }));
  expect(sendEmail.mock.calls[0][0].html).toContain('new@example.test');
});
