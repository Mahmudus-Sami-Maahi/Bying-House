import { HttpStatus } from '@nestjs/common';
import { AppError } from '../../common/errors/app-error.js';

/**
 * One message for every failed sign-in: wrong email, wrong password, locked,
 * inactive or deleted account. Telling them apart would let an attacker find
 * valid admin emails or learn that an account is locked.
 */
export class InvalidCredentialsError extends AppError {
  constructor() {
    super(
      'INVALID_CREDENTIALS',
      'Email or password is incorrect, or the account is temporarily locked. Please try again later.',
      HttpStatus.UNAUTHORIZED,
    );
  }
}

export class UnauthenticatedError extends AppError {
  constructor() {
    super('UNAUTHENTICATED', 'Please sign in to continue.', HttpStatus.UNAUTHORIZED);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to do this.') {
    super('FORBIDDEN', message, HttpStatus.FORBIDDEN);
  }
}

export class WeakPasswordError extends AppError {
  constructor(problems: string[], path = 'password') {
    super(
      'PASSWORD_TOO_WEAK',
      'The password does not meet the password rules.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      problems.map((message) => ({ path, message })),
    );
  }
}

export class WrongCurrentPasswordError extends AppError {
  constructor() {
    super('WRONG_CURRENT_PASSWORD', 'The current password is incorrect.', HttpStatus.UNPROCESSABLE_ENTITY, [
      {
        path: 'currentPassword',
        message: 'The current password is incorrect.',
      },
    ]);
  }
}
