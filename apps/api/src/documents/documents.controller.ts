import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  Ip,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { DocumentsService } from './documents.service';
import {
  IsString,
  IsNotEmpty,
  IsEnum,
  IsInt,
  Min,
  Max,
  IsOptional,
} from 'class-validator';

export class UploadUrlDto {
  @IsString()
  @IsNotEmpty()
  filename: string;

  @IsString()
  @IsNotEmpty()
  mimeType: string;
}

export class ConfirmDocumentDto {
  @IsString()
  @IsNotEmpty()
  documentId: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEnum(['policy', 'contract', 'SOP', 'procedure', 'other'])
  type: string;

  @IsString()
  @IsNotEmpty()
  s3Key: string;

  @IsInt()
  @Min(1)
  @Max(10485760)
  fileSize: number;

  @IsEnum([
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ])
  mimeType: string;

  @IsString()
  @IsOptional()
  replacesDocumentId?: string;
}

export class UpdateDocumentDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsEnum(['policy', 'contract', 'SOP', 'procedure', 'other'])
  @IsOptional()
  type?: string;
}

@Controller('documents')
@UseGuards(AuthGuard)
export class DocumentsController {
  constructor(private readonly docsService: DocumentsService) {}

  @Post('upload-url')
  async getUploadUrl(@Req() req: any, @Body() dto: UploadUrlDto) {
    return this.docsService.getUploadUrl(req.orgId, dto.filename, dto.mimeType);
  }

  @Post('confirm')
  async confirm(
    @Req() req: any,
    @Body() dto: ConfirmDocumentDto,
    @Ip() ipAddress: string,
  ) {
    return this.docsService.confirmUpload({
      documentId: dto.documentId,
      orgId: req.orgId,
      userId: req.userId,
      name: dto.name,
      type: dto.type,
      s3Key: dto.s3Key,
      fileSize: dto.fileSize,
      mimeType: dto.mimeType,
      replacesDocumentId: dto.replacesDocumentId,
      ipAddress,
    });
  }

  @Post(':id/versions')
  async createVersion(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ConfirmDocumentDto,
    @Ip() ipAddress: string,
  ) {
    return this.docsService.confirmUpload({
      documentId: dto.documentId,
      orgId: req.orgId,
      userId: req.userId,
      name: dto.name,
      type: dto.type,
      s3Key: dto.s3Key,
      fileSize: dto.fileSize,
      mimeType: dto.mimeType,
      replacesDocumentId: id,
      ipAddress,
    });
  }

  @Get()
  async list(
    @Req() req: any,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('type') type?: string,
    @Query('search') search?: string,
  ) {
    return this.docsService.listDocuments({
      orgId: req.orgId,
      page: Math.max(1, parseInt(page, 10)),
      limit: Math.max(1, parseInt(limit, 10)),
      type,
      search,
    });
  }

  @Get(':id/versions')
  async versions(@Req() req: any, @Param('id') id: string) {
    return this.docsService.getVersionHistory(req.orgId, id);
  }

  @Get(':id')
  async get(@Req() req: any, @Param('id') id: string) {
    return this.docsService.getDocument(req.orgId, id);
  }

  @Patch(':id')
  async update(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateDocumentDto,
  ) {
    return this.docsService.updateDocument({
      orgId: req.orgId,
      id,
      name: dto.name,
      type: dto.type,
    });
  }

  @Delete(':id')
  async delete(
    @Req() req: any,
    @Param('id') id: string,
    @Ip() ipAddress: string,
  ) {
    return this.docsService.deleteDocument(
      req.orgId,
      req.userId,
      id,
      ipAddress,
    );
  }
}
