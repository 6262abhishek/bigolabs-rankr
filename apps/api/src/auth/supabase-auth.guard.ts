import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import type { AuthenticatedUser } from './current-user.decorator';

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  constructor(private readonly supabase: SupabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader: string | undefined = request.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing Bearer token');
    }

    const token = authHeader.slice(7).trim();
    const admin = this.supabase.getAdminClient();
    const { data, error } = await admin.auth.getUser(token);

    if (error || !data.user) {
      throw new UnauthorizedException('Invalid or expired session token');
    }

    const { data: profile } = await admin
      .from('profiles')
      .select('id, email, is_super_admin, is_active')
      .eq('id', data.user.id)
      .single();

    if (!profile || !profile.is_active) {
      throw new UnauthorizedException('Account is inactive or missing profile');
    }

    const { data: memberships } = await admin
      .from('organization_members')
      .select('organization_id, roles(code)')
      .eq('user_id', data.user.id)
      .eq('status', 'active');

    const user: AuthenticatedUser = {
      id: profile.id,
      email: profile.email,
      isSuperAdmin: profile.is_super_admin,
      accessToken: token,
      memberships: (memberships ?? []).map((m: Record<string, unknown>) => ({
        organizationId: String(m.organization_id),
        roleCode: String((m.roles as { code?: string } | null)?.code ?? 'student'),
      })),
    };

    request.user = user;
    return true;
  }
}
