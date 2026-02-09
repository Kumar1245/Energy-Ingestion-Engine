import { IsString, IsNumber, IsDateString, IsNotEmpty } from 'class-validator';

/**
 * DTO for Smart Meter heartbeat stream.
 * Payload: { meterId, kwhConsumedAc, voltage, timestamp }
 */
export class MeterStreamDto {
  @IsString()
  @IsNotEmpty()
  meterId: string;

  @IsNumber()
  kwhConsumedAc: number;

  @IsNumber()
  voltage: number;

  @IsDateString()
  timestamp: string;
}
