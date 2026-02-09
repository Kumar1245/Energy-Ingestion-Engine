import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

/**
 * COLD STORE — Historical / Append-only table for EV & Charger readings.
 * Every 60-second heartbeat is INSERTed here to build an audit trail.
 * Composite index on (vehicleId, timestamp) avoids full-table scans
 * when filtering by vehicle + time range.
 */
@Entity('vehicle_readings')
@Index(['vehicleId', 'timestamp'])
export class VehicleReading {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  vehicleId: string;

  @Column('float')
  soc: number; // State of Charge — battery %

  @Column('float')
  kwhDeliveredDc: number;

  @Column('float')
  batteryTemp: number;

  @Column({ type: 'timestamptz' })
  timestamp: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
