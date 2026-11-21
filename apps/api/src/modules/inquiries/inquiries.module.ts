import { Module } from '@nestjs/common';
import { AdminInquiriesController, PublicInquiriesController } from './inquiries.controller.js';
import { InquiriesService } from './inquiries.service.js';
import { InquiryRateLimiter } from './inquiry-rate-limiter.js';

@Module({
  controllers: [PublicInquiriesController, AdminInquiriesController],
  providers: [InquiriesService, InquiryRateLimiter],
  exports: [InquiriesService],
})
export class InquiriesModule {}
