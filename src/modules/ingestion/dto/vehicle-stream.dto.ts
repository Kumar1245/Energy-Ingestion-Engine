import { IsString, IsNumber, IsDateString, IsNotEmpty } from 'class-validator';

/**
 * DTO for EV & Charger heartbeat stream.
 * Payload: { vehicleId, soc, kwhDeliveredDc, batteryTemp, timestamp }
 */
export class VehicleStreamDto {
  @IsString()
  @IsNotEmpty()
  vehicleId: string;

  @IsNumber()
  soc: number; // State of Charge — battery %

  @IsNumber()
  kwhDeliveredDc: number;

  @IsNumber()
  batteryTemp: number;

  @IsDateString()
  timestamp: string;
}
