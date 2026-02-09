import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { MeterReading } from '../../../telemetry/entities/meter-reading.entity';
import { VehicleReading } from '../../../telemetry/entities/vehicle-reading.entity';
import { DeviceMapping } from '../../../telemetry/entities/device-mapping.entity';

/**
 * Power Loss Thesis threshold.
 * If efficiency (DC/AC) drops below this value, it indicates
 * a hardware fault or energy leakage.
 */
const EFFICIENCY_THRESHOLD = 0.85;

export interface PerformanceSummary {
  vehicleId: string;
  meterId: string | null;
  periodStart: string;
  periodEnd: string;
  totalKwhConsumedAc: number;
  totalKwhDeliveredDc: number;
  efficiencyRatio: number | null;
  avgBatteryTemp: number;
  readingsCount: number;
  /** Power Loss Thesis: true when efficiency < 85% — possible hardware fault */
  powerLossAlert: boolean;
  powerLossMessage: string | null;
}

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(MeterReading)
    private readonly meterReadingRepo: Repository<MeterReading>,

    @InjectRepository(VehicleReading)
    private readonly vehicleReadingRepo: Repository<VehicleReading>,

    @InjectRepository(DeviceMapping)
    private readonly deviceMappingRepo: Repository<DeviceMapping>,
  ) {}

  /**
   * GET /v1/analytics/performance/:vehicleId
   *
   * Returns a 24-hour summary:
   *  - Total energy consumed (AC) vs. delivered (DC)
   *  - Efficiency Ratio (DC / AC)
   *  - Average battery temperature
   *  - Power Loss Alert (if efficiency < 85%)
   *
   * Data Correlation:
   *  1. First checks the device_mappings table for an explicit vehicleId→meterId mapping.
   *  2. Falls back to convention: meterId = vehicleId or meterId = "METER-{vehicleId}".
   *
   * Performance:
   *  - Uses composite indexes (vehicleId, timestamp) and (meterId, timestamp)
   *    to perform indexed range scans — NO full table scan.
   */
  async getPerformanceSummary(vehicleId: string): Promise<PerformanceSummary> {
    const now = new Date();
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    // ─── Vehicle side (DC delivered + battery temp) ─────────────────
    // Uses index: (vehicleId, timestamp)
    const vehicleAgg = await this.vehicleReadingRepo
      .createQueryBuilder('vr')
      .select('SUM(vr.kwhDeliveredDc)', 'totalDc')
      .addSelect('AVG(vr.batteryTemp)', 'avgBatteryTemp')
      .addSelect('COUNT(*)', 'cnt')
      .where('vr.vehicleId = :vehicleId', { vehicleId })
      .andWhere('vr.timestamp >= :start', { start: twentyFourHoursAgo })
      .andWhere('vr.timestamp <= :end', { end: now })
      .getRawOne();

    if (!vehicleAgg || Number(vehicleAgg.cnt) === 0) {
      throw new NotFoundException(
        `No vehicle readings found for vehicleId="${vehicleId}" in the last 24 hours`,
      );
    }

    // ─── Resolve meterId via device_mappings or convention ──────────
    const resolvedMeterId = await this.resolveMeterId(vehicleId);

    // ─── Meter side (AC consumed) ───────────────────────────────────
    // Uses index: (meterId, timestamp)
    let totalAc = 0;
    if (resolvedMeterId) {
      const meterAgg = await this.meterReadingRepo
        .createQueryBuilder('mr')
        .select('SUM(mr.kwhConsumedAc)', 'totalAc')
        .where('mr.meterId = :meterId', { meterId: resolvedMeterId })
        .andWhere('mr.timestamp >= :start', { start: twentyFourHoursAgo })
        .andWhere('mr.timestamp <= :end', { end: now })
        .getRawOne();

      totalAc = parseFloat(meterAgg?.totalAc) || 0;
    }

    const totalDc = parseFloat(vehicleAgg.totalDc) || 0;
    const avgBatteryTemp = parseFloat(vehicleAgg.avgBatteryTemp) || 0;

    // ─── Efficiency Ratio (DC / AC) ────────────────────────────────
    const efficiencyRatio =
      totalAc > 0 ? +(totalDc / totalAc).toFixed(4) : null;

    // ─── Power Loss Thesis ─────────────────────────────────────────
    // "AC Consumed is always higher than DC Delivered due to heat and
    //  conversion loss. A drop in efficiency below 85% indicates a
    //  hardware fault or energy leakage."
    let powerLossAlert = false;
    let powerLossMessage: string | null = null;

    if (efficiencyRatio !== null && efficiencyRatio < EFFICIENCY_THRESHOLD) {
      powerLossAlert = true;
      powerLossMessage =
        `⚠️ Power Loss Alert: Efficiency ratio ${(efficiencyRatio * 100).toFixed(2)}% ` +
        `is below the ${EFFICIENCY_THRESHOLD * 100}% threshold. ` +
        `This may indicate a hardware fault, charger degradation, or energy leakage. ` +
        `Total AC consumed: ${totalAc.toFixed(4)} kWh, DC delivered: ${totalDc.toFixed(4)} kWh, ` +
        `energy lost: ${(totalAc - totalDc).toFixed(4)} kWh.`;
    }

    return {
      vehicleId,
      meterId: resolvedMeterId,
      periodStart: twentyFourHoursAgo.toISOString(),
      periodEnd: now.toISOString(),
      totalKwhConsumedAc: +totalAc.toFixed(4),
      totalKwhDeliveredDc: +totalDc.toFixed(4),
      efficiencyRatio,
      avgBatteryTemp: +avgBatteryTemp.toFixed(2),
      readingsCount: Number(vehicleAgg.cnt),
      powerLossAlert,
      powerLossMessage,
    };
  }

  /**
   * Resolves the meterId for a given vehicleId.
   *
   * Strategy:
   *  1. Check device_mappings table for explicit mapping.
   *  2. Fall back to convention: try vehicleId as meterId, then "METER-{vehicleId}".
   */
  private async resolveMeterId(vehicleId: string): Promise<string | null> {
    // 1. Explicit mapping
    const mapping = await this.deviceMappingRepo.findOne({
      where: { vehicleId },
    });
    if (mapping) {
      return mapping.meterId;
    }

    // 2. Convention: check if meter readings exist with vehicleId as meterId
    const directMatch = await this.meterReadingRepo
      .createQueryBuilder('mr')
      .select('mr.meterId')
      .where('mr.meterId = :id', { id: vehicleId })
      .limit(1)
      .getRawOne();

    if (directMatch) {
      return vehicleId;
    }

    // 3. Convention: check "METER-{vehicleId}"
    const prefixedId = `METER-${vehicleId}`;
    const prefixMatch = await this.meterReadingRepo
      .createQueryBuilder('mr')
      .select('mr.meterId')
      .where('mr.meterId = :id', { id: prefixedId })
      .limit(1)
      .getRawOne();

    if (prefixMatch) {
      return prefixedId;
    }

    return null;
  }
}
