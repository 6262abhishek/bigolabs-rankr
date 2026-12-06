import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { OrganizationsService, type OrgType } from './organizations.service';

const ORG_TYPES = ['school', 'college', 'university', 'training_institute', 'it_company', 'corporate'] as const;
const ORG_STATUSES = ['active', 'suspended', 'archived'] as const;

class CreateOrganizationDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsIn(ORG_TYPES)
  orgType!: OrgType;

  @IsEmail()
  contactEmail!: string;

  @IsString()
  @MinLength(2)
  contactPerson!: string;

  @IsOptional()
  @IsString()
  contactPhone?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsIn(ORG_STATUSES)
  status?: 'active' | 'suspended' | 'archived';

  @IsEmail()
  adminEmail!: string;

  @IsString()
  @MinLength(2)
  adminName!: string;
}

class UpdateOrganizationDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsIn(ORG_TYPES)
  orgType?: OrgType;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  contactPerson?: string;

  @IsOptional()
  @IsString()
  contactPhone?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsIn(ORG_STATUSES)
  status?: 'active' | 'suspended' | 'archived';
}

@Controller('organizations')
@UseGuards(SupabaseAuthGuard)
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query('search') search?: string) {
    return this.organizationsService.listOrganizations(user, search);
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateOrganizationDto) {
    return this.organizationsService.createOrganization(user, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: UpdateOrganizationDto,
  ) {
    return this.organizationsService.updateOrganization(user, id, body);
  }
}
