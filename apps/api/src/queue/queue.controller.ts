import {
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { QueueService } from './queue.service';

@Controller('queue')
@UseGuards(AuthGuard)
export class QueueController {
  constructor(private readonly queueService: QueueService) {}

  @Get('dlq')
  async getDlq(@Req() req: any) {
    this.ensureAdmin(req.user.role);
    return this.queueService.getDlqJobs();
  }

  @Post('dlq/:id/replay')
  async replay(@Req() req: any, @Param('id') id: string) {
    this.ensureAdmin(req.user.role);
    return this.queueService.replayJob(id);
  }

  private ensureAdmin(role: string) {
    if (role !== 'admin') {
      throw new ForbiddenException(
        'Only administrators can access the queue DLQ.',
      );
    }
  }
}
