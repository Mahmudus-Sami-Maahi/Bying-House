import { Module, type Provider } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RevalidationService } from '../../infrastructure/revalidation/revalidation.service.js';
import { AuditService } from '../audit/audit.service.js';
import { MediaService } from '../media/media.service.js';
import {
  collectionToken,
  createAdminCollectionController,
  createPublicCollectionController,
} from './collection.controller.factory.js';
import { CollectionService } from './collection.service.js';
import { COLLECTIONS } from './collections.definitions.js';

const services: Provider[] = COLLECTIONS.map((def) => ({
  provide: collectionToken(def.key),
  useFactory: (prisma: PrismaService, media: MediaService, audit: AuditService, revalidation: RevalidationService) =>
    new CollectionService(def, prisma, media, audit, revalidation),
  inject: [PrismaService, MediaService, AuditService, RevalidationService],
}));

/** One admin + one public controller per collection in collections.definitions.ts. */
@Module({
  controllers: COLLECTIONS.flatMap((def) => [
    createAdminCollectionController(def),
    createPublicCollectionController(def),
  ]),
  providers: services,
  exports: services.map((p) => (p as { provide: string }).provide),
})
export class CollectionsModule {}
