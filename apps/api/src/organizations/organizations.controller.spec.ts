import { Test, TestingModule } from '@nestjs/testing';
import {
  OrganizationsController,
  SyncOrganizationDto,
  UpdateJurisdictionsDto,
} from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import { AuthGuard } from '../auth/auth.guard';

describe('OrganizationsController', () => {
  let controller: OrganizationsController;

  const mockSyncOrganization = jest.fn();
  const mockGetOrgById = jest.fn();
  const mockGetUsage = jest.fn();
  const mockGetOrgMembers = jest.fn();
  const mockUpdateJurisdictions = jest.fn();

  const mockOrgsService = {
    syncOrganization: mockSyncOrganization,
    getOrgById: mockGetOrgById,
    getUsage: mockGetUsage,
    getOrgMembers: mockGetOrgMembers,
    updateJurisdictions: mockUpdateJurisdictions,
  };

  const mockAuthGuard = {
    canActivate: jest.fn(() => true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrganizationsController],
      providers: [{ provide: OrganizationsService, useValue: mockOrgsService }],
    })
      .overrideGuard(AuthGuard)
      .useValue(mockAuthGuard)
      .compile();

    controller = module.get<OrganizationsController>(OrganizationsController);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should sync organization details', async () => {
    const dto: SyncOrganizationDto = {
      clerkOrgId: 'clerk-1',
      name: 'Org Name',
    };
    const expected = { id: 'org-1', name: 'Org Name' };
    mockSyncOrganization.mockResolvedValue(expected);

    const result = await controller.sync(dto);

    expect(result).toBe(expected);
    expect(mockSyncOrganization).toHaveBeenCalledWith('clerk-1', 'Org Name');
  });

  it('should get current organization profile', async () => {
    const req = { orgId: 'org-1' };
    const expected = { id: 'org-1', name: 'Org Name' };
    mockGetOrgById.mockResolvedValue(expected);

    const result = await controller.getMe(req);

    expect(result).toBe(expected);
    expect(mockGetOrgById).toHaveBeenCalledWith('org-1');
  });

  it('should get usage plan metrics', async () => {
    const req = { orgId: 'org-1' };
    const expected = { docsCount: 5, planLimit: 10 };
    mockGetUsage.mockResolvedValue(expected);

    const result = await controller.getUsage(req);

    expect(result).toBe(expected);
    expect(mockGetUsage).toHaveBeenCalledWith('org-1');
  });

  it('should list all organization members', async () => {
    const req = { orgId: 'org-1' };
    const expected = [{ user: { id: 'user-1' }, role: 'member' }];
    mockGetOrgMembers.mockResolvedValue(expected);

    const result = await controller.getMembers(req);

    expect(result).toBe(expected);
    expect(mockGetOrgMembers).toHaveBeenCalledWith('org-1');
  });

  it('should update jurisdictions list and audit event', async () => {
    const req = { orgId: 'org-1', userId: 'user-1' };
    const dto: UpdateJurisdictionsDto = { jurisdictions: ['US', 'EU'] };
    const expected = { id: 'org-1', jurisdictions: ['US', 'EU'] };
    mockUpdateJurisdictions.mockResolvedValue(expected);

    const result = await controller.updateJurisdictions(req, dto, '127.0.0.1');

    expect(result).toBe(expected);
    expect(mockUpdateJurisdictions).toHaveBeenCalledWith(
      'org-1',
      'user-1',
      ['US', 'EU'],
      '127.0.0.1',
    );
  });
});
