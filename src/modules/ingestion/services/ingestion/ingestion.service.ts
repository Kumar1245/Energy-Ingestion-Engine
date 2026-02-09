import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';

import { MeterReading } from '../../../telemetry/entities/meter-reading.entity';
import { VehicleReading } from '../../../telemetry/entities/vehicle-reading.entity';
import { MeterLiveStatus } from '../../../telemetry/entities/meter-live-status.entity';
import { VehicleLiveStatus } from '../../../telemetry/entities/vehicle-live-status.entity';
import { DeviceMapping } from '../../../telemetry/entities/device-mapping.entity';
import { MeterStreamDto } from '../../dto/meter-stream.dto';
import { VehicleStreamDto } from '../../dto/vehicle-stream.dto';
import { CreateDeviceMappingDto } from '../../dto/create-device-mapping.dto';

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    @InjectRepository(MeterReading)
    private readonly meterReadingRepo: Repository<MeterReading>,

    @InjectRepository(VehicleReading)
    private readonly vehicleReadingRepo: Repository<VehicleReading>,

    @InjectRepository(MeterLiveStatus)
    private readonly meterLiveRepo: Repository<MeterLiveStatus>,

    @InjectRepository(VehicleLiveStatus)
    private readonly vehicleLiveRepo: Repository<VehicleLiveStatus>,

    @InjectRepository(DeviceMapping)
    private readonly deviceMappingRepo: Repository<DeviceMapping>,

    private readonly dataSource: DataSource,
  ) {}

  // ─── METER STREAM ────────────────────────────────────────────────

  /**
   * Ingest a single Smart Meter heartbeat.
   * 1. INSERT into meter_readings (cold / history — append-only audit trail)
   * 2. UPSERT into meter_live_status (hot / operational — current status)
   */
  async ingestMeter(dto: MeterStreamDto) {
    const ts = new Date(dto.timestamp);

    await this.dataSource.transaction(async (manager) => {
      // COLD PATH — append-only INSERT for historical audit trail
      const reading = manager.create(MeterReading, {
        meterId: dto.meterId,
        kwhConsumedAc: dto.kwhConsumedAc,
        voltage: dto.voltage,
        timestamp: ts,
      });
      await manager.save(reading);

      // HOT PATH — UPSERT for live dashboard (ON CONFLICT DO UPDATE)
      await manager
        .createQueryBuilder()
        .insert()
        .into(MeterLiveStatus)
        .values({
          meterId: dto.meterId,
          kwhConsumedAc: dto.kwhConsumedAc,
          voltage: dto.voltage,
          lastSeen: ts,
        })
        .orUpdate(['kwhConsumedAc', 'voltage', 'lastSeen'], ['meterId'])
        .execute();
    });

    this.logger.log(`Meter heartbeat ingested: ${dto.meterId} @ ${dto.timestamp}`);
    return { status: 'ok', meterId: dto.meterId, timestamp: dto.timestamp };
  }

  /**
   * Bulk ingest Smart Meter heartbeats.
   * Uses a single transaction for atomicity and performance.
   */
  async ingestMeterBulk(dtos: MeterStreamDto[]) {
    await this.dataSource.transaction(async (manager) => {
      // COLD PATH — bulk INSERT
      const readings = dtos.map((dto) =>
        manager.create(MeterReading, {
          meterId: dto.meterId,
          kwhConsumedAc: dto.kwhConsumedAc,
          voltage: dto.voltage,
          timestamp: new Date(dto.timestamp),
        }),
      );

      await manager
        .createQueryBuilder()
        .insert()
        .into(MeterReading)
        .values(readings)
        .execute();

      // HOT PATH — UPSERT each meter's live status
      for (const dto of dtos) {
        await manager
          .createQueryBuilder()
          .insert()
          .into(MeterLiveStatus)
          .values({
            meterId: dto.meterId,
            kwhConsumedAc: dto.kwhConsumedAc,
            voltage: dto.voltage,
            lastSeen: new Date(dto.timestamp),
          })
          .orUpdate(['kwhConsumedAc', 'voltage', 'lastSeen'], ['meterId'])
          .execute();
      }
    });

    this.logger.log(`Bulk meter heartbeats ingested: ${dtos.length} readings`);
    return { status: 'ok', inserted: dtos.length };
  }

  // ─── VEHICLE STREAM ──────────────────────────────────────────────

  /**
   * Ingest a single EV / Charger heartbeat.
   * 1. INSERT into vehicle_readings (cold / history — append-only audit trail)
   * 2. UPSERT into vehicle_live_status (hot / operational — current SoC, etc.)
   */
  async ingestVehicle(dto: VehicleStreamDto) {
    const ts = new Date(dto.timestamp);

    await this.dataSource.transaction(async (manager) => {
      // COLD PATH — append-only INSERT
      const reading = manager.create(VehicleReading, {
        vehicleId: dto.vehicleId,
        soc: dto.soc,
        kwhDeliveredDc: dto.kwhDeliveredDc,
        batteryTemp: dto.batteryTemp,
        timestamp: ts,
      });
      await manager.save(reading);

      // HOT PATH — UPSERT for live dashboard
      await manager
        .createQueryBuilder()
        .insert()
        .into(VehicleLiveStatus)
        .values({
          vehicleId: dto.vehicleId,
          soc: dto.soc,
          kwhDeliveredDc: dto.kwhDeliveredDc,
          batteryTemp: dto.batteryTemp,
          lastSeen: ts,
        })
        .orUpdate(
          ['soc', 'kwhDeliveredDc', 'batteryTemp', 'lastSeen'],
          ['vehicleId'],
        )
        .execute();
    });

    this.logger.log(`Vehicle heartbeat ingested: ${dto.vehicleId} @ ${dto.timestamp}`);
    return {
      status: 'ok',
      vehicleId: dto.vehicleId,
      timestamp: dto.timestamp,
    };
  }

  /**
   * Bulk ingest EV / Charger heartbeats.
   * Uses a single transaction for atomicity and performance.
   */
  async ingestVehicleBulk(dtos: VehicleStreamDto[]) {
    await this.dataSource.transaction(async (manager) => {
      // COLD PATH — bulk INSERT
      const readings = dtos.map((dto) =>
        manager.create(VehicleReading, {
          vehicleId: dto.vehicleId,
          soc: dto.soc,
          kwhDeliveredDc: dto.kwhDeliveredDc,
          batteryTemp: dto.batteryTemp,
          timestamp: new Date(dto.timestamp),
        }),
      );

      await manager
        .createQueryBuilder()
        .insert()
        .into(VehicleReading)
        .values(readings)
        .execute();

      // HOT PATH — UPSERT each vehicle's live status
      for (const dto of dtos) {
        await manager
          .createQueryBuilder()
          .insert()
          .into(VehicleLiveStatus)
          .values({
            vehicleId: dto.vehicleId,
            soc: dto.soc,
            kwhDeliveredDc: dto.kwhDeliveredDc,
            batteryTemp: dto.batteryTemp,
            lastSeen: new Date(dto.timestamp),
          })
          .orUpdate(
            ['soc', 'kwhDeliveredDc', 'batteryTemp', 'lastSeen'],
            ['vehicleId'],
          )
          .execute();
      }
    });

    this.logger.log(`Bulk vehicle heartbeats ingested: ${dtos.length} readings`);
    return { status: 'ok', inserted: dtos.length };
  }

  // ─── DEVICE MAPPING ──────────────────────────────────────────────

  /**
   * Register or update a vehicle → meter mapping.
   * This enables the analytics layer to correlate AC (meter) with DC (vehicle)
   * for the Power Loss Thesis calculation.
   */
  async createDeviceMapping(dto: CreateDeviceMappingDto) {
    // UPSERT: if vehicleId already exists, update the meterId
    await this.deviceMappingRepo
      .createQueryBuilder()
      .insert()
      .into(DeviceMapping)
      .values({
        vehicleId: dto.vehicleId,
        meterId: dto.meterId,
        description: dto.description || undefined,
      })
      .orUpdate(['meterId', 'description'], ['vehicleId'])
      .execute();

    this.logger.log(`Device mapping created: ${dto.vehicleId} → ${dto.meterId}`);
    return {
      status: 'ok',
      vehicleId: dto.vehicleId,
      meterId: dto.meterId,
    };
  }

  /**
   * Get all device mappings.
   */
  async getDeviceMappings() {
    return this.deviceMappingRepo.find();
  }
}
