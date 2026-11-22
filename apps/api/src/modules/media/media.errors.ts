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

/** "Delete anyway" cannot remove a style's photo: a style always has one (Phase 12+). */
export class StylePhotoError extends AppError {
  constructor(styles: string[]) {
    super(
      'MEDIA_STYLE_PHOTO',
      `This image is the photo of ${styles.length === 1 ? 'a style' : `${styles.length} styles`}. A style needs a photo: choose another one for it, or delete the style, then delete this image.`,
      HttpStatus.CONFLICT,
      styles.map((label) => ({ path: 'style', message: label })),
    );
  }
}

/** "Delete anyway" would change places the admin may not edit. */
export class MediaPlacesForbiddenError extends AppError {
  constructor(places: { permission: string; label: string }[]) {
    super(
      'FORBIDDEN',
      'This image is used in places your role cannot edit, so it cannot be removed from them.',
      HttpStatus.FORBIDDEN,
      places.map((p) => ({ path: p.permission, message: p.label })),
    );
  }
}
