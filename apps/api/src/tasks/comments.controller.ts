import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  Req,
  Ip,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CommentsService } from './comments.service';
import { IsString, IsNotEmpty } from 'class-validator';

export class CommentDto {
  @IsString()
  @IsNotEmpty()
  body: string;
}

@Controller('tasks')
@UseGuards(AuthGuard)
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Post(':id/comments')
  async createComment(
    @Req() req: any,
    @Param('id') taskId: string,
    @Body() dto: CommentDto,
    @Ip() ipAddress: string,
  ) {
    return this.commentsService.createComment({
      taskId,
      orgId: req.orgId,
      userId: req.userId,
      body: dto.body,
      ipAddress,
    });
  }

  @Get(':id/comments')
  async listComments(@Req() req: any, @Param('id') taskId: string) {
    return this.commentsService.listComments(taskId, req.orgId);
  }

  @Patch('/comments/:id')
  async editComment(
    @Req() req: any,
    @Param('id') commentId: string,
    @Body() dto: CommentDto,
    @Ip() ipAddress: string,
  ) {
    return this.commentsService.editComment({
      commentId,
      orgId: req.orgId,
      userId: req.userId,
      body: dto.body,
      ipAddress,
    });
  }

  @Delete('/comments/:id')
  async deleteComment(
    @Req() req: any,
    @Param('id') commentId: string,
    @Ip() ipAddress: string,
  ) {
    return this.commentsService.deleteComment({
      commentId,
      orgId: req.orgId,
      userId: req.userId,
      ipAddress,
    });
  }
}
