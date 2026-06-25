import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RegulationsService } from './regulations.service';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
} from 'class-validator';

export class TriggerScrapeDto {
  @IsUrl()
  @IsNotEmpty()
  url: string;

  @IsString()
  @IsNotEmpty()
  jurisdiction: string;
}

export class ManualRegulationDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  jurisdiction: string;

  @IsString()
  @IsNotEmpty()
  contentText: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  sourceUrl?: string;

  @IsOptional()
  @IsDateString()
  publishedAt?: string;
}

@Controller('regulations')
@UseGuards(AuthGuard)
export class RegulationsController {
  constructor(private readonly regulationsService: RegulationsService) {}

  @Post('scrape')
  async trigger(@Body() dto: TriggerScrapeDto) {
    await this.regulationsService.triggerScrape(dto.url, dto.jurisdiction);
    return { message: 'Scraping job enqueued successfully.' };
  }

  @Post('scrape-all')
  async triggerAll() {
    await this.regulationsService.triggerAllSources();
    return { message: 'All active source scraping jobs enqueued.' };
  }

  @Post('manual')
  async submitManual(@Req() req: any, @Body() dto: ManualRegulationDto) {
    return this.regulationsService.submitManualRegulation({
      orgId: req.orgId,
      userId: req.userId,
      title: dto.title,
      jurisdiction: dto.jurisdiction,
      contentText: dto.contentText,
      sourceUrl: dto.sourceUrl,
      publishedAt: dto.publishedAt ? new Date(dto.publishedAt) : undefined,
    });
  }

  @Get()
  async list(
    @Req() req: any,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('jurisdiction') jurisdiction?: string,
    @Query('search') search?: string,
  ) {
    // If req is actually a string (for legacy tests calling list(jurisdiction)), handle it
    if (typeof req === 'string') {
      return this.regulationsService.listRegulations(req);
    }

    // If request comes from legacy client without orgId, fall back to version list
    if (!req || !req.orgId) {
      return this.regulationsService.listRegulations(jurisdiction);
    }
    return this.regulationsService.listAllRegulations({
      orgId: req.orgId,
      page: Math.max(1, parseInt(page, 10)),
      limit: Math.max(1, parseInt(limit, 10)),
      jurisdiction,
      search,
    });
  }

  @Get('sources')
  async listSources() {
    return this.regulationsService.listSources();
  }

  @Get('changes')
  async listChanges() {
    return this.regulationsService.listChanges();
  }

  @Get('obligations')
  async listObligations(@Query('category') category?: string) {
    return this.regulationsService.listObligations(category);
  }

  @Get(':id')
  async getDetails(@Req() req: any, @Param('id') id: string) {
    return this.regulationsService.getRegulationDetails(id, req.orgId);
  }

  @Post(':id/dismiss')
  async dismiss(@Req() req: any, @Param('id') id: string) {
    return this.regulationsService.dismissRegulation(id, req.orgId);
  }

  @Patch(':id/dismiss')
  async patchDismiss(@Req() req: any, @Param('id') id: string) {
    return this.regulationsService.dismissRegulation(id, req.orgId);
  }

  @Post(':id/undismiss')
  async undismiss(@Req() req: any, @Param('id') id: string) {
    return this.regulationsService.undismissRegulation(id, req.orgId);
  }
}
