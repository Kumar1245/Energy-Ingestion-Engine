import { Entity, Column, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * HOT STORE — Live / Operational table for Smart Meter current status.
 * Uses meterId as the primary key so each meter has exactly ONE row.
 * Every heartbeat UPSERTs this row, keeping the dashboard fast
 * (no need to scan millions of historical rows).
 */
@Entity('meter_live_status')
export class MeterLiveStatus {
  @PrimaryColumn()
  meterId: string;

  @Column('float')
  kwhConsumedAc: number;

  @Column('float')
  voltage: number;

  @Column({ type: 'timestamptz' })
  lastSeen: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
