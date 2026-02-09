import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

/**
 * DTO for registering a vehicle → meter mapping.
 * This enables the analytics layer to correlate AC (meter) with DC (vehicle).
 */
export class CreateDeviceMappingDto {
  @IsString()
  @IsNotEmpty()
  vehicleId: string;

  @IsString()
  @IsNotEmpty()
  meterId: string;

  @IsString()
  @IsOptional()
  description?: string;
}
