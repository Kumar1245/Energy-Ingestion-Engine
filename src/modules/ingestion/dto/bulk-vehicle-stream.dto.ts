import { Type } from 'class-transformer';
import { ValidateNested, IsArray, ArrayMinSize } from 'class-validator';
import { VehicleStreamDto } from './vehicle-stream.dto';

export class BulkVehicleStreamDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => VehicleStreamDto)
  data: VehicleStreamDto[];
}
