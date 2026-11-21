import { Module } from '@nestjs/common';
import { MaintenanceService } from './maintenance.service.js';

/** Retention jobs, run from `npm run maintenance` (design §13 retention). */
@Module({ providers: [MaintenanceService], exports: [MaintenanceService] })
export class MaintenanceModule {}
