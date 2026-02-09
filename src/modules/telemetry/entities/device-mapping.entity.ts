import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

/**
 * Maps a vehicle (EV/Charger) to its associated Smart Meter.
 * This enables the analytics layer to correlate AC consumption (meter)
 * with DC delivery (vehicle) for the Power Loss Thesis calculation.
 *
 * In production, a single meter may serve multiple vehicles (many-to-one),
 * or a vehicle may switch chargers over time.
 */
@Entity('device_mappings')
@Index(['meterId'])
export class DeviceMapping {
  @PrimaryColumn()
  vehicleId: string;

  @Column()
  meterId: string;

  @Column({ nullable: true })
  description: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
