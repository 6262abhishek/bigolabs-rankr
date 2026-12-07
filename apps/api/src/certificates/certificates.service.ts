import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import JSZip from 'jszip';
import QRCode from 'qrcode';
import type { AuthenticatedUser } from '../auth/current-user.decorator';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class CertificatesService {
  private readonly webUrl: string;

  constructor(
    private readonly supabase: SupabaseService,
    private readonly config: ConfigService,
  ) {
    this.webUrl = (this.config.get<string>('WEB_APP_URL') ?? 'https://bigolabs-rankr.vercel.app').replace(/\/$/, '');
  }

  async verifyByCode(code: string) {
    const admin = this.supabase.getAdminClient();
    const { data: cert } = await admin
      .from('certificates')
      .select(
        'certificate_code, status, issued_at, revoked_at, grade, organizations(name), exams(title), results(total_score, max_score, percentage), profiles!certificates_user_id_fkey(full_name)',
      )
      .eq('certificate_code', code.trim().toUpperCase())
      .maybeSingle();

    if (!cert) {
      throw new NotFoundException('Certificate not found');
    }

    const org = cert.organizations as unknown as { name?: string } | null;
    const exam = cert.exams as unknown as { title?: string } | null;
    const res = cert.results as unknown as {
      total_score?: number;
      max_score?: number;
      percentage?: number;
    } | null;
    const prof = cert.profiles as unknown as { full_name?: string } | null;

    // Never expose private email, phone, or internal IDs on public verification
    return {
      certificateCode: cert.certificate_code,
      status: cert.status,
      issuedAt: cert.issued_at,
      revokedAt: cert.revoked_at,
      recipientName: prof?.full_name || 'Verified Candidate',
      organizationName: org?.name ?? 'BIG-O Labs Partner',
      examTitle: exam?.title ?? 'Coding Assessment',
      grade: cert.grade ?? 'Pass',
      percentage: res?.percentage ?? null,
    };
  }

  private async buildCertificatePdf(certId: string): Promise<{ buffer: Buffer; fileName: string }> {
    const admin = this.supabase.getAdminClient();
    const { data: cert } = await admin
      .from('certificates')
      .select(
        '*, organizations(name), exams(title, course_degree), results(total_score, max_score, percentage), profiles!certificates_user_id_fkey(full_name)',
      )
      .eq('id', certId)
      .single();

    if (!cert) throw new NotFoundException('Certificate not found');

    const { data: stuProfile } = await admin
      .from('student_profiles')
      .select('roll_number, course_degree')
      .eq('user_id', cert.user_id)
      .eq('organization_id', cert.organization_id)
      .maybeSingle();

    const org = cert.organizations as unknown as { name?: string } | null;
    const exam = cert.exams as unknown as { title?: string; course_degree?: string | null } | null;
    const res = cert.results as unknown as {
      total_score?: number;
      max_score?: number;
      percentage?: number;
    } | null;
    const prof = cert.profiles as unknown as { full_name?: string } | null;

    const verifyUrl = `${this.webUrl}/verify/${cert.certificate_code}`;
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 120, margin: 1 });
    const qrBuffer = Buffer.from(qrDataUrl.split(',')[1], 'base64');

    const pdfkitMod = (await (Function('return import("pdfkit")')() as Promise<{
      default: typeof import('pdfkit');
    }>));
    const PDFDocument = pdfkitMod.default;

    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 48 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Outer border
      doc.rect(24, 24, doc.page.width - 48, doc.page.height - 48).lineWidth(3).stroke('#1d4ed8');
      doc.rect(32, 32, doc.page.width - 64, doc.page.height - 64).lineWidth(1).stroke('#93c5fd');

      doc.fontSize(13).fillColor('#1d4ed8').text('BIG-O LABS  •  BIGOLABS RANKR', { align: 'center' });
      doc.moveDown(0.5);
      doc.fontSize(28).fillColor('#0f172a').text('CERTIFICATE OF ACHIEVEMENT', { align: 'center' });
      doc.moveDown(0.4);
      doc
        .fontSize(12)
        .fillColor('#475569')
        .text('This is to certify that', { align: 'center' });
      doc.moveDown(0.4);
      doc.fontSize(24).fillColor('#1e3a8a').text(prof?.full_name || 'Candidate', { align: 'center' });
      if (stuProfile?.roll_number) {
        doc
          .fontSize(11)
          .fillColor('#475569')
          .text(`Roll Number: ${stuProfile.roll_number}`, { align: 'center' });
      }
      doc.moveDown(0.6);
      doc
        .fontSize(12)
        .fillColor('#334155')
        .text(
          `has successfully completed the examination "${exam?.title ?? 'Coding Assessment'}"`,
          { align: 'center' },
        );
      doc
        .fontSize(11)
        .fillColor('#475569')
        .text(
          `Organization: ${org?.name ?? '—'}${exam?.course_degree || stuProfile?.course_degree ? `   |   Program: ${exam?.course_degree ?? stuProfile?.course_degree}` : ''}`,
          { align: 'center' },
        );
      doc.moveDown(0.7);
      doc
        .fontSize(13)
        .fillColor('#0f172a')
        .text(
          `Marks: ${res?.total_score ?? 0} / ${res?.max_score ?? 0}   (${res?.percentage ?? 0}%)   |   Grade: ${cert.grade ?? 'Pass'}`,
          { align: 'center' },
        );

      if (cert.status === 'revoked') {
        doc.moveDown(0.5);
        doc.fontSize(16).fillColor('#dc2626').text('STATUS: REVOKED', { align: 'center' });
      }

      const footerY = doc.page.height - 140;
      doc.image(qrBuffer, 60, footerY - 10, { width: 85 });
      doc.fontSize(8.5).fillColor('#475569').text(`Certificate ID: ${cert.certificate_code}`, 60, footerY + 80);
      doc.text(`Issued: ${new Date(cert.issued_at).toLocaleDateString()}`, 60, footerY + 92);

      doc
        .fontSize(10)
        .fillColor('#0f172a')
        .text('Authorized Signatory', doc.page.width - 240, footerY + 55, { width: 180, align: 'center' });
      doc
        .fontSize(9)
        .fillColor('#475569')
        .text('BIG-O Labs Academic Board', doc.page.width - 240, footerY + 70, {
          width: 180,
          align: 'center',
        });

      doc.end();
    });

    return { buffer, fileName: `${cert.certificate_code}.pdf` };
  }

  async downloadCertificatePdf(user: AuthenticatedUser, certId: string) {
    const admin = this.supabase.getAdminClient();
    const { data: cert } = await admin
      .from('certificates')
      .select('id, user_id, organization_id')
      .eq('id', certId)
      .single();
    if (!cert) throw new NotFoundException('Certificate not found');

    const isOwner = cert.user_id === user.id;
    const isStaff =
      user.isSuperAdmin ||
      user.memberships.some(
        (m) =>
          m.organizationId === cert.organization_id &&
          (m.roleCode === 'org_admin' || m.roleCode === 'trainer'),
      );
    if (!isOwner && !isStaff) {
      throw new ForbiddenException('Access denied to this certificate');
    }

    return this.buildCertificatePdf(certId);
  }

  async downloadBatchCertificatesZip(
    user: AuthenticatedUser,
    batchId: string,
    examId?: string,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const admin = this.supabase.getAdminClient();
    const { data: batch } = await admin
      .from('batches')
      .select('id, name, code, organization_id')
      .eq('id', batchId)
      .single();
    if (!batch) throw new NotFoundException('Batch not found');

    if (!user.isSuperAdmin) {
      const isStaff = user.memberships.some(
        (m) =>
          m.organizationId === batch.organization_id &&
          (m.roleCode === 'org_admin' || m.roleCode === 'trainer'),
      );
      if (!isStaff) throw new ForbiddenException('Staff access required');
    }

    const { data: members } = await admin
      .from('batch_members')
      .select('user_id')
      .eq('batch_id', batchId)
      .eq('member_role', 'student');
    const userIds = (members ?? []).map((m) => m.user_id);

    if (userIds.length === 0) {
      throw new BadRequestException('No students found in this batch');
    }

    let query = admin
      .from('certificates')
      .select('id, certificate_code')
      .in('user_id', userIds)
      .eq('organization_id', batch.organization_id)
      .eq('status', 'active');
    if (examId) query = query.eq('exam_id', examId);

    const { data: certs } = await query;
    if (!certs || certs.length === 0) {
      throw new NotFoundException('No active certificates found for this batch');
    }

    const zip = new JSZip();
    for (const c of certs) {
      const pdf = await this.buildCertificatePdf(c.id);
      zip.file(pdf.fileName, pdf.buffer);
    }

    await admin.from('audit_logs').insert({
      organization_id: batch.organization_id,
      actor_id: user.id,
      action: 'certificates.batch_download',
      resource_type: 'batch',
      resource_id: batchId,
      metadata: { count: certs.length, examId: examId ?? null },
    });

    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    return { buffer, fileName: `certificates-${batch.code}.zip` };
  }

  async revokeCertificate(user: AuthenticatedUser, certId: string, reason: string) {
    const admin = this.supabase.getAdminClient();
    const { data: cert } = await admin
      .from('certificates')
      .select('id, organization_id, certificate_code')
      .eq('id', certId)
      .single();
    if (!cert) throw new NotFoundException('Certificate not found');

    if (!user.isSuperAdmin) {
      const isOrgAdmin = user.memberships.some(
        (m) => m.organizationId === cert.organization_id && m.roleCode === 'org_admin',
      );
      if (!isOrgAdmin) throw new ForbiddenException('Organization Admin access required to revoke certificates');
    }

    const { data: updated, error } = await admin
      .from('certificates')
      .update({
        status: 'revoked',
        revoked_at: new Date().toISOString(),
        revoked_by: user.id,
        revocation_reason: reason.trim() || 'Revoked by administrator',
      })
      .eq('id', certId)
      .select('*')
      .single();

    if (error || !updated) {
      throw new BadRequestException(error?.message ?? 'Failed to revoke certificate');
    }

    await admin.from('audit_logs').insert({
      organization_id: cert.organization_id,
      actor_id: user.id,
      action: 'certificates.revoked',
      resource_type: 'certificate',
      resource_id: certId,
      metadata: { certificateCode: cert.certificate_code, reason },
    });

    return updated;
  }
}
