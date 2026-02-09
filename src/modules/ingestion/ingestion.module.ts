import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MeterReading } from '../telemetry/entities/meter-reading.entity';
import { VehicleReading } from '../telemetry/entities/vehicle-reading.entity';
import { MeterLiveStatus } from '../telemetry/entities/meter-live-status.entity';
import { VehicleLiveStatus } from '../telemetry/entities/vehicle-live-status.entity';
import { DeviceMapping } from '../telemetry/entities/device-mapping.entity';
import { IngestionController } from './controllers/ingestion/ingestion.controller';
import { IngestionService } from './services/ingestion/ingestion.service';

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
  controllers: [IngestionController],
  providers: [IngestionService],
})
export class IngestionModule {}
