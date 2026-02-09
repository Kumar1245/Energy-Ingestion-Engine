import { Controller, Get, Param } from '@nestjs/common';
import { AnalyticsService } from '../../services/analytics/analytics.service';

@Controller('v1/analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  /**
   * GET /v1/analytics/performance/:vehicleId
   *
   * Returns a 24-hour performance summary:
   *  - Total energy consumed (AC) vs. delivered (DC)
   *  - Efficiency Ratio (DC / AC)
   *  - Average battery temperature
   */
  @Get('performance/:vehicleId')
  async getPerformance(@Param('vehicleId') vehicleId: string) {
    return this.analyticsService.getPerformanceSummary(vehicleId);
  }
}
