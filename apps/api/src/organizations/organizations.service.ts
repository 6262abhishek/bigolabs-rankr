import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import type { Database } from '@bigolabs/shared';
import type { AuthenticatedUser } from '../auth/current-user.decorator';
import { SupabaseService } from '../supabase/supabase.service';

export type OrgType =
  | 'school'
  | 'college'
  | 'university'
  | 'training_institute'
  | 'it_company'
  | 'corporate';

@Injectable()
export class OrganizationsService {
  constructor(private readonly supabase: SupabaseService) {}

  private assertSuperAdmin(user: AuthenticatedUser) {
    if (!user.isSuperAdmin) {
      throw new ForbiddenException('Super Admin privileges required');
    }
  }

  async listOrganizations(user: AuthenticatedUser, search?: string) {
    this.assertSuperAdmin(user);
    const admin = this.supabase.getAdminClient();

    let query = admin
      .from('organizations')
      .select('*, organization_members(id)')
      .order('created_at', { ascending: false });

    if (search?.trim()) {
      const q = search.trim();
      query = query.or(`name.ilike.%${q}%,slug.ilike.%${q}%,contact_email.ilike.%${q}%`);
    }

    const { data, error } = await query;
    if (error) throw new BadRequestException(error.message);

    return (data ?? []).map((org) => ({
      ...org,
      memberCount: Array.isArray(org.organization_members) ? org.organization_members.length : 0,
      organization_members: undefined,
    }));
  }

  async createOrganization(
    user: AuthenticatedUser,
    payload: {
      name: string;
      orgType: OrgType;
      contactEmail: string;
      contactPerson: string;
      contactPhone?: string;
      address?: string;
      status?: 'active' | 'suspended' | 'archived';
      adminEmail: string;
      adminName: string;
    },
  ) {
    this.assertSuperAdmin(user);
    const admin = this.supabase.getAdminClient();

    const baseSlug = payload.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'org';
    const slug = `${baseSlug}-${randomBytes(2).toString('hex')}`;

    const { data: org, error: orgErr } = await admin
      .from('organizations')
      .insert({
        name: payload.name.trim(),
        slug,
        org_type: payload.orgType,
        status: payload.status ?? 'active',
        contact_email: payload.contactEmail.trim(),
        contact_person: payload.contactPerson.trim(),
        contact_phone: payload.contactPhone?.trim() || null,
        address: payload.address?.trim() || null,
        created_by: user.id,
      })
      .select('*')
      .single();

    if (orgErr || !org) {
      throw new BadRequestException(orgErr?.message ?? 'Failed to create organization');
    }

    await Promise.all([
      admin.from('organization_settings').insert({ organization_id: org.id }),
      admin.from('subscriptions').insert({ organization_id: org.id, plan_code: 'starter' }),
    ]);

    const adminUserId = await this.findOrCreateUser(
      payload.adminEmail.trim().toLowerCase(),
      payload.adminName.trim(),
    );

    const { data: orgAdminRole } = await admin
      .from('roles')
      .select('id')
      .eq('code', 'org_admin')
      .single();

    if (!orgAdminRole) {
      throw new BadRequestException('org_admin role not seeded');
    }

    const { error: memberErr } = await admin.from('organization_members').insert({
      organization_id: org.id,
      user_id: adminUserId,
      role_id: orgAdminRole.id,
      status: 'active',
    });

    if (memberErr) {
      throw new ConflictException(memberErr.message);
    }

    await admin.from('audit_logs').insert({
      organization_id: org.id,
      actor_id: user.id,
      action: 'organization_created',
      resource_type: 'organization',
      resource_id: org.id,
      metadata: {
        name: org.name,
        org_type: org.org_type,
        assigned_org_admin_email: payload.adminEmail.trim().toLowerCase(),
      } as never,
    });

    return org;
  }

  async updateOrganization(
    user: AuthenticatedUser,
    id: string,
    payload: {
      name?: string;
      orgType?: OrgType;
      contactEmail?: string;
      contactPerson?: string;
      contactPhone?: string;
      address?: string;
      status?: 'active' | 'suspended' | 'archived';
    },
  ) {
    this.assertSuperAdmin(user);
    const admin = this.supabase.getAdminClient();

    const { data: existing } = await admin
      .from('organizations')
      .select('id')
      .eq('id', id)
      .maybeSingle();

    if (!existing) {
      throw new NotFoundException('Organization not found');
    }

    const updates: Database['public']['Tables']['organizations']['Update'] = {};
    if (payload.name !== undefined) updates.name = payload.name.trim();
    if (payload.orgType !== undefined) updates.org_type = payload.orgType;
    if (payload.contactEmail !== undefined) updates.contact_email = payload.contactEmail.trim();
    if (payload.contactPerson !== undefined) updates.contact_person = payload.contactPerson.trim();
    if (payload.contactPhone !== undefined) updates.contact_phone = payload.contactPhone.trim() || null;
    if (payload.address !== undefined) updates.address = payload.address.trim() || null;
    if (payload.status !== undefined) updates.status = payload.status;

    const { data: updated, error } = await admin
      .from('organizations')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !updated) {
      throw new BadRequestException(error?.message ?? 'Failed to update organization');
    }

    await admin.from('audit_logs').insert({
      organization_id: id,
      actor_id: user.id,
      action: 'organization_updated',
      resource_type: 'organization',
      resource_id: id,
      metadata: updates as never,
    });

    return updated;
  }

  private async findOrCreateUser(email: string, fullName: string): Promise<string> {
    const admin = this.supabase.getAdminClient();
    const { data: existingProfile } = await admin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (existingProfile) {
      return existingProfile.id;
    }

    const tempPassword = `${randomBytes(16).toString('hex')}!A1`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (error || !data.user) {
      throw new BadRequestException(error?.message ?? 'Could not provision Organization Admin account');
    }

    await admin
      .from('profiles')
      .update({ full_name: fullName })
      .eq('id', data.user.id);

    return data.user.id;
  }
}
