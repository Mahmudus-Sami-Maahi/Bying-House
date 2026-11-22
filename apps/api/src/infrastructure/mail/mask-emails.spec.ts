import { describe, expect, it } from 'vitest';
import { maskEmails } from './outbox.service.js';

describe('maskEmails (outbox log lines)', () => {
  it('masks addresses an SMTP server quotes back', () => {
    expect(maskEmails('550 5.1.1 <anna.berg+x@example.co.uk>: Recipient address rejected')).toBe(
      '550 5.1.1 <a***@example.co.uk>: Recipient address rejected',
    );
    expect(maskEmails('to b@x.io and c.d@y.com')).toBe('to b***@x.io and c***@y.com');
  });

  it('leaves text without addresses alone', () => {
    expect(maskEmails('connect ECONNREFUSED 127.0.0.1:587')).toBe('connect ECONNREFUSED 127.0.0.1:587');
  });
});
