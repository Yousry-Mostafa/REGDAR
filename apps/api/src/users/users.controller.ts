import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  UseGuards,
  Req,
  ForbiddenException,
  Ip,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { EntitlementsGuard } from '../auth/entitlements.guard';
import { Entitlements } from '../auth/entitlements.decorator';
import { UsersService } from './users.service';
import {
  IsString,
  IsNotEmpty,
  IsEmail,
  IsOptional,
  IsEnum,
} from 'class-validator';

export class SyncUserDto {
  @IsString()
  @IsNotEmpty()
  clerkId: string;

  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  clerkOrgId?: string;
}

export class UpdateRoleDto {
  @IsEnum(['admin', 'compliance_officer', 'reviewer', 'member'])
  role: string;
}

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post('sync')
  async sync(@Body() dto: SyncUserDto) {
    return this.usersService.syncUser(
      dto.clerkId,
      dto.email,
      dto.name,
      dto.clerkOrgId,
    );
  }

  @Get('me')
  @UseGuards(AuthGuard)
  async getMe(@Req() req: any) {
    return this.usersService.getUserById(req.userId);
  }

  @Get()
  @UseGuards(AuthGuard, EntitlementsGuard)
  @Entitlements('team_management')
  async listMembers(@Req() req: any) {
    if (req.user.role !== 'admin') {
      throw new ForbiddenException(
        'Only administrators can list team members.',
      );
    }
    return this.usersService.listOrgMembers(req.orgId);
  }

  @Patch(':id/role')
  @UseGuards(AuthGuard, EntitlementsGuard)
  @Entitlements('team_management')
  async updateRole(
    @Req() req: any,
    @Param('id') targetUserId: string,
    @Body() dto: UpdateRoleDto,
    @Ip() ipAddress: string,
  ) {
    if (req.user.role !== 'admin') {
      throw new ForbiddenException(
        'Only administrators can change member roles.',
      );
    }
    return this.usersService.updateMemberRole(
      req.userId,
      req.orgId,
      targetUserId,
      dto.role,
      ipAddress,
    );
  }
}
