import { Test, TestingModule } from '@nestjs/testing';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';
import { AuthGuard } from '../auth/auth.guard';

describe('StatsController', () => {
  let controller: StatsController;

  const mockGetDashboardStats = jest.fn();
  const mockGetExecutiveStats = jest.fn();

  const mockStatsService = {
    getDashboardStats: mockGetDashboardStats,
    getExecutiveStats: mockGetExecutiveStats,
  };

  const mockAuthGuard = {
    canActivate: jest.fn(() => true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [StatsController],
      providers: [{ provide: StatsService, useValue: mockStatsService }],
    })
      .overrideGuard(AuthGuard)
      .useValue(mockAuthGuard)
      .compile();

    controller = module.get<StatsController>(StatsController);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  const req = { orgId: 'org-1' };

  it('should call getDashboardStats', async () => {
    const expected = { docsCount: 5 };
    mockGetDashboardStats.mockResolvedValue(expected);

    const result = await controller.getDashboard(req);

    expect(result).toBe(expected);
    expect(mockGetDashboardStats).toHaveBeenCalledWith('org-1');
  });

  it('should call getExecutiveStats', async () => {
    const expected = { slaStatus: 'good' };
    mockGetExecutiveStats.mockResolvedValue(expected);

    const result = await controller.getExecutive(req);

    expect(result).toBe(expected);
    expect(mockGetExecutiveStats).toHaveBeenCalledWith('org-1');
  });
});
