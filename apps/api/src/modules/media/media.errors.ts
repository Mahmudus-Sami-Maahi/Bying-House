import { HttpStatus } from '@nestjs/common';
import { AppError } from '../../common/errors/app-error.js';

/** An image id in a request does not exist (or the image was deleted). */
export class UnknownMediaError extends AppError {
  constructor(field: string) {
    super('VALIDATION_FAILED', 'The request contains invalid data.', HttpStatus.UNPROCESSABLE_ENTITY, [
      { path: field, message: 'This image does not exist (it may have been deleted).' },
    ]);
  }
}
