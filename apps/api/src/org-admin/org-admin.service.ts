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

@Injectable()
export class OrgAdminService {
  constructor(private readonly supabase: SupabaseService) {}

  private resolveAuthorizedOrgId(user: AuthenticatedUser, requestedOrgId?: string): string {
    if (user.isSuperAdmin) {
      if (requestedOrgId) return requestedOrgId;
      const first = user.memberships[0]?.organizationId;
      if (!first) throw new BadRequestException('organizationId is required');
      return first;
    }

    const adminMembership = user.memberships.find((m) =>
      requestedOrgId
        ? m.organizationId === requestedOrgId && m.roleCode === 'org_admin'
        : m.roleCode === 'org_admin',
    );

    if (!adminMembership) {
      throw new ForbiddenException('Organization Admin access required for this organization');
    }
    return adminMembership.organizationId;
  }

  async listMembers(
    user: AuthenticatedUser,
    organizationId?: string,
    filters?: { search?: string; role?: string; status?: string },
  ) {
    const orgId = this.resolveAuthorizedOrgId(user, organizationId);
    const admin = this.supabase.getAdminClient();

    let query = admin
      .from('organization_members')
      .select('id, organization_id, user_id, status, joined_at, profiles(id, full_name, email, is_active), roles(id, code, name)')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false });

    if (filters?.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }

    const { data, error } = await query;
    if (error) throw new BadRequestException(error.message);

    let rows = (data ?? []).map((m) => {
      const profile = m.profiles as unknown as { id: string; full_name: string; email: string; is_active: boolean } | null;
      const role = m.roles as unknown as { id: string; code: string; name: string } | null;
      return {
        id: m.id,
        organizationId: m.organization_id,
        userId: m.user_id,
        status: m.status,
        joinedAt: m.joined_at,
        fullName: profile?.full_name ?? '',
        email: profile?.email ?? '',
        isActive: profile?.is_active ?? true,
        roleCode: role?.code ?? 'student',
        roleName: role?.name ?? 'Student',
      };
    });

    if (filters?.role && filters.role !== 'all') {
      rows = rows.filter((r) => r.roleCode === filters.role);
    }

    if (filters?.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      rows = rows.filter(
        (r) => r.fullName.toLowerCase().includes(q) || r.email.toLowerCase().includes(q),
      );
    }

    return rows;
  }

  async addMember(
    user: AuthenticatedUser,
    payload: {
      organizationId?: string;
      email: string;
      fullName: string;
      roleCode: 'trainer' | 'student';
      batchId?: string;
    },
  ) {
    const orgId = this.resolveAuthorizedOrgId(user, payload.organizationId);
    const admin = this.supabase.getAdminClient();
    const email = payload.email.trim().toLowerCase();
    const fullName = payload.fullName.trim();

    const { data: roleRow } = await admin
      .from('roles')
      .select('id')
      .eq('code', payload.roleCode)
      .single();

    if (!roleRow) throw new BadRequestException('Invalid role');

    // Find or provision Auth user server-side (never exposing secret key to frontend)
    let userId: string;
    const { data: existingProfile } = await admin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (existingProfile) {
      userId = existingProfile.id;
    } else {
      const tempPassword = `${randomBytes(16).toString('hex')}!A1`;
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
      if (createErr || !created.user) {
        throw new BadRequestException(createErr?.message ?? 'Could not create user account');
      }
      userId = created.user.id;
      await admin.from('profiles').update({ full_name: fullName }).eq('id', userId);
    }

    const { data: existingMember } = await admin
      .from('organization_members')
      .select('id')
      .eq('organization_id', orgId)
      .eq('user_id', userId)
      .maybeSingle();

    if (existingMember) {
      throw new ConflictException(`User ${email} is already a member of this organization`);
    }

    const { data: member, error: memErr } = await admin
      .from('organization_members')
      .insert({
        organization_id: orgId,
        user_id: userId,
        role_id: roleRow.id,
        status: 'active',
      })
      .select('id, organization_id, user_id, status')
      .single();

    if (memErr || !member) {
      throw new BadRequestException(memErr?.message ?? 'Failed to add member');
    }

    if (payload.batchId) {
      const { data: batch } = await admin
        .from('batches')
        .select('id, organization_id')
        .eq('id', payload.batchId)
        .eq('organization_id', orgId)
        .maybeSingle();

      if (batch) {
        await admin.from('batch_members').upsert(
          {
            batch_id: batch.id,
            user_id: userId,
            member_role: payload.roleCode,
          },
          { onConflict: 'batch_id,user_id' },
        );
      }
    }

    await admin.from('audit_logs').insert({
      organization_id: orgId,
      actor_id: user.id,
      action: 'organization_member_added',
      resource_type: 'organization_member',
      resource_id: member.id,
      metadata: { email, role: payload.roleCode, batchId: payload.batchId ?? null } as never,
    });

    return member;
  }

  async updateMember(
    user: AuthenticatedUser,
    memberId: string,
    payload: {
      fullName?: string;
      roleCode?: 'trainer' | 'student' | 'org_admin';
      status?: 'active' | 'suspended';
    },
  ) {
    const admin = this.supabase.getAdminClient();
    const { data: existing } = await admin
      .from('organization_members')
      .select('id, organization_id, user_id')
      .eq('id', memberId)
      .maybeSingle();

    if (!existing) throw new NotFoundException('Organization member not found');
    this.resolveAuthorizedOrgId(user, existing.organization_id);

    if (payload.fullName !== undefined) {
      await admin
        .from('profiles')
        .update({ full_name: payload.fullName.trim() })
        .eq('id', existing.user_id);
    }

    const memberUpdates: Database['public']['Tables']['organization_members']['Update'] = {};
    if (payload.status !== undefined) memberUpdates.status = payload.status;
    if (payload.roleCode !== undefined) {
      const { data: roleRow } = await admin
        .from('roles')
        .select('id')
        .eq('code', payload.roleCode)
        .single();
      if (roleRow) memberUpdates.role_id = roleRow.id;
    }

    if (Object.keys(memberUpdates).length > 0) {
      const { error } = await admin
        .from('organization_members')
        .update(memberUpdates)
        .eq('id', memberId);
      if (error) throw new BadRequestException(error.message);
    }

    await admin.from('audit_logs').insert({
      organization_id: existing.organization_id,
      actor_id: user.id,
      action: 'organization_member_updated',
      resource_type: 'organization_member',
      resource_id: memberId,
      metadata: payload as never,
    });

    return { updated: true, id: memberId };
  }

  async listBatches(user: AuthenticatedUser, organizationId?: string) {
    const orgId = this.resolveAuthorizedOrgId(user, organizationId);
    const admin = this.supabase.getAdminClient();

    const { data, error } = await admin
      .from('batches')
      .select('*, batch_members(id, user_id, member_role, profiles(full_name, email))')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false });

    if (error) throw new BadRequestException(error.message);

    return (data ?? []).map((b) => {
      const members = (b.batch_members ?? []) as Array<{
        id: string;
        user_id: string;
        member_role: string;
        profiles: { full_name: string; email: string } | null;
      }>;
      return {
        id: b.id,
        organizationId: b.organization_id,
        name: b.name,
        code: b.code,
        description: b.description,
        status: b.status,
        createdAt: b.created_at,
        members: members.map((m) => ({
          id: m.id,
          userId: m.user_id,
          memberRole: m.member_role,
          fullName: m.profiles?.full_name ?? '',
          email: m.profiles?.email ?? '',
        })),
      };
    });
  }

  async createBatch(
    user: AuthenticatedUser,
    payload: { organizationId?: string; name: string; code: string; description?: string },
  ) {
    const orgId = this.resolveAuthorizedOrgId(user, payload.organizationId);
    const admin = this.supabase.getAdminClient();
    const code = payload.code.trim().toUpperCase();

    const { data: duplicate } = await admin
      .from('batches')
      .select('id')
      .eq('organization_id', orgId)
      .eq('code', code)
      .maybeSingle();

    if (duplicate) {
      throw new ConflictException(`Batch code "${code}" already exists in this organization`);
    }

    const { data: batch, error } = await admin
      .from('batches')
      .insert({
        organization_id: orgId,
        name: payload.name.trim(),
        code,
        description: payload.description?.trim() || null,
        created_by: user.id,
      })
      .select('*')
      .single();

    if (error || !batch) {
      throw new BadRequestException(error?.message ?? 'Failed to create batch');
    }

    await admin.from('audit_logs').insert({
      organization_id: orgId,
      actor_id: user.id,
      action: 'batch_created',
      resource_type: 'batch',
      resource_id: batch.id,
      metadata: { name: batch.name, code: batch.code } as never,
    });

    return batch;
  }

  async updateBatch(
    user: AuthenticatedUser,
    batchId: string,
    payload: { name?: string; description?: string; status?: 'active' | 'archived' },
  ) {
    const admin = this.supabase.getAdminClient();
    const { data: batch } = await admin
      .from('batches')
      .select('id, organization_id')
      .eq('id', batchId)
      .maybeSingle();

    if (!batch) throw new NotFoundException('Batch not found');
    this.resolveAuthorizedOrgId(user, batch.organization_id);

    const updates: Database['public']['Tables']['batches']['Update'] = {};
    if (payload.name !== undefined) updates.name = payload.name.trim();
    if (payload.description !== undefined) updates.description = payload.description.trim() || null;
    if (payload.status !== undefined) updates.status = payload.status;

    const { data: updated, error } = await admin
      .from('batches')
      .update(updates)
      .eq('id', batchId)
      .select('*')
      .single();

    if (error || !updated) {
      throw new BadRequestException(error?.message ?? 'Failed to update batch');
    }

    return updated;
  }

  async assignBatchMember(
    user: AuthenticatedUser,
    batchId: string,
    payload: { userId: string; memberRole: 'trainer' | 'student' },
  ) {
    const admin = this.supabase.getAdminClient();
    const { data: batch } = await admin
      .from('batches')
      .select('id, organization_id')
      .eq('id', batchId)
      .maybeSingle();

    if (!batch) throw new NotFoundException('Batch not found');
    this.resolveAuthorizedOrgId(user, batch.organization_id);

    const { data: orgMember } = await admin
      .from('organization_members')
      .select('id')
      .eq('organization_id', batch.organization_id)
      .eq('user_id', payload.userId)
      .maybeSingle();

    if (!orgMember) {
      throw new BadRequestException('User must belong to the same organization before joining a batch');
    }

    const { data: duplicate } = await admin
      .from('batch_members')
      .select('id')
      .eq('batch_id', batchId)
      .eq('user_id', payload.userId)
      .maybeSingle();

    if (duplicate) {
      throw new ConflictException('User is already assigned to this batch');
    }

    const { data: assigned, error } = await admin
      .from('batch_members')
      .insert({
        batch_id: batchId,
        user_id: payload.userId,
        member_role: payload.memberRole,
      })
      .select('*')
      .single();

    if (error || !assigned) {
      throw new BadRequestException(error?.message ?? 'Failed to assign batch member');
    }

    await admin.from('audit_logs').insert({
      organization_id: batch.organization_id,
      actor_id: user.id,
      action: 'batch_member_assigned',
      resource_type: 'batch_member',
      resource_id: assigned.id,
      metadata: { batchId, userId: payload.userId, memberRole: payload.memberRole } as never,
    });

    return assigned;
  }

  async removeBatchMember(user: AuthenticatedUser, batchId: string, userId: string) {
    const admin = this.supabase.getAdminClient();
    const { data: batch } = await admin
      .from('batches')
      .select('id, organization_id')
      .eq('id', batchId)
      .maybeSingle();

    if (!batch) throw new NotFoundException('Batch not found');
    this.resolveAuthorizedOrgId(user, batch.organization_id);

    const { error } = await admin
      .from('batch_members')
      .delete()
      .eq('batch_id', batchId)
      .eq('user_id', userId);

    if (error) throw new BadRequestException(error.message);
    return { removed: true };
  }
}
