import { HttpStatus } from '@nestjs/common';
import { AppError } from '../errors/app-error.js';
import type { ContentStatus } from '../content/schemas.js';

export class PublishForbiddenError extends AppError {
  constructor() {
    super('FORBIDDEN', 'Publishing or unpublishing needs the "content.publish" permission.', HttpStatus.FORBIDDEN);
  }
}

/**
 * Changing whether content is published needs `content.publish` (Phase 12; pages already use
 * separate publish endpoints). Creating a draft, or saving with the status unchanged — the admin
 * forms always send the status — needs only the write permission.
 *
 * @param current the status before the change, or null when the item is being created
 */
export function assertStatusChangeAllowed(canPublish: boolean, next: ContentStatus | undefined, current: ContentStatus | null): void {
  if (canPublish || next === undefined) return;
  if (current === null ? next === 'DRAFT' : next === current) return;
  throw new PublishForbiddenError();
}
