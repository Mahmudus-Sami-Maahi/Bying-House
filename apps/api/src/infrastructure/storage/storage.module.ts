import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import { LocalDiskDriver } from './local-disk.driver.js';
import { STORAGE_DRIVER, type StorageDriver } from './storage.driver.js';

/** Provides the configured StorageDriver (STORAGE_DRIVER=local today). */
@Global()
@Module({
  providers: [
    {
      provide: STORAGE_DRIVER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): StorageDriver => {
        const driver = new LocalDiskDriver(config.get('MEDIA_ROOT', { infer: true }));
        new Logger('Storage').log(`Media stored on local disk at ${driver.root}`);
        return driver;
      },
    },
  ],
  exports: [STORAGE_DRIVER],
})
export class StorageModule {}
