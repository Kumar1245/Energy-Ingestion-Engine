import { Type } from 'class-transformer';
import { ValidateNested, IsArray, ArrayMinSize } from 'class-validator';
import { MeterStreamDto } from './meter-stream.dto';

export class BulkMeterStreamDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => MeterStreamDto)
  data: MeterStreamDto[];
}
