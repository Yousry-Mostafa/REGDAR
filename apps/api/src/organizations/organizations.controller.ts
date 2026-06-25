import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  UseGuards,
  Req,
  Ip,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { OrganizationsService } from './organizations.service';
import { IsArray, IsString, IsNotEmpty } from 'class-validator';

export class SyncOrganizationDto {
  @IsString()
  @IsNotEmpty()
  clerkOrgId: string;

  @IsString()
  @IsNotEmpty()
  name: string;
}

export class UpdateJurisdictionsDto {
  @IsArray()
  @IsString({ each: true })
  jurisdictions: string[];
}

@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly orgsService: OrganizationsService) {}

  @Post('sync')
  async sync(@Body() dto: SyncOrganizationDto) {
    return this.orgsService.syncOrganization(dto.clerkOrgId, dto.name);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  async getMe(@Req() req: any) {
    return this.orgsService.getOrgById(req.orgId);
  }

  @Get('me/usage')
  @UseGuards(AuthGuard)
  async getUsage(@Req() req: any) {
    return this.orgsService.getUsage(req.orgId);
  }

  /**
   * GET /api/v1/organizations/members
   * Returns all members of the requesting user's organization.
   * Used by the Tasks Kanban board and Assessment detail page for assignee dropdowns.
   * Any authenticated org member can call this.
   */
  @Get('members')
  @UseGuards(AuthGuard)
  async getMembers(@Req() req: any) {
    return this.orgsService.getOrgMembers(req.orgId);
  }

  @Patch('me/jurisdictions')
  @UseGuards(AuthGuard)
  async updateJurisdictions(
    @Req() req: any,
    @Body() dto: UpdateJurisdictionsDto,
    @Ip() ipAddress: string,
  ) {
    return this.orgsService.updateJurisdictions(
      req.orgId,
      req.userId,
      dto.jurisdictions,
      ipAddress,
    );
  }
}
