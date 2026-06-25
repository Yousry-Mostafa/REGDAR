import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  Ip,
  ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { AssessmentsService } from './assessments.service';
import { IsString, IsOptional, MaxLength } from 'class-validator';

export class ReviewAssessmentDto {
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  reviewNotes?: string;
}

@Controller('assessments')
@UseGuards(AuthGuard)
export class AssessmentsController {
  constructor(private readonly assessmentsService: AssessmentsService) {}

  @Get()
  async list(
    @Req() req: any,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('status') status?: string,
  ) {
    return this.assessmentsService.listAssessments({
      orgId: req.orgId,
      page: Math.max(1, parseInt(page, 10)),
      limit: Math.max(1, parseInt(limit, 10)),
      status,
    });
  }

  @Get(':id')
  async get(@Req() req: any, @Param('id') id: string) {
    return this.assessmentsService.getAssessment(req.orgId, id);
  }

  @Post(':id/approve')
  async approve(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ReviewAssessmentDto,
    @Ip() ipAddress: string,
  ) {
    this.ensureCanReview(req.user.role);
    return this.assessmentsService.approve({
      orgId: req.orgId,
      userId: req.userId,
      id,
      reviewNotes: dto.reviewNotes,
      ipAddress,
    });
  }

  @Post(':id/reject')
  async reject(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ReviewAssessmentDto,
    @Ip() ipAddress: string,
  ) {
    this.ensureCanReview(req.user.role);
    return this.assessmentsService.reject({
      orgId: req.orgId,
      userId: req.userId,
      id,
      reviewNotes: dto.reviewNotes,
      ipAddress,
    });
  }

  private ensureCanReview(role: string) {
    if (!['admin', 'compliance_officer', 'reviewer'].includes(role)) {
      throw new ForbiddenException(
        'You do not have permission to review impact assessments.',
      );
    }
  }
}
