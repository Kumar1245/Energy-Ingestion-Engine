import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MeterReading } from './entities/meter-reading.entity';
import { VehicleReading } from './entities/vehicle-reading.entity';
import { MeterLiveStatus } from './entities/meter-live-status.entity';
import { VehicleLiveStatus } from './entities/vehicle-live-status.entity';
import { DeviceMapping } from './entities/device-mapping.entity';
import { TelemetryService } from './services/telemetry/telemetry.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MeterReading,
      VehicleReading,
      MeterLiveStatus,
      VehicleLiveStatus,
      DeviceMapping,
    ]),
  ],
  providers: [TelemetryService],
  exports: [TypeOrmModule],
})
export class TelemetryModule {}
