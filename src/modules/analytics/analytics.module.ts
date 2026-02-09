import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MeterReading } from '../telemetry/entities/meter-reading.entity';
import { VehicleReading } from '../telemetry/entities/vehicle-reading.entity';
import { DeviceMapping } from '../telemetry/entities/device-mapping.entity';
import { AnalyticsController } from './controllers/analytics/analytics.controller';
import { AnalyticsService } from './services/analytics/analytics.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([MeterReading, VehicleReading, DeviceMapping]),
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
})
export class AnalyticsModule {}
