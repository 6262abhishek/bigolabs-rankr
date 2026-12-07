import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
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

    const pdfDoc = await PDFDocument.create();
    const width = 841.89;
    const height = 595.28;
    const page = pdfDoc.addPage([width, height]);
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const safe = (t: string) => t.replace(/[^\x20-\x7E]/g, ' ');
    const drawCentered = (text: string, y: number, size: number, isBold: boolean, color = rgb(0.06, 0.09, 0.16)) => {
      const f = isBold ? bold : font;
      const s = safe(text);
      const tw = f.widthOfTextAtSize(s, size);
      page.drawText(s, { x: Math.max(48, (width - tw) / 2), y, size, font: f, color });
    };

    page.drawRectangle({ x: 24, y: 24, width: width - 48, height: height - 48, borderColor: rgb(0.11, 0.31, 0.85), borderWidth: 3 });
    page.drawRectangle({ x: 32, y: 32, width: width - 64, height: height - 64, borderColor: rgb(0.58, 0.77, 0.99), borderWidth: 1 });

    drawCentered('BIG-O LABS  |  BIGOLABS RANKR', height - 78, 13, true, rgb(0.11, 0.31, 0.85));
    drawCentered('CERTIFICATE OF ACHIEVEMENT', height - 122, 28, true, rgb(0.06, 0.09, 0.16));
    drawCentered('This is to certify that', height - 160, 12, false, rgb(0.28, 0.33, 0.41));
    drawCentered(prof?.full_name || 'Candidate', height - 202, 24, true, rgb(0.12, 0.23, 0.54));
    if (stuProfile?.roll_number) {
      drawCentered(`Roll Number: ${stuProfile.roll_number}`, height - 226, 11, false, rgb(0.28, 0.33, 0.41));
    }
    drawCentered(
      `has successfully completed the examination "${exam?.title ?? 'Coding Assessment'}"`,
      height - 266,
      12,
      false,
      rgb(0.2, 0.25, 0.33),
    );
    drawCentered(
      `Organization: ${org?.name ?? '-'}${exam?.course_degree || stuProfile?.course_degree ? `   |   Program: ${exam?.course_degree ?? stuProfile?.course_degree}` : ''}`,
      height - 290,
      11,
      false,
      rgb(0.28, 0.33, 0.41),
    );
    drawCentered(
      `Marks: ${res?.total_score ?? 0} / ${res?.max_score ?? 0}   (${res?.percentage ?? 0}%)   |   Grade: ${cert.grade ?? 'Pass'}`,
      height - 328,
      13,
      true,
      rgb(0.06, 0.09, 0.16),
    );
    if (cert.status === 'revoked') {
      drawCentered('STATUS: REVOKED', height - 362, 16, true, rgb(0.86, 0.15, 0.15));
    }

    const qrImage = await pdfDoc.embedPng(qrBuffer);
    page.drawImage(qrImage, { x: 60, y: 82, width: 85, height: 85 });
    page.drawText(safe(`Certificate ID: ${cert.certificate_code}`), { x: 60, y: 66, size: 8.5, font, color: rgb(0.28, 0.33, 0.41) });
    page.drawText(safe(`Issued: ${new Date(cert.issued_at).toLocaleDateString()}`), { x: 60, y: 54, size: 8.5, font, color: rgb(0.28, 0.33, 0.41) });

    page.drawText('Authorized Signatory', { x: width - 205, y: 82, size: 10, font: bold, color: rgb(0.06, 0.09, 0.16) });
    page.drawText('BIG-O Labs Academic Board', { x: width - 220, y: 66, size: 9, font, color: rgb(0.28, 0.33, 0.41) });

    const buffer = Buffer.from(await pdfDoc.save());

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
