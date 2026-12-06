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
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SYSTEM_ROLES } from '@bigolabs/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { OrgAdminService } from './org-admin.service';

class StudentProfileDto {
  @IsOptional() @IsString() rollNumber?: string;
  @IsOptional() @IsString() registrationNumber?: string;
  @IsOptional() @IsString() institutionName?: string;
  @IsOptional() @IsString() universityName?: string;
  @IsOptional() @IsString() courseDegree?: string;
  @IsOptional() @IsString() department?: string;
  @IsOptional() @IsString() branch?: string;
  @IsOptional() @IsString() semesterYear?: string;
}

class TrainerProfileDto {
  @IsOptional() @IsString() trainerCode?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) expertiseDomains?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) programmingLanguages?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) skills?: string[];
  @IsOptional() @IsNumber() experienceYears?: number;
  @IsOptional() @IsString() qualification?: string;
}

class AddMemberDto {
  @IsOptional() @IsUUID() organizationId?: string;
  @IsEmail() email!: string;
  @IsString() @MinLength(2) fullName!: string;
  @IsOptional() @IsString() phone?: string;
  @IsIn(['trainer', 'student']) roleCode!: 'trainer' | 'student';
  @IsOptional() @IsUUID() batchId?: string;
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) batchIds?: string[];
  @IsOptional() @ValidateNested() @Type(() => StudentProfileDto) studentProfile?: StudentProfileDto;
  @IsOptional() @ValidateNested() @Type(() => TrainerProfileDto) trainerProfile?: TrainerProfileDto;
}

class UpdateMemberDto {
  @IsOptional() @IsString() @MinLength(2) fullName?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsIn(['trainer', 'student', 'org_admin']) roleCode?: 'trainer' | 'student' | 'org_admin';
  @IsOptional() @IsIn(['active', 'suspended']) status?: 'active' | 'suspended';
}

class CreateBatchDto {
  @IsOptional() @IsUUID() organizationId?: string;
  @IsString() @MinLength(2) name!: string;
  @IsString() @MinLength(2) code!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() institutionName?: string;
  @IsOptional() @IsString() courseDegree?: string;
  @IsOptional() @IsString() department?: string;
  @IsOptional() @IsString() branch?: string;
  @IsOptional() @IsString() semesterYear?: string;
  @IsOptional() @IsString() academicSession?: string;
  @IsOptional() @IsString() startsOn?: string;
  @IsOptional() @IsString() endsOn?: string;
}

class UpdateBatchDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsIn(['active', 'archived']) status?: 'active' | 'archived';
  @IsOptional() @IsString() institutionName?: string;
  @IsOptional() @IsString() courseDegree?: string;
  @IsOptional() @IsString() department?: string;
  @IsOptional() @IsString() branch?: string;
  @IsOptional() @IsString() semesterYear?: string;
  @IsOptional() @IsString() academicSession?: string;
}

class AssignBatchMemberDto {
  @IsUUID() userId!: string;
  @IsIn(['trainer', 'student']) memberRole!: 'trainer' | 'student';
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
