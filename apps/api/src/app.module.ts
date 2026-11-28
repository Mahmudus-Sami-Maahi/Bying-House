import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor.js';
import { createValidationPipe } from './common/pipes/create-validation-pipe.js';
import { validateEnv } from './config/validate-env.js';
import { PrismaModule } from './infrastructure/prisma/prisma.module.js';
import { RevalidationModule } from './infrastructure/revalidation/revalidation.module.js';
import { StorageModule } from './infrastructure/storage/storage.module.js';
import { MailModule } from './infrastructure/mail/mail.module.js';
import { MaintenanceModule } from './infrastructure/maintenance/maintenance.module.js';
import { InquiriesModule } from './modules/inquiries/inquiries.module.js';
import { AdminUsersModule } from './modules/admin-users/admin-users.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { PagesModule } from './modules/pages/pages.module.js';
import { CollectionsModule } from './modules/collections/collections.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { MediaModule } from './modules/media/media.module.js';
import { NavigationModule } from './modules/navigation/navigation.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { SeoModule } from './modules/seo/seo.module.js';
import { SiteBlocksModule } from './modules/site-blocks/site-blocks.module.js';

@Module({
  imports: [
    // Env files are loaded before bootstrap (see main.ts); this validates them.
    ConfigModule.forRoot({ isGlobal: true, cache: true, ignoreEnvFile: true, validate: validateEnv }),
    PrismaModule,
    AuditModule,
    AuthModule,
    HealthModule,
    AdminUsersModule,
    RevalidationModule,
    StorageModule,
    MailModule,
    MediaModule,
    SettingsModule,
    SiteBlocksModule,
    SeoModule,
    NavigationModule,
    CollectionsModule,
    CatalogModule,
    PagesModule,
    InquiriesModule,
    MaintenanceModule,
  ],
  providers: [
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
  ],
})
export class AppModule {}
