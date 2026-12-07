import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import ExcelJS from 'exceljs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { AuthenticatedUser } from '../auth/current-user.decorator';
import { SupabaseService } from '../supabase/supabase.service';

function computeGrade(pct: number): string {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  return 'F';
}

@Injectable()
export class ReportsService {
  constructor(private readonly supabase: SupabaseService) {}

  private resolveOrgId(user: AuthenticatedUser, requestedOrgId?: string): string {
    if (user.isSuperAdmin) {
      if (requestedOrgId) return requestedOrgId;
      const first = user.memberships[0]?.organizationId;
      if (!first) throw new BadRequestException('organizationId is required');
      return first;
    }
    const staff = user.memberships.find(
      (m) =>
        (requestedOrgId ? m.organizationId === requestedOrgId : true) &&
        (m.roleCode === 'org_admin' || m.roleCode === 'trainer'),
    );
    if (!staff) throw new ForbiddenException('Organization Admin or Trainer access required');
    return staff.organizationId;
  }

  private async renderPdfBuffer(
    lines: Array<{ text: string; size?: number; bold?: boolean; color?: [number, number, number]; gap?: number }>,
  ): Promise<Buffer> {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);

    const pageWidth = 595.28;
    const pageHeight = 841.89;
    const margin = 40;
    let page = doc.addPage([pageWidth, pageHeight]);
    let y = pageHeight - margin;

    for (const item of lines) {
      const size = item.size ?? 9.5;
      const lineStep = size + (item.gap ?? 5);
      if (y - lineStep < 50) {
        page = doc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
      const [r, g, b] = item.color ?? [0.06, 0.09, 0.16];
      const safeText = item.text.replace(/[^\x20-\x7E]/g, ' ');
      page.drawText(safeText.slice(0, 110), {
        x: margin,
        y,
        size,
        font: item.bold ? boldFont : font,
        color: rgb(r, g, b),
      });
      y -= lineStep;
    }

    const pages = doc.getPages();
    pages.forEach((p, idx) => {
      p.drawText(`BIG-O Labs | BIGOLABS RANKR | Page ${idx + 1} of ${pages.length}`, {
        x: margin,
        y: 22,
        size: 8,
        font,
        color: rgb(0.39, 0.45, 0.55),
      });
    });

    const bytes = await doc.save();
    return Buffer.from(bytes);
  }

  async exportStudents(
    user: AuthenticatedUser,
    filters: {
      format: 'xlsx' | 'pdf';
      organizationId?: string;
      batchId?: string;
      course?: string;
      semester?: string;
      status?: string;
      selectedIds?: string;
    },
  ): Promise<{ buffer: Buffer; contentType: string; fileName: string }> {
    const orgId = this.resolveOrgId(user, filters.organizationId);
    const admin = this.supabase.getAdminClient();

    const { data: org } = await admin
      .from('organizations')
      .select('name, org_type, contact_email')
      .eq('id', orgId)
      .single();

    const { data: members } = await admin
      .from('organization_members')
      .select('id, user_id, status, profiles(full_name, email, phone), roles!inner(code)')
      .eq('organization_id', orgId)
      .eq('roles.code', 'student');

    const { data: stuProfiles } = await admin
      .from('student_profiles')
      .select('*')
      .eq('organization_id', orgId);
    const spMap = new Map((stuProfiles ?? []).map((sp) => [sp.user_id, sp]));

    const { data: batchMembers } = await admin
      .from('batch_members')
      .select('user_id, batch_id, batches(name, code, organization_id)')
      .eq('member_role', 'student');

    const batchMap = new Map<string, Array<{ id: string; name: string; code: string }>>();
    for (const bm of batchMembers ?? []) {
      const b = bm.batches as unknown as { name: string; code: string; organization_id: string } | null;
      if (!b || b.organization_id !== orgId) continue;
      const list = batchMap.get(bm.user_id) ?? [];
      list.push({ id: bm.batch_id, name: b.name, code: b.code });
      batchMap.set(bm.user_id, list);
    }

    const selectedSet = filters.selectedIds
      ? new Set(filters.selectedIds.split(',').map((s) => s.trim()).filter(Boolean))
      : null;

    const rows = (members ?? [])
      .map((m) => {
        const p = m.profiles as unknown as { full_name?: string; email?: string } | null;
        const sp = spMap.get(m.user_id);
        const userBatches = batchMap.get(m.user_id) ?? [];
        return {
          userId: m.user_id,
          fullName: p?.full_name ?? '',
          email: p?.email ?? '',
          rollNumber: sp?.roll_number ?? '',
          registrationNumber: sp?.registration_number ?? '',
          organization: org?.name ?? '',
          institutionName: sp?.institution_name ?? '',
          courseDegree: sp?.course_degree ?? '',
          department: sp?.department ?? '',
          branch: sp?.branch ?? '',
          semesterYear: sp?.semester_year ?? '',
          batchNames: userBatches.map((b) => `${b.name} (${b.code})`).join('; '),
          batchIds: userBatches.map((b) => b.id),
          status: m.status,
        };
      })
      .filter((r) => {
        if (selectedSet && !selectedSet.has(r.userId)) return false;
        if (filters.batchId && !r.batchIds.includes(filters.batchId)) return false;
        if (filters.course && !r.courseDegree.toLowerCase().includes(filters.course.toLowerCase())) {
          return false;
        }
        if (filters.semester && !r.semesterYear.toLowerCase().includes(filters.semester.toLowerCase())) {
          return false;
        }
        if (filters.status && filters.status !== 'all' && r.status !== filters.status) return false;
        return true;
      });

    await admin.from('audit_logs').insert({
      organization_id: orgId,
      actor_id: user.id,
      action: 'reports.export_students',
      resource_type: 'student_export',
      metadata: { format: filters.format, count: rows.length, batchId: filters.batchId ?? null },
    });

    if (filters.format === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Students');
      ws.addRow([
        'Full Name',
        'Email',
        'Roll Number',
        'Registration Number',
        'Organization',
        'School/College',
        'Course',
        'Department',
        'Branch',
        'Semester',
        'Batch',
        'Account Status',
      ]);
      for (const r of rows) {
        ws.addRow([
          r.fullName,
          r.email,
          r.rollNumber,
          r.registrationNumber,
          r.organization,
          r.institutionName,
          r.courseDegree,
          r.department,
          r.branch,
          r.semesterYear,
          r.batchNames,
          r.status,
        ]);
      }
      const buffer = Buffer.from(await wb.xlsx.writeBuffer());
      return {
        buffer,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        fileName: `bigolabs-students-report-${Date.now()}.xlsx`,
      };
    }

    const pdfLines: Array<{ text: string; size?: number; bold?: boolean; color?: [number, number, number]; gap?: number }> = [
      { text: 'BIG-O Labs - Student Directory Report', size: 16, bold: true, color: [0.11, 0.31, 0.85], gap: 8 },
      { text: `Organization: ${org?.name ?? '-'} | Generated: ${new Date().toLocaleString()}`, size: 10, color: [0.2, 0.25, 0.33] },
      { text: `Total Students Exported: ${rows.length}`, size: 10, color: [0.2, 0.25, 0.33], gap: 12 },
    ];
    rows.forEach((r, idx) => {
      pdfLines.push({
        text: `${idx + 1}. ${r.fullName || '-'} (${r.email}) - [${r.status}]`,
        size: 9.5,
        bold: true,
        gap: 3,
      });
      pdfLines.push({
        text: `   Roll: ${r.rollNumber || '-'} | Reg: ${r.registrationNumber || '-'} | Course: ${r.courseDegree || '-'} ${r.branch || ''} | Sem: ${r.semesterYear || '-'} | Batch: ${r.batchNames || '-'}`,
        size: 8.5,
        color: [0.28, 0.33, 0.41],
        gap: 7,
      });
    });

    const buffer = await this.renderPdfBuffer(pdfLines);

    return {
      buffer,
      contentType: 'application/pdf',
      fileName: `bigolabs-students-report-${Date.now()}.pdf`,
    };
  }

  async exportExamReport(
    user: AuthenticatedUser,
    examId: string,
    filters: { format: 'xlsx' | 'pdf'; batchId?: string; studentId?: string },
  ): Promise<{ buffer: Buffer; contentType: string; fileName: string }> {
    const admin = this.supabase.getAdminClient();
    const { data: exam } = await admin
      .from('exams')
      .select('*, organizations(name, contact_email)')
      .eq('id', examId)
      .single();
    if (!exam) throw new NotFoundException('Examination not found');

    if (!user.isSuperAdmin) {
      const allowed = user.memberships.some(
        (m) =>
          m.organizationId === exam.organization_id &&
          (m.roleCode === 'org_admin' || m.roleCode === 'trainer'),
      );
      if (!allowed) throw new ForbiddenException('Staff access required');
    }

    const org = exam.organizations as unknown as { name?: string } | null;

    // Target candidates from assigned batches (or all org students if no batch filter)
    let batchName = 'All Assigned Batches';
    const assignedUserIds = new Set<string>();
    if (filters.batchId) {
      const { data: b } = await admin.from('batches').select('name, code').eq('id', filters.batchId).single();
      if (b) batchName = `${b.name} (${b.code})`;
      const { data: bm } = await admin
        .from('batch_members')
        .select('user_id')
        .eq('batch_id', filters.batchId)
        .eq('member_role', 'student');
      (bm ?? []).forEach((m) => assignedUserIds.add(m.user_id));
    } else {
      const { data: assigns } = await admin
        .from('exam_assignments')
        .select('batch_id, user_id')
        .eq('exam_id', examId);
      const batchIds = (assigns ?? []).map((a) => a.batch_id).filter(Boolean) as string[];
      (assigns ?? []).forEach((a) => {
        if (a.user_id) assignedUserIds.add(a.user_id);
      });
      if (batchIds.length > 0) {
        const { data: bm } = await admin
          .from('batch_members')
          .select('user_id')
          .in('batch_id', batchIds)
          .eq('member_role', 'student');
        (bm ?? []).forEach((m) => assignedUserIds.add(m.user_id));
      }
    }

    const { data: sessions } = await admin
      .from('exam_sessions')
      .select('id, user_id, status, submitted_at, profiles(full_name, email)')
      .eq('exam_id', examId);

    const { data: results } = await admin
      .from('results')
      .select('*')
      .eq('exam_id', examId);
    const resultMap = new Map((results ?? []).map((r) => [r.user_id, r]));
    const sessionMap = new Map((sessions ?? []).map((s) => [s.user_id, s]));

    const candidateIds = new Set<string>([...assignedUserIds, ...(sessions ?? []).map((s) => s.user_id)]);
    if (filters.studentId) {
      candidateIds.clear();
      candidateIds.add(filters.studentId);
    }

    const { data: profiles } = candidateIds.size
      ? await admin.from('profiles').select('id, full_name, email').in('id', [...candidateIds])
      : { data: [] };

    const candidateRows = (profiles ?? []).map((p) => {
      const sess = sessionMap.get(p.id);
      const res = resultMap.get(p.id);
      const appeared = Boolean(sess);
      const obtained = res ? Number(res.total_score) : 0;
      const total = res ? Number(res.max_score) : exam.total_marks;
      const pct = res ? Number(res.percentage) : 0;
      const grade = appeared ? computeGrade(pct) : 'AB';
      const passFail = !appeared
        ? 'Absent'
        : pct >= Number(exam.certificate_min_percentage ?? 50)
          ? 'Pass'
          : 'Fail';
      return {
        fullName: p.full_name ?? '',
        email: p.email ?? '',
        appeared,
        totalMarks: total,
        obtainedMarks: obtained,
        percentage: pct,
        grade,
        passFail,
        submittedAt: sess?.submitted_at ? new Date(sess.submitted_at).toLocaleString() : '—',
        publicationStatus: exam.results_published ? 'Published' : 'Unpublished',
      };
    });

    const totalCandidates = candidateRows.length;
    const appearedCount = candidateRows.filter((c) => c.appeared).length;
    const absentCount = totalCandidates - appearedCount;

    await admin.from('audit_logs').insert({
      organization_id: exam.organization_id,
      actor_id: user.id,
      action: 'reports.export_exam',
      resource_type: 'exam_report',
      resource_id: examId,
      metadata: { format: filters.format, totalCandidates, appearedCount },
    });

    if (filters.format === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      const summaryWs = wb.addWorksheet('Summary');
      summaryWs.addRow(['BIG-O Labs — Examination Report']);
      summaryWs.addRow(['Examination Name', exam.title]);
      summaryWs.addRow(['Organization', org?.name ?? '—']);
      summaryWs.addRow(['Batch', batchName]);
      summaryWs.addRow(['Total Candidates', totalCandidates]);
      summaryWs.addRow(['Appeared Candidates', appearedCount]);
      summaryWs.addRow(['Absent Candidates', absentCount]);
      summaryWs.addRow(['Total Marks', exam.total_marks]);
      summaryWs.addRow(['Publication Status', exam.results_published ? 'Published' : 'Unpublished']);
      summaryWs.addRow(['Generated At', new Date().toISOString()]);

      const resWs = wb.addWorksheet('Candidate Results');
      resWs.addRow([
        'Candidate Name',
        'Email',
        'Attendance',
        'Obtained Marks',
        'Total Marks',
        'Percentage',
        'Grade',
        'Pass/Fail',
        'Submitted At',
        'Publication Status',
      ]);
      for (const c of candidateRows) {
        resWs.addRow([
          c.fullName,
          c.email,
          c.appeared ? 'Appeared' : 'Absent',
          c.obtainedMarks,
          c.totalMarks,
          `${c.percentage}%`,
          c.grade,
          c.passFail,
          c.submittedAt,
          c.publicationStatus,
        ]);
      }

      const buffer = Buffer.from(await wb.xlsx.writeBuffer());
      return {
        buffer,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        fileName: `bigolabs-exam-report-${examId.slice(0, 8)}.xlsx`,
      };
    }

    const examPdfLines: Array<{ text: string; size?: number; bold?: boolean; color?: [number, number, number]; gap?: number }> = [
      { text: 'BIG-O Labs - Official Examination Report', size: 16, bold: true, color: [0.11, 0.31, 0.85], gap: 8 },
      { text: `Examination: ${exam.title}`, size: 10.5, bold: true },
      { text: `Organization: ${org?.name ?? '-'} | Batch: ${batchName}`, size: 9.5, color: [0.2, 0.25, 0.33] },
      { text: `Generated: ${new Date().toLocaleString()} | Status: ${exam.results_published ? 'Published' : 'Unpublished'}`, size: 9.5, color: [0.2, 0.25, 0.33] },
      { text: `Total Candidates: ${totalCandidates} | Appeared: ${appearedCount} | Absent: ${absentCount} | Max Marks: ${exam.total_marks}`, size: 9.5, bold: true, gap: 12 },
    ];
    candidateRows.forEach((c, idx) => {
      examPdfLines.push({
        text: `${idx + 1}. ${c.fullName || '-'} (${c.email}) - ${c.obtainedMarks}/${c.totalMarks} (${c.percentage}%) | Grade: ${c.grade} | ${c.passFail}`,
        size: 9,
        bold: true,
        gap: 3,
      });
      examPdfLines.push({
        text: `   Submitted: ${c.submittedAt}`,
        size: 8,
        color: [0.39, 0.45, 0.55],
        gap: 6,
      });
    });

    const buffer = await this.renderPdfBuffer(examPdfLines);

    return {
      buffer,
      contentType: 'application/pdf',
      fileName: `bigolabs-exam-report-${examId.slice(0, 8)}.pdf`,
    };
  }

  async getPlatformSummary(user: AuthenticatedUser) {
    if (!user.isSuperAdmin) {
      throw new ForbiddenException('Super Admin access required');
    }
    const admin = this.supabase.getAdminClient();
    const [{ count: orgCount }, { count: certActive }, { count: certRevoked }, { data: imports }] =
      await Promise.all([
        admin.from('organizations').select('id', { count: 'exact', head: true }),
        admin.from('certificates').select('id', { count: 'exact', head: true }).eq('status', 'active'),
        admin.from('certificates').select('id', { count: 'exact', head: true }).eq('status', 'revoked'),
        admin.from('question_imports').select('total_count, success_count, failed_count, status'),
      ]);

    const importStats = (imports ?? []).reduce(
      (acc, i) => ({
        jobs: acc.jobs + 1,
        totalQuestions: acc.totalQuestions + (i.total_count ?? 0),
        successQuestions: acc.successQuestions + (i.success_count ?? 0),
        failedQuestions: acc.failedQuestions + (i.failed_count ?? 0),
      }),
      { jobs: 0, totalQuestions: 0, successQuestions: 0, failedQuestions: 0 },
    );

    return {
      organizationsCount: orgCount ?? 0,
      certificates: { active: certActive ?? 0, revoked: certRevoked ?? 0 },
      imports: importStats,
    };
  }
}
