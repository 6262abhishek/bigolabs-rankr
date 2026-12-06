import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { IsEmail, IsIn, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';
import { SYSTEM_ROLES } from '@bigolabs/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { OrgAdminService } from './org-admin.service';

class AddMemberDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  fullName!: string;

  @IsIn(['trainer', 'student'])
  roleCode!: 'trainer' | 'student';

  @IsOptional()
  @IsUUID()
  batchId?: string;
}

class UpdateMemberDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  fullName?: string;

  @IsOptional()
  @IsIn(['trainer', 'student', 'org_admin'])
  roleCode?: 'trainer' | 'student' | 'org_admin';

  @IsOptional()
  @IsIn(['active', 'suspended'])
  status?: 'active' | 'suspended';
}

class CreateBatchDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsString()
  @MinLength(2)
  name!: string;

  @IsString()
  @MinLength(2)
  code!: string;

  @IsOptional()
  @IsString()
  description?: string;
}

class UpdateBatchDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsIn(['active', 'archived'])
  status?: 'active' | 'archived';
}

class AssignBatchMemberDto {
  @IsUUID()
  userId!: string;

  @IsIn(['trainer', 'student'])
  memberRole!: 'trainer' | 'student';
}

@Controller('org-admin')
@UseGuards(SupabaseAuthGuard, RolesGuard)
@Roles(SYSTEM_ROLES.ORG_ADMIN, SYSTEM_ROLES.SUPER_ADMIN)
export class OrgAdminController {
  constructor(private readonly orgAdminService: OrgAdminService) {}

  @Get('members')
  listMembers(
    @CurrentUser() user: AuthenticatedUser,
    @Query('organizationId') organizationId?: string,
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
  ) {
    return this.orgAdminService.listMembers(user, organizationId, { search, role, status });
  }

  @Post('members')
  addMember(@CurrentUser() user: AuthenticatedUser, @Body() body: AddMemberDto) {
    return this.orgAdminService.addMember(user, body);
  }

  @Patch('members/:memberId')
  updateMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('memberId') memberId: string,
    @Body() body: UpdateMemberDto,
  ) {
    return this.orgAdminService.updateMember(user, memberId, body);
  }

  @Get('batches')
  listBatches(
    @CurrentUser() user: AuthenticatedUser,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.orgAdminService.listBatches(user, organizationId);
  }

  @Post('batches')
  createBatch(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateBatchDto) {
    return this.orgAdminService.createBatch(user, body);
  }

  @Patch('batches/:batchId')
  updateBatch(
    @CurrentUser() user: AuthenticatedUser,
    @Param('batchId') batchId: string,
    @Body() body: UpdateBatchDto,
  ) {
    return this.orgAdminService.updateBatch(user, batchId, body);
  }

  @Post('batches/:batchId/members')
  assignBatchMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('batchId') batchId: string,
    @Body() body: AssignBatchMemberDto,
  ) {
    return this.orgAdminService.assignBatchMember(user, batchId, body);
  }

  @Delete('batches/:batchId/members/:userId')
  removeBatchMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('batchId') batchId: string,
    @Param('userId') userId: string,
  ) {
    return this.orgAdminService.removeBatchMember(user, batchId, userId);
  }
}
