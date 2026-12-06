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

export interface StudentProfileInput {
  rollNumber?: string;
  registrationNumber?: string;
  institutionName?: string;
  universityName?: string;
  courseDegree?: string;
  department?: string;
  branch?: string;
  semesterYear?: string;
}

export interface TrainerProfileInput {
  trainerCode?: string;
  expertiseDomains?: string[];
  programmingLanguages?: string[];
  skills?: string[];
  experienceYears?: number;
  qualification?: string;
}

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
      .select('id, organization_id, user_id, status, joined_at, profiles(id, full_name, email, phone, is_active), roles(id, code, name)')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false });

    if (filters?.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }

    const [{ data, error }, { data: studentProfiles }, { data: trainerProfiles }] = await Promise.all([
      query,
      admin.from('student_profiles').select('*').eq('organization_id', orgId),
      admin.from('trainer_profiles').select('*').eq('organization_id', orgId),
    ]);

    if (error) throw new BadRequestException(error.message);

    const studentMap = new Map((studentProfiles ?? []).map((sp) => [sp.user_id, sp]));
    const trainerMap = new Map((trainerProfiles ?? []).map((tp) => [tp.user_id, tp]));

    let rows = (data ?? []).map((m) => {
      const profile = m.profiles as unknown as { id: string; full_name: string; email: string; phone: string | null; is_active: boolean } | null;
      const role = m.roles as unknown as { id: string; code: string; name: string } | null;
      return {
        id: m.id,
        organizationId: m.organization_id,
        userId: m.user_id,
        status: m.status,
        joinedAt: m.joined_at,
        fullName: profile?.full_name ?? '',
        email: profile?.email ?? '',
        phone: profile?.phone ?? '',
        isActive: profile?.is_active ?? true,
        roleCode: role?.code ?? 'student',
        roleName: role?.name ?? 'Student',
        studentProfile: studentMap.get(m.user_id) ?? null,
        trainerProfile: trainerMap.get(m.user_id) ?? null,
      };
    });

    if (filters?.role && filters.role !== 'all') {
      rows = rows.filter((r) => r.roleCode === filters.role);
    }

    if (filters?.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          r.fullName.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          (r.studentProfile?.roll_number ?? '').toLowerCase().includes(q) ||
          (r.trainerProfile?.trainer_code ?? '').toLowerCase().includes(q),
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
      phone?: string;
      roleCode: 'trainer' | 'student';
      batchId?: string;
      batchIds?: string[];
      studentProfile?: StudentProfileInput;
      trainerProfile?: TrainerProfileInput;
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

    // Find or securely provision Auth user via Supabase Admin SDK (never storing plain-text passwords)
    let userId: string;
    let isNewAccount = false;
    const { data: existingProfile } = await admin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (existingProfile) {
      userId = existingProfile.id;
    } else {
      isNewAccount = true;
      const randomSecret = `${randomBytes(24).toString('hex')}!A1`;
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password: randomSecret,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
      if (createErr || !created.user) {
        throw new BadRequestException(createErr?.message ?? 'Could not create user account');
      }
      userId = created.user.id;
    }

    await admin
      .from('profiles')
      .update({ full_name: fullName, phone: payload.phone?.trim() || null })
      .eq('id', userId);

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

    if (payload.roleCode === 'student' && payload.studentProfile) {
      const sp = payload.studentProfile;
      await admin.from('student_profiles').upsert(
        {
          organization_id: orgId,
          user_id: userId,
          roll_number: sp.rollNumber?.trim() || null,
          registration_number: sp.registrationNumber?.trim() || null,
          institution_name: sp.institutionName?.trim() || null,
          university_name: sp.universityName?.trim() || null,
          course_degree: sp.courseDegree?.trim() || null,
          department: sp.department?.trim() || null,
          branch: sp.branch?.trim() || null,
          semester_year: sp.semesterYear?.trim() || null,
        },
        { onConflict: 'organization_id,user_id' },
      );
    }

    if (payload.roleCode === 'trainer' && payload.trainerProfile) {
      const tp = payload.trainerProfile;
      await admin.from('trainer_profiles').upsert(
        {
          organization_id: orgId,
          user_id: userId,
          trainer_code: tp.trainerCode?.trim() || null,
          expertise_domains: tp.expertiseDomains ?? [],
          programming_languages: tp.programmingLanguages ?? [],
          skills: tp.skills ?? [],
          experience_years: tp.experienceYears ?? 0,
          qualification: tp.qualification?.trim() || null,
        },
        { onConflict: 'organization_id,user_id' },
      );
    }

    const targetBatches = [
      ...(payload.batchIds ?? []),
      ...(payload.batchId ? [payload.batchId] : []),
    ];
    for (const bId of Array.from(new Set(targetBatches))) {
      const { data: batch } = await admin
        .from('batches')
        .select('id')
        .eq('id', bId)
        .eq('organization_id', orgId)
        .maybeSingle();

      if (batch) {
        await admin.from('batch_members').upsert(
          { batch_id: batch.id, user_id: userId, member_role: payload.roleCode },
          { onConflict: 'batch_id,user_id' },
        );
      }
    }

    // Generate password setup / recovery link metadata for new accounts (never plain-text password)
    let setupLinkGenerated = false;
    if (isNewAccount) {
      const { data: linkData } = await admin.auth.admin.generateLink({
        type: 'recovery',
        email,
      });
      setupLinkGenerated = Boolean(linkData?.properties?.action_link);
    }

    await admin.from('notifications').insert({
      user_id: userId,
      organization_id: orgId,
      title: 'Welcome to BIGOLABS RANKR',
      body: `You have been registered as a ${payload.roleCode}. Please use password reset / login to access your dashboard.`,
      type: 'info',
      action_url: '/dashboard',
    });

    await admin.from('audit_logs').insert({
      organization_id: orgId,
      actor_id: user.id,
      action: 'organization_member_added',
      resource_type: 'organization_member',
      resource_id: member.id,
      metadata: {
        email,
        role: payload.roleCode,
        batchesAssigned: targetBatches.length,
        setupLinkGenerated,
      } as never,
    });

    return { ...member, setupLinkGenerated };
  }

  async updateMember(
    user: AuthenticatedUser,
    memberId: string,
    payload: {
      fullName?: string;
      phone?: string;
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

    const profileUpdates: Database['public']['Tables']['profiles']['Update'] = {};
    if (payload.fullName !== undefined) profileUpdates.full_name = payload.fullName.trim();
    if (payload.phone !== undefined) profileUpdates.phone = payload.phone.trim() || null;
    if (Object.keys(profileUpdates).length > 0) {
      await admin.from('profiles').update(profileUpdates).eq('id', existing.user_id);
    }

    const memberUpdates: Database['public']['Tables']['organization_members']['Update'] = {};
    if (payload.status !== undefined) memberUpdates.status = payload.status;
    if (payload.roleCode !== undefined) {
      const { data: roleRow } = await admin.from('roles').select('id').eq('code', payload.roleCode).single();
      if (roleRow) memberUpdates.role_id = roleRow.id;
    }

    if (Object.keys(memberUpdates).length > 0) {
      const { error } = await admin.from('organization_members').update(memberUpdates).eq('id', memberId);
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
        institutionName: b.institution_name,
        courseDegree: b.course_degree,
        department: b.department,
        branch: b.branch,
        semesterYear: b.semester_year,
        academicSession: b.academic_session,
        startsOn: b.starts_on,
        endsOn: b.ends_on,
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
    payload: {
      organizationId?: string;
      name: string;
      code: string;
      description?: string;
      institutionName?: string;
      courseDegree?: string;
      department?: string;
      branch?: string;
      semesterYear?: string;
      academicSession?: string;
      startsOn?: string;
      endsOn?: string;
    },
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
        institution_name: payload.institutionName?.trim() || null,
        course_degree: payload.courseDegree?.trim() || null,
        department: payload.department?.trim() || null,
        branch: payload.branch?.trim() || null,
        semester_year: payload.semesterYear?.trim() || null,
        academic_session: payload.academicSession?.trim() || null,
        starts_on: payload.startsOn || null,
        ends_on: payload.endsOn || null,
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
    payload: {
      name?: string;
      description?: string;
      status?: 'active' | 'archived';
      institutionName?: string;
      courseDegree?: string;
      department?: string;
      branch?: string;
      semesterYear?: string;
      academicSession?: string;
    },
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
    if (payload.institutionName !== undefined) updates.institution_name = payload.institutionName.trim() || null;
    if (payload.courseDegree !== undefined) updates.course_degree = payload.courseDegree.trim() || null;
    if (payload.department !== undefined) updates.department = payload.department.trim() || null;
    if (payload.branch !== undefined) updates.branch = payload.branch.trim() || null;
    if (payload.semesterYear !== undefined) updates.semester_year = payload.semesterYear.trim() || null;
    if (payload.academicSession !== undefined) updates.academic_session = payload.academicSession.trim() || null;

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
