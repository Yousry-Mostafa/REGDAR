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
import { TasksService, CreateTaskDto, UpdateTaskDto } from './tasks.service';

@Controller('tasks')
@UseGuards(AuthGuard)
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get()
  async list(@Req() req: any) {
    return this.tasksService.listTasks(req.orgId);
  }

  @Get(':id')
  async get(@Req() req: any, @Param('id') id: string) {
    return this.tasksService.getTask(id, req.orgId);
  }

  @Post()
  async create(
    @Req() req: any,
    @Body() dto: CreateTaskDto,
    @Ip() ipAddress: string,
  ) {
    return this.tasksService.createTask(dto, req.orgId, req.userId, ipAddress);
  }

  @Patch(':id')
  async update(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateTaskDto,
    @Ip() ipAddress: string,
  ) {
    return this.tasksService.updateTask(
      id,
      dto,
      req.orgId,
      req.userId,
      ipAddress,
    );
  }

  @Delete(':id')
  async delete(
    @Req() req: any,
    @Param('id') id: string,
    @Ip() ipAddress: string,
  ) {
    return this.tasksService.deleteTask(id, req.orgId, req.userId, ipAddress);
  }
}
