import { Inject, Injectable, Logger } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import { STORAGE_DRIVER, type StorageDriver } from '../../infrastructure/storage/storage.driver.js';

/** Media storage readiness: a probe file can be written and removed (design §5 "health"). */
@Injectable()
export class StorageHealthIndicator {
  private readonly logger = new Logger(StorageHealthIndicator.name);

  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    @Inject(STORAGE_DRIVER) private readonly storage: StorageDriver,
  ) {}

  async isHealthy(key: string) {
    const indicator = this.healthIndicatorService.check(key);
    if (await this.storage.healthy()) return indicator.up();
    this.logger.error('Media storage is not writable');
    return indicator.down('storage not writable');
  }
}
