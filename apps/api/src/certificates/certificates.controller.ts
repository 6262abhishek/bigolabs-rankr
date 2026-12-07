import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import type { Response } from 'express';
import { SYSTEM_ROLES } from '@bigolabs/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { CertificatesService } from './certificates.service';

class RevokeCertificateDto {
  @IsOptional() @IsString() reason?: string;
}

@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Get('verify/:code')
  verify(@Param('code') code: string) {
    return this.certificatesService.verifyByCode(code);
  }

  @Get('batch/:batchId/zip')
  @UseGuards(SupabaseAuthGuard, RolesGuard)
  @Roles(SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.TRAINER, SYSTEM_ROLES.SUPER_ADMIN)
  async downloadBatchZip(
    @CurrentUser() user: AuthenticatedUser,
    @Param('batchId') batchId: string,
    @Res() res: Response,
    @Query('examId') examId?: string,
  ) {
    const out = await this.certificatesService.downloadBatchCertificatesZip(user, batchId, examId);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${out.fileName}"`);
    res.send(out.buffer);
  }

  @Get(':id/pdf')
  @UseGuards(SupabaseAuthGuard)
  async downloadPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const out = await this.certificatesService.downloadCertificatePdf(user, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${out.fileName}"`);
    res.send(out.buffer);
  }

  @Post(':id/revoke')
  @UseGuards(SupabaseAuthGuard, RolesGuard)
  @Roles(SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
  revoke(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: RevokeCertificateDto,
  ) {
    return this.certificatesService.revokeCertificate(
      user,
      id,
      body.reason ?? 'Revoked by administrator',
    );
  }
}
