import { Global, Module } from '@nestjs/common';
import { RevalidationController } from './revalidation.controller.js';
import { RevalidationService } from './revalidation.service.js';

/** Global: every content module notifies the website after a write. */
@Global()
@Module({
  controllers: [RevalidationController],
  providers: [RevalidationService],
  exports: [RevalidationService],
})
export class RevalidationModule {}
