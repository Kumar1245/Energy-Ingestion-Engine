import { Entity, Column, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * HOT STORE — Live / Operational table for EV current status.
 * Uses vehicleId as the primary key so each vehicle has exactly ONE row.
 * Every heartbeat UPSERTs this row, keeping the dashboard fast
 * (no need to scan millions of historical rows for current SoC).
 */
@Entity('vehicle_live_status')
export class VehicleLiveStatus {
  @PrimaryColumn()
  vehicleId: string;

  @Column('float')
  soc: number; // State of Charge — battery %

  @Column('float')
  kwhDeliveredDc: number;

  @Column('float')
  batteryTemp: number;

  @Column({ type: 'timestamptz' })
  lastSeen: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
