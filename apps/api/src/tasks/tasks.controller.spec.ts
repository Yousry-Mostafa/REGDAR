import { Test, TestingModule } from '@nestjs/testing';
import { TasksController } from './tasks.controller';
import { TasksService, CreateTaskDto, UpdateTaskDto } from './tasks.service';
import { AuthGuard } from '../auth/auth.guard';

describe('TasksController', () => {
  let controller: TasksController;

  const listTasksSpy = jest.fn();
  const getTaskSpy = jest.fn();
  const createTaskSpy = jest.fn();
  const updateTaskSpy = jest.fn();
  const deleteTaskSpy = jest.fn();

  const mockTasksService = {
    listTasks: listTasksSpy,
    getTask: getTaskSpy,
    createTask: createTaskSpy,
    updateTask: updateTaskSpy,
    deleteTask: deleteTaskSpy,
  };

  const mockAuthGuard = {
    canActivate: jest.fn(() => true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TasksController],
      providers: [{ provide: TasksService, useValue: mockTasksService }],
    })
      .overrideGuard(AuthGuard)
      .useValue(mockAuthGuard)
      .compile();

    controller = module.get<TasksController>(TasksController);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  const req = { orgId: 'org-1', userId: 'user-1' };
  const ip = '127.0.0.1';

  it('should list tasks', async () => {
    const mockResult = {
      pending: [],
      in_progress: [],
      completed: [],
      dismissed: [],
    };
    listTasksSpy.mockResolvedValue(mockResult);

    const result = await controller.list(req);

    expect(result).toBe(mockResult);
    expect(listTasksSpy).toHaveBeenCalledWith('org-1');
  });

  it('should get a task by id', async () => {
    const mockResult = { id: 'task-1', title: 'Task 1' };
    getTaskSpy.mockResolvedValue(mockResult);

    const result = await controller.get(req, 'task-1');

    expect(result).toBe(mockResult);
    expect(getTaskSpy).toHaveBeenCalledWith('task-1', 'org-1');
  });

  it('should create a task', async () => {
    const dto: CreateTaskDto = {
      assessmentId: 'assess-1',
      title: 'New Task',
      description: 'Desc',
    };
    const mockResult = { id: 'task-1', ...dto };
    createTaskSpy.mockResolvedValue(mockResult);

    const result = await controller.create(req, dto, ip);

    expect(result).toBe(mockResult);
    expect(createTaskSpy).toHaveBeenCalledWith(dto, 'org-1', 'user-1', ip);
  });

  it('should update a task', async () => {
    const dto: UpdateTaskDto = {
      title: 'Updated Task',
    };
    const mockResult = { id: 'task-1', title: 'Updated Task' };
    updateTaskSpy.mockResolvedValue(mockResult);

    const result = await controller.update(req, 'task-1', dto, ip);

    expect(result).toBe(mockResult);
    expect(updateTaskSpy).toHaveBeenCalledWith(
      'task-1',
      dto,
      'org-1',
      'user-1',
      ip,
    );
  });

  it('should delete a task', async () => {
    const mockResult = { success: true };
    deleteTaskSpy.mockResolvedValue(mockResult);

    const result = await controller.delete(req, 'task-1', ip);

    expect(result).toBe(mockResult);
    expect(deleteTaskSpy).toHaveBeenCalledWith('task-1', 'org-1', 'user-1', ip);
  });
});
