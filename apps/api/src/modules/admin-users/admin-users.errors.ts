import { HttpStatus } from '@nestjs/common';
import { AppError, ConflictError } from '../../common/errors/app-error.js';

export class EmailInUseError extends ConflictError {
  constructor() {
    super('EMAIL_IN_USE', 'An admin account with this email already exists (it may be deleted).');
  }
}

export class LastOwnerError extends ConflictError {
  constructor() {
    super('LAST_OWNER', 'At least one active Owner must remain. Make someone else an Owner first.');
  }
}

export class OwnAccessChangeError extends ConflictError {
  constructor() {
    super(
      'CANNOT_CHANGE_OWN_ACCESS',
      'You cannot change your own role, deactivate, delete or reset your own account here. Ask another Owner.',
    );
  }
}

export class UnknownRoleError extends AppError {
  constructor() {
    super('VALIDATION_FAILED', 'The request contains invalid data.', HttpStatus.UNPROCESSABLE_ENTITY, [
      { path: 'roleKey', message: 'This role does not exist.' },
    ]);
  }
}
