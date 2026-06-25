import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { StatsService } from './stats.service';

@Controller('stats')
@UseGuards(AuthGuard)
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get('dashboard')
  async getDashboard(@Req() req: any) {
    return this.statsService.getDashboardStats(req.orgId);
  }

  @Get('executive')
  async getExecutive(@Req() req: any) {
    return this.statsService.getExecutiveStats(req.orgId);
  }
}
