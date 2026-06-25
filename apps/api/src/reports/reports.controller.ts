import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { ReportsService } from './reports.service';
import { IsString, IsNotEmpty, IsEnum } from 'class-validator';

export class TriggerReportDto {
  @IsString()
  @IsNotEmpty()
  @IsEnum([
    'COMPLIANCE_SUMMARY',
    'OPEN_TASKS',
    'OVERDUE_TASKS',
    'IMPACT_ASSESSMENTS',
    'REGULATORY_CHANGES',
    'AUDIT_ACTIVITY',
    'SLA_PERFORMANCE',
  ])
  type: string;
}

@Controller('reports')
@UseGuards(AuthGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  async triggerReport(@Req() req: any, @Body() dto: TriggerReportDto) {
    return this.reportsService.triggerReport(req.orgId, req.userId, dto.type);
  }

  @Get()
  async listReports(@Req() req: any) {
    return this.reportsService.listReports(req.orgId);
  }

  @Get(':id')
  async getReport(@Req() req: any, @Param('id') id: string) {
    return this.reportsService.getReport(req.orgId, id);
  }
}
