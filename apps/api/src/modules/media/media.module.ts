import { Global, Module } from '@nestjs/common';
import { MediaController, PublicMediaController } from './media.controller.js';
import { MediaService } from './media.service.js';
import { UploadRateLimitGuard } from './upload-rate-limit.guard.js';

/** Global: content modules resolve image URLs and validate image ids through MediaService. */
@Global()
@Module({
  controllers: [MediaController, PublicMediaController],
  providers: [MediaService, UploadRateLimitGuard],
  exports: [MediaService],
})
export class MediaModule {}
