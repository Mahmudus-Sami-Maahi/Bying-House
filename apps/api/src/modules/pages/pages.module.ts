import { Module } from '@nestjs/common';
import { AdminPagesController, PublicPagesController } from './pages.controller.js';
import { PagesService } from './pages.service.js';

@Module({
  controllers: [AdminPagesController, PublicPagesController],
  providers: [PagesService],
  exports: [PagesService],
})
export class PagesModule {}
