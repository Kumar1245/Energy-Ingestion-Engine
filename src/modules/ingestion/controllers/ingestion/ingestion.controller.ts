import { Controller, Post, Get, Body } from '@nestjs/common';
import { IngestionService } from '../../services/ingestion/ingestion.service';
import { MeterStreamDto } from '../../dto/meter-stream.dto';
import { VehicleStreamDto } from '../../dto/vehicle-stream.dto';
import { BulkMeterStreamDto } from '../../dto/bulk-meter-stream.dto';
import { BulkVehicleStreamDto } from '../../dto/bulk-vehicle-stream.dto';
import { CreateDeviceMappingDto } from '../../dto/create-device-mapping.dto';

@Controller('v1/ingestion')
export class IngestionController {
  constructor(private readonly ingestionService: IngestionService) {}

  // ─── METER ENDPOINTS ─────────────────────────────────────────────

  /** Single Smart Meter heartbeat */
  @Post('meter')
  async ingestMeter(@Body() dto: MeterStreamDto) {
    return this.ingestionService.ingestMeter(dto);
  }

  /** Bulk Smart Meter heartbeats */
  @Post('meter/bulk')
  async ingestMeterBulk(@Body() body: BulkMeterStreamDto) {
    return this.ingestionService.ingestMeterBulk(body.data);
  }

  // ─── VEHICLE ENDPOINTS ───────────────────────────────────────────

  /** Single EV / Charger heartbeat */
  @Post('vehicle')
  async ingestVehicle(@Body() dto: VehicleStreamDto) {
    return this.ingestionService.ingestVehicle(dto);
  }

  /** Bulk EV / Charger heartbeats */
  @Post('vehicle/bulk')
  async ingestVehicleBulk(@Body() body: BulkVehicleStreamDto) {
    return this.ingestionService.ingestVehicleBulk(body.data);
  }

  // ─── DEVICE MAPPING ENDPOINTS ────────────────────────────────────

  /**
   * Register or update a vehicle → meter mapping.
   * Required for the Power Loss Thesis: correlating AC (meter) with DC (vehicle).
   */
  @Post('device-mapping')
  async createDeviceMapping(@Body() dto: CreateDeviceMappingDto) {
    return this.ingestionService.createDeviceMapping(dto);
  }

  /** List all device mappings */
  @Get('device-mappings')
  async getDeviceMappings() {
    return this.ingestionService.getDeviceMappings();
  }
}
