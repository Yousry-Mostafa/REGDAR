import { Test, TestingModule } from '@nestjs/testing';
import {
  RegulationsController,
  TriggerScrapeDto,
} from './regulations.controller';
import { RegulationsService } from './regulations.service';
import { AuthGuard } from '../auth/auth.guard';

describe('RegulationsController', () => {
  let controller: RegulationsController;
  let service: RegulationsService;

  const mockRegulationsService = {
    triggerScrape: jest.fn(),
    triggerAllSources: jest.fn(),
    listRegulations: jest.fn(),
    listSources: jest.fn(),
    listChanges: jest.fn(),
    listObligations: jest.fn(),
  };

  const mockAuthGuard = {
    canActivate: jest.fn(() => true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RegulationsController],
      providers: [
        {
          provide: RegulationsService,
          useValue: mockRegulationsService,
        },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue(mockAuthGuard)
      .compile();

    controller = module.get<RegulationsController>(RegulationsController);
    service = module.get<RegulationsService>(RegulationsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('scrape', () => {
    it('should call regulationsService.triggerScrape and return success message', async () => {
      const dto: TriggerScrapeDto = {
        url: 'https://example.gov/regulation',
        jurisdiction: 'US',
      };
      mockRegulationsService.triggerScrape.mockResolvedValue(undefined);

      const result = await controller.trigger(dto);

      expect(service.triggerScrape).toHaveBeenCalledWith(
        dto.url,
        dto.jurisdiction,
      );
      expect(result).toEqual({
        message: 'Scraping job enqueued successfully.',
      });
    });
  });

  describe('scrape-all', () => {
    it('should call regulationsService.triggerAllSources and return success message', async () => {
      mockRegulationsService.triggerAllSources.mockResolvedValue(undefined);

      const result = await controller.triggerAll();

      expect(service.triggerAllSources).toHaveBeenCalled();
      expect(result).toEqual({
        message: 'All active source scraping jobs enqueued.',
      });
    });
  });

  describe('list', () => {
    it('should return a list of regulations', async () => {
      const mockRegs = [{ id: '1', title: 'Reg 1' }];
      mockRegulationsService.listRegulations.mockResolvedValue(mockRegs);

      const result = await controller.list('US');

      expect(service.listRegulations).toHaveBeenCalledWith('US');
      expect(result).toEqual(mockRegs);
    });
  });

  describe('listSources', () => {
    it('should return a list of regulation sources', async () => {
      const mockSources = [{ id: '1', name: 'Source 1' }];
      mockRegulationsService.listSources.mockResolvedValue(mockSources);

      const result = await controller.listSources();

      expect(service.listSources).toHaveBeenCalled();
      expect(result).toEqual(mockSources);
    });
  });

  describe('listChanges', () => {
    it('should return a list of change logs', async () => {
      const mockChanges = [{ id: '1', changeType: 'NEW' }];
      mockRegulationsService.listChanges.mockResolvedValue(mockChanges);

      const result = await controller.listChanges();

      expect(service.listChanges).toHaveBeenCalled();
      expect(result).toEqual(mockChanges);
    });
  });

  describe('listObligations', () => {
    it('should return a list of obligations filtered by category', async () => {
      const mockObligations = [{ id: '1', title: 'Obligation 1' }];
      mockRegulationsService.listObligations.mockResolvedValue(mockObligations);

      const result = await controller.listObligations('Security');

      expect(service.listObligations).toHaveBeenCalledWith('Security');
      expect(result).toEqual(mockObligations);
    });
  });
});
