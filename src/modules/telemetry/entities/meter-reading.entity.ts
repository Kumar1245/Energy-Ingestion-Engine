import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

/**
 * COLD STORE — Historical / Append-only table for Smart Meter readings.
 * Every 60-second heartbeat is INSERTed here to build an audit trail.
 * Composite index on (meterId, timestamp) avoids full-table scans
 * when filtering by device + time range.
 */
@Entity('meter_readings')
@Index(['meterId', 'timestamp'])
export class MeterReading {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  meterId: string;

  @Column('float')
  kwhConsumedAc: number;

  @Column('float')
  voltage: number;

  @Column({ type: 'timestamptz' })
  timestamp: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
