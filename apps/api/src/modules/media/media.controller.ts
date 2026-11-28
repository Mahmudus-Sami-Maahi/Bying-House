import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { z } from 'zod';
import type { AuthenticatedAdmin } from '../../common/auth/authenticated-admin.js';
import { CurrentAdmin, Public, RequirePermissions } from '../../common/auth/decorators.js';
import { paginationMetaSchema } from '../../common/http/pagination.js';
import { RawResponse } from '../../common/interceptors/response-envelope.interceptor.js';
import { PERMISSIONS } from '../access-control/permissions.js';
import { uuidParam } from '../auth/auth.schemas.js';
import { MAX_UPLOAD_BYTES } from './image-processing.js';
import {
  listMediaQuery,
  type ListMediaQuery,
  deleteEverywhereResultSchema,
  mediaItemSchema,
  mediaUsageSchema,
  updateMediaSchema,
  type UpdateMediaBody,
  uploadFieldsSchema,
  type UploadFields,
} from './media.schemas.js';
import { MediaService } from './media.service.js';
import { UploadRateLimitGuard } from './upload-rate-limit.guard.js';

const oneItem = z.object({ data: mediaItemSchema });

@ApiTags('Admin: media')
@RequirePermissions(PERMISSIONS.CONTENT_WRITE)
@Controller('admin/media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Get()
  @ApiOperation({ summary: 'List images (newest first; ?deleted=true for recently deleted)', operationId: 'adminListMedia' })
  @ApiOkResponse({ standardSchema: z.object({ data: z.array(mediaItemSchema), meta: paginationMetaSchema }) })
  list(@Query({ schema: listMediaQuery }) query: ListMediaQuery) {
    return this.media.list(query);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.MEDIA_WRITE)
  // Before the interceptor: a throttled upload is refused before its file is read.
  @UseGuards(UploadRateLimitGuard)
  @ApiTooManyRequestsResponse({ description: 'UPLOAD_RATE_LIMITED; see Retry-After' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      // Stops reading at the limit (413), instead of checking after the fact.
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5, parts: 8 },
    }),
  )
  @ApiOperation({
    summary: 'Upload an image (JPEG, PNG, WebP or AVIF, at most 10 MB); stored as WebP',
    operationId: 'adminUploadMedia',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'alt'],
      properties: {
        file: { type: 'string', format: 'binary' },
        alt: { type: 'string', maxLength: 300, description: 'Describes the image for visitors who cannot see it' },
        folder: {
          type: 'string',
          enum: ['general', 'pages', 'team', 'catalog', 'certifications', 'sustainability', 'site'],
          default: 'general',
          description: 'The admin section the image belongs to',
        },
      },
    },
  })
  @ApiCreatedResponse({ standardSchema: oneItem })
  upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body({ schema: uploadFieldsSchema }) body: UploadFields,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ) {
    return this.media.upload(file, body.alt, admin.id, body.folder);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one image (also a recently deleted one)', operationId: 'adminGetMedia' })
  @ApiOkResponse({ standardSchema: oneItem })
  get(@Param('id', { schema: uuidParam }) id: string) {
    return this.media.get(id);
  }

  @Get(':id/usage')
  @ApiOperation({ summary: 'Where the image is used', operationId: 'adminMediaUsage' })
  @ApiOkResponse({ standardSchema: z.object({ data: z.array(mediaUsageSchema) }) })
  usage(@Param('id', { schema: uuidParam }) id: string) {
    return this.media.usage(id);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.MEDIA_WRITE)
  @ApiOperation({ summary: 'Change the description (alt text) and/or move the image to another admin section', operationId: 'adminUpdateMedia' })
  @ApiOkResponse({ standardSchema: oneItem })
  update(@Param('id', { schema: uuidParam }) id: string, @Body({ schema: updateMediaSchema }) body: UpdateMediaBody) {
    return this.media.update(id, body);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.MEDIA_WRITE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete an unused image (restorable for 7 days); 409 MEDIA_IN_USE lists where it is used',
    operationId: 'adminDeleteMedia',
  })
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'The image is still used (MEDIA_IN_USE); details list the places' })
  async remove(@Param('id', { schema: uuidParam }) id: string): Promise<void> {
    await this.media.delete(id);
  }

  @Post(':id/delete-everywhere')
  @RequirePermissions(PERMISSIONS.MEDIA_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Delete anyway: remove the image from every place it is used, then delete it (restorable for 7 days)',
    description:
      'Optional image fields are emptied, gallery entries and list items that needed the image are removed, and page sections ' +
      'that no longer have their required images are hidden. Refused with 409 MEDIA_STYLE_PHOTO when the image is a style photo, ' +
      'and with 403 when a place needs a permission the admin lacks (settings.manage, catalog.write). Restoring the image does ' +
      'not put it back.',
    operationId: 'adminDeleteMediaEverywhere',
  })
  @ApiOkResponse({ standardSchema: z.object({ data: deleteEverywhereResultSchema }) })
  @ApiConflictResponse({ description: 'The image is a style photo (MEDIA_STYLE_PHOTO)' })
  @ApiForbiddenResponse({ description: 'A place needs a permission the admin lacks; details list the places' })
  deleteEverywhere(@Param('id', { schema: uuidParam }) id: string, @CurrentAdmin() admin: AuthenticatedAdmin) {
    return this.media.deleteEverywhere(id, admin);
  }

  @Post(':id/restore')
  @RequirePermissions(PERMISSIONS.MEDIA_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Restore a deleted image', operationId: 'adminRestoreMedia' })
  @ApiOkResponse({ standardSchema: oneItem })
  restore(@Param('id', { schema: uuidParam }) id: string) {
    return this.media.restore(id);
  }

  @Post(':id/copy')
  @RequirePermissions(PERMISSIONS.MEDIA_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Copy an external (Unsplash) image onto our server; every use switches to the copy',
    operationId: 'adminCopyExternalMedia',
  })
  @ApiOkResponse({ standardSchema: oneItem })
  copy(@Param('id', { schema: uuidParam }) id: string) {
    return this.media.copyExternal(id);
  }
}

const fileParams = z.object({
  year: z.string().regex(/^\d{4}$/),
  month: z.string().regex(/^\d{2}$/),
  file: z.string().regex(/^[0-9a-f-]{36}\.(webp|jpg|png|avif)$/),
});

/**
 * Uploaded files. In production Nginx serves /media/* straight from the volume
 * (design §11); this route serves the same files to the website's own image
 * optimizer and during development.
 */
@ApiTags('Public')
@Public()
@Controller('public/media')
export class PublicMediaController {
  constructor(private readonly media: MediaService) {}

  @Get(':year/:month/:file')
  @RawResponse()
  @ApiOperation({ summary: 'An uploaded file (immutable; keys are never reused)', operationId: 'publicMediaFile' })
  @ApiOkResponse({ description: 'The image bytes' })
  async file(@Param({ schema: fileParams }) params: z.infer<typeof fileParams>, @Res() res: Response): Promise<void> {
    const file = await this.media.openFile(`${params.year}/${params.month}/${params.file}`);
    if (!file) throw new NotFoundException();
    res.status(200);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Length', String(file.size));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    file.stream.on('error', () => res.destroy());
    file.stream.pipe(res);
  }
}
