'use client';

import { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Building2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  Link2,
  PlusCircle,
  Search,
  Settings,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import { DashboardShell, type NavItem } from '@/components/DashboardShell';
import { DataTablePagination } from '@/components/DataTablePagination';
import { StatCard } from '@/components/StatCard';
import { apiDownload, apiRequest } from '@/lib/api';

const EXPERTISE_DOMAINS = [
  'Java Development',
  'Python Development',
  'C Programming',
  'C++ Programming',
  'MERN Stack',
  'Full Stack Development',
  'Data Structures & Algorithms',
  'Artificial Intelligence',
  'Machine Learning',
  'Web Development',
  'Database Management',
  'Cybersecurity',
  'Cloud Computing',
] as const;

const PROGRAMMING_LANGS = ['C', 'C++', 'Java', 'Python', 'JavaScript'] as const;

export interface OrgMemberItem {
  id: string;
  organizationId: string;
  userId: string;
  status: string;
  joinedAt: string;
  fullName: string;
  email: string;
  phone?: string;
  roleCode: string;
  roleName: string;
  studentProfile?: {
    roll_number: string | null;
    registration_number: string | null;
    institution_name: string | null;
    university_name: string | null;
    course_degree: string | null;
    department: string | null;
    branch: string | null;
    semester_year: string | null;
  } | null;
  trainerProfile?: {
    trainer_code: string | null;
    expertise_domains: string[];
    programming_languages: string[];
    skills: string[];
    experience_years: number;
    qualification: string | null;
  } | null;
}

export interface OrgBatchItem {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  description: string | null;
  status: string;
  institutionName?: string | null;
  courseDegree?: string | null;
  department?: string | null;
  branch?: string | null;
  semesterYear?: string | null;
  academicSession?: string | null;
  startsOn?: string | null;
  endsOn?: string | null;
  members: Array<{
    id: string;
    userId: string;
    memberRole: string;
    fullName: string;
    email: string;
  }>;
}

const VALID_TABS = [
  'overview',
  'trainers',
  'add-trainer',
  'students',
  'add-student',
  'batches',
  'create-batch',
  'assignments',
  'examinations',
  'results',
  'reports',
  'certificates',
  'analytics',
  'settings',
];

export function OrgAdminDashboardClient({
  userEmail,
  organizationId,
  initialMembers,
  initialBatches,
  initialExams,
  initialResults,
  initialSettings,
  initialCertificates = [],
}: {
  userEmail: string;
  organizationId: string | null;
  initialMembers: OrgMemberItem[];
  initialBatches: OrgBatchItem[];
  initialExams: Array<{ id: string; title: string; duration_minutes: number; total_marks: number; status: string; results_published: boolean }>;
  initialResults: Array<{ id: string; total_score: number; max_score: number; percentage: number; status: string; exams: { title?: string } | null; profiles: { full_name?: string; email?: string } | null }>;
  initialSettings: { default_proctoring_enabled?: boolean; default_exam_duration_minutes?: number; require_desktop_app?: boolean; allow_trainer_publish_results?: boolean } | null;
  initialCertificates?: Array<{ id: string; certificate_code: string; status: string; grade: string | null; issued_at: string; exams: { title?: string } | null; profiles: { full_name?: string; email?: string } | null }>;
}) {
  const [activeSection, setActiveSection] = useState('overview');
  const [members, setMembers] = useState<OrgMemberItem[]>(initialMembers);
  const [batches, setBatches] = useState<OrgBatchItem[]>(initialBatches);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Search & Filter
  const [memberSearch, setMemberSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [memberPage, setMemberPage] = useState(1);
  const [batchSearch, setBatchSearch] = useState('');

  // Reports & Certificates state
  const [certs, setCerts] = useState(initialCertificates);
  const [expBatchId, setExpBatchId] = useState('');
  const [expCourse, setExpCourse] = useState('');
  const [expSemester, setExpSemester] = useState('');
  const [expStatus, setExpStatus] = useState('all');
  const [expExamId, setExpExamId] = useState(initialExams[0]?.id ?? '');
  const [certBatchId, setCertBatchId] = useState(initialBatches[0]?.id ?? '');

  // Common Member Fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [initialBatchId, setInitialBatchId] = useState('');

  // Student Academic Fields
  const [rollNumber, setRollNumber] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [universityName, setUniversityName] = useState('');
  const [courseDegree, setCourseDegree] = useState('');
  const [department, setDepartment] = useState('');
  const [branch, setBranch] = useState('');
  const [semesterYear, setSemesterYear] = useState('');

  // Trainer Expertise Fields
  const [trainerCode, setTrainerCode] = useState('');
  const [selectedDomains, setSelectedDomains] = useState<string[]>([]);
  const [customDomain, setCustomDomain] = useState('');
  const [selectedLangs, setSelectedLangs] = useState<string[]>(['Python', 'Java']);
  const [skillsText, setSkillsText] = useState('');
  const [experienceYears, setExperienceYears] = useState(2);
  const [qualification, setQualification] = useState('');
  const [trainerBatchIds, setTrainerBatchIds] = useState<string[]>([]);

  // Edit User Modal & Profile Inspect
  const [editingMember, setEditingMember] = useState<OrgMemberItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState<'trainer' | 'student' | 'org_admin'>('student');
  const [inspectMember, setInspectMember] = useState<OrgMemberItem | null>(null);

  // Create Batch Fields
  const [batchName, setBatchName] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [batchDesc, setBatchDesc] = useState('');
  const [bInstitution, setBInstitution] = useState('');
  const [bCourse, setBCourse] = useState('');
  const [bDepartment, setBDepartment] = useState('');
  const [bBranch, setBBranch] = useState('');
  const [bSemester, setBSemester] = useState('');
  const [bSession, setBSession] = useState('');
  const [bStartsOn, setBStartsOn] = useState('');
  const [bEndsOn, setBEndsOn] = useState('');
  const [inspectBatch, setInspectBatch] = useState<OrgBatchItem | null>(null);

  // Assign user to batch
  const [assignBatchId, setAssignBatchId] = useState(initialBatches[0]?.id ?? '');
  const [assignUserId, setAssignUserId] = useState('');
  const [assignRole, setAssignRole] = useState<'trainer' | 'student'>('student');

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t && VALID_TABS.includes(t)) setActiveSection(t);
  }, []);

  const trainers = members.filter((m) => m.roleCode === 'trainer');
  const students = members.filter((m) => m.roleCode === 'student');

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: <Building2 className="h-4 w-4" /> },
    { id: 'students', label: 'Students', icon: <GraduationCap className="h-4 w-4" />, badge: students.length },
    { id: 'add-student', label: 'Add Student', icon: <UserPlus className="h-4 w-4" /> },
    { id: 'trainers', label: 'Trainers', icon: <Users className="h-4 w-4" />, badge: trainers.length },
    { id: 'add-trainer', label: 'Add Trainer', icon: <UserPlus className="h-4 w-4" /> },
    { id: 'batches', label: 'Batches', icon: <Layers className="h-4 w-4" />, badge: batches.length },
    { id: 'create-batch', label: 'Create Batch', icon: <PlusCircle className="h-4 w-4" /> },
    { id: 'assignments', label: 'Assignments', icon: <Link2 className="h-4 w-4" /> },
    { id: 'examinations', label: 'Examinations', icon: <ClipboardList className="h-4 w-4" />, badge: initialExams.length },
    { id: 'results', label: 'Results', icon: <Award className="h-4 w-4" /> },
    { id: 'reports', label: 'Reports & Export', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { id: 'certificates', label: 'Certificates', icon: <Award className="h-4 w-4" />, badge: certs.length },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  const refreshData = async () => {
    if (!organizationId) return;
    const [mList, bList] = await Promise.all([
      apiRequest<OrgMemberItem[]>(`/org-admin/members?organizationId=${organizationId}`),
      apiRequest<OrgBatchItem[]>(`/org-admin/batches?organizationId=${organizationId}`),
    ]);
    setMembers(mList);
    setBatches(bList);
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationId) return;
    setLoading(true);
    setNotice(null);
    try {
      await apiRequest('/org-admin/members', {
        method: 'POST',
        body: {
          organizationId,
          fullName,
          email,
          phone: phone || undefined,
          roleCode: 'student',
          batchId: initialBatchId || undefined,
          studentProfile: {
            rollNumber: rollNumber || undefined,
            registrationNumber: registrationNumber || undefined,
            institutionName: institutionName || undefined,
            universityName: universityName || undefined,
            courseDegree: courseDegree || undefined,
            department: department || undefined,
            branch: branch || undefined,
            semesterYear: semesterYear || undefined,
          },
        },
      });
      await refreshData();
      setFullName(''); setEmail(''); setPhone(''); setInitialBatchId('');
      setRollNumber(''); setRegistrationNumber(''); setInstitutionName(''); setUniversityName('');
      setCourseDegree(''); setDepartment(''); setBranch(''); setSemesterYear('');
      setNotice({ type: 'success', text: `Student "${email}" registered with academic profile & invitation.` });
      setActiveSection('students');
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to register student' });
    } finally {
      setLoading(false);
    }
  };

  const handleAddTrainer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationId) return;
    setLoading(true);
    setNotice(null);
    try {
      const domains = customDomain.trim()
        ? [...selectedDomains, ...customDomain.split(',').map((s) => s.trim()).filter(Boolean)]
        : selectedDomains;
      const skills = skillsText.split(',').map((s) => s.trim()).filter(Boolean);

      await apiRequest('/org-admin/members', {
        method: 'POST',
        body: {
          organizationId,
          fullName,
          email,
          phone: phone || undefined,
          roleCode: 'trainer',
          batchIds: trainerBatchIds,
          trainerProfile: {
            trainerCode: trainerCode || undefined,
            expertiseDomains: domains,
            programmingLanguages: selectedLangs,
            skills,
            experienceYears,
            qualification: qualification || undefined,
          },
        },
      });
      await refreshData();
      setFullName(''); setEmail(''); setPhone(''); setTrainerCode('');
      setSelectedDomains([]); setCustomDomain(''); setSkillsText(''); setQualification('');
      setTrainerBatchIds([]);
      setNotice({ type: 'success', text: `Trainer "${email}" registered and assigned.` });
      setActiveSection('trainers');
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to register trainer' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async (member: OrgMemberItem) => {
    const nextStatus = member.status === 'active' ? 'suspended' : 'active';
    if (!window.confirm(`${nextStatus === 'suspended' ? 'Deactivate' : 'Reactivate'} ${member.email}?`)) return;
    setLoading(true);
    try {
      await apiRequest(`/org-admin/members/${member.id}`, { method: 'PATCH', body: { status: nextStatus } });
      await refreshData();
      setNotice({ type: 'success', text: `${member.email} is now ${nextStatus}.` });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Update failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setLoading(true);
    try {
      await apiRequest(`/org-admin/members/${editingMember.id}`, {
        method: 'PATCH',
        body: { fullName: editName, phone: editPhone, roleCode: editRole },
      });
      await refreshData();
      setEditingMember(null);
      setNotice({ type: 'success', text: 'Member updated.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Update failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationId) return;
    setLoading(true);
    setNotice(null);
    try {
      await apiRequest('/org-admin/batches', {
        method: 'POST',
        body: {
          organizationId,
          name: batchName,
          code: batchCode,
          description: batchDesc || undefined,
          institutionName: bInstitution || undefined,
          courseDegree: bCourse || undefined,
          department: bDepartment || undefined,
          branch: bBranch || undefined,
          semesterYear: bSemester || undefined,
          academicSession: bSession || undefined,
          startsOn: bStartsOn || undefined,
          endsOn: bEndsOn || undefined,
        },
      });
      await refreshData();
      setBatchName(''); setBatchCode(''); setBatchDesc('');
      setBInstitution(''); setBCourse(''); setBDepartment(''); setBBranch('');
      setBSemester(''); setBSession(''); setBStartsOn(''); setBEndsOn('');
      setNotice({ type: 'success', text: `Batch "${batchName}" created.` });
      setActiveSection('batches');
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create batch' });
    } finally {
      setLoading(false);
    }
  };

  const handleArchiveBatch = async (batch: OrgBatchItem) => {
    const next = batch.status === 'active' ? 'archived' : 'active';
    if (!window.confirm(`${next === 'archived' ? 'Archive' : 'Restore'} batch "${batch.name}"?`)) return;
    setLoading(true);
    try {
      await apiRequest(`/org-admin/batches/${batch.id}`, { method: 'PATCH', body: { status: next } });
      await refreshData();
      setNotice({ type: 'success', text: `Batch "${batch.name}" is now ${next}.` });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Batch update failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleAssignToBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignBatchId || !assignUserId) return;
    setLoading(true);
    setNotice(null);
    try {
      await apiRequest(`/org-admin/batches/${assignBatchId}/members`, {
        method: 'POST',
        body: { userId: assignUserId, memberRole: assignRole },
      });
      await refreshData();
      setNotice({ type: 'success', text: 'User assigned to batch.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Assignment failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveFromBatch = async (batchId: string, userId: string) => {
    setLoading(true);
    try {
      await apiRequest(`/org-admin/batches/${batchId}/members/${userId}`, { method: 'DELETE' });
      await refreshData();
    } finally {
      setLoading(false);
    }
  };

  const renderMemberTable = (list: OrgMemberItem[], heading: string, addTab: string, isStudent: boolean) => {
    const filtered = list.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (memberSearch.trim()) {
        const q = memberSearch.toLowerCase();
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          (m.studentProfile?.roll_number ?? '').toLowerCase().includes(q) ||
          (m.trainerProfile?.trainer_code ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
    const paged = filtered.slice((memberPage - 1) * 8, memberPage * 8);

    return (
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-base font-bold">{heading} ({filtered.length})</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input type="text" placeholder="Search name, email, ID..." value={memberSearch} onChange={(e) => { setMemberSearch(e.target.value); setMemberPage(1); }} className="rounded-xl border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setMemberPage(1); }} className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950">
              <option value="all">All Status</option><option value="active">Active</option><option value="suspended">Suspended</option>
            </select>
            <button type="button" onClick={() => setActiveSection(addTab)} className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700">+ Add</button>
          </div>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-3 pr-4">User</th>
                <th className="py-3 pr-4">{isStudent ? 'Roll / Academic' : 'Expertise / Exp'}</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {paged.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white">
                        {(m.fullName?.[0] ?? m.email?.[0] ?? 'U').toUpperCase()}
                      </span>
                      <div>
                        <div className="font-semibold">{m.fullName || '—'}</div>
                        <div className="text-xs text-slate-500">{m.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-400">
                    {isStudent ? (
                      m.studentProfile ? `${m.studentProfile.roll_number || 'No Roll'} • ${m.studentProfile.course_degree || ''} ${m.studentProfile.branch || ''}` : '—'
                    ) : (
                      m.trainerProfile ? `${(m.trainerProfile.expertise_domains ?? []).slice(0, 2).join(', ') || 'General'} • ${m.trainerProfile.experience_years}y` : '—'
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${m.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'}`}>{m.status}</span>
                  </td>
                  <td className="py-3 text-right space-x-1.5">
                    <button type="button" onClick={() => setInspectMember(m)} className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-medium dark:border-slate-700">View</button>
                    <button type="button" onClick={() => { setEditingMember(m); setEditName(m.fullName); setEditPhone(m.phone ?? ''); setEditRole(m.roleCode as 'trainer' | 'student' | 'org_admin'); }} className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-medium dark:border-slate-700">Edit</button>
                    <button type="button" onClick={() => handleToggleStatus(m)} className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-medium text-amber-700 dark:border-slate-700 dark:text-amber-300">{m.status === 'active' ? 'Deactivate' : 'Activate'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <DataTablePagination total={filtered.length} page={memberPage} pageSize={8} onPageChange={setMemberPage} />
      </section>
    );
  };

  return (
    <DashboardShell
      title="Organization Control"
      roleLabel="Org Admin"
      userEmail={userEmail}
      navItems={navItems}
      activeSection={activeSection}
      onSelectSection={(id) => { setActiveSection(id); setMemberPage(1); }}
      onProfileClick={() => setActiveSection('settings')}
    >
      {notice && (
        <div className={`mb-6 rounded-xl border px-4 py-3 text-sm ${notice.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200' : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'}`}>
          {notice.text}
        </div>
      )}

      {!organizationId ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          No active organization membership found for your account. Ask a Super Admin to assign you to an organization.
        </div>
      ) : (
        <>
          {activeSection === 'overview' && (
            <div className="space-y-8">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Students" value={students.length} hint="Enrolled candidates" tone="blue" icon={<GraduationCap className="h-5 w-5" />} />
                <StatCard label="Trainers" value={trainers.length} hint="Active instructors" tone="indigo" icon={<Users className="h-5 w-5" />} />
                <StatCard label="Batches" value={batches.length} hint="Academic cohorts" tone="emerald" icon={<Layers className="h-5 w-5" />} />
                <StatCard label="Examinations" value={initialExams.length} hint="Organization tests" tone="amber" icon={<ClipboardList className="h-5 w-5" />} />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <button type="button" onClick={() => setActiveSection('add-student')} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-sm font-bold text-blue-600">+ Register Student</div>
                  <div className="mt-1 text-xs text-slate-500">Full academic profile &amp; batch assignment</div>
                </button>
                <button type="button" onClick={() => setActiveSection('add-trainer')} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-sm font-bold text-blue-600">+ Register Trainer</div>
                  <div className="mt-1 text-xs text-slate-500">Domains, skills, experience &amp; batches</div>
                </button>
                <button type="button" onClick={() => setActiveSection('create-batch')} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-sm font-bold text-blue-600">+ Create College/School Batch</div>
                  <div className="mt-1 text-xs text-slate-500">Course, branch, semester &amp; session</div>
                </button>
              </div>
            </div>
          )}

          {activeSection === 'students' && renderMemberTable(students, 'Registered Students', 'add-student', true)}
          {activeSection === 'trainers' && renderMemberTable(trainers, 'Organization Trainers', 'add-trainer', false)}

          {activeSection === 'add-student' && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <h2 className="text-base font-bold">Register Student (Academic &amp; Account Setup)</h2>
              <p className="mt-1 text-xs text-slate-500">Creates a secure Supabase Auth account with password-setup invitation (no plain-text passwords stored).</p>
              <form onSubmit={handleAddStudent} className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name *" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Student Email ID *" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile Number" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={rollNumber} onChange={(e) => setRollNumber(e.target.value)} placeholder="Student Roll Number" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} placeholder="Registration Number" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={institutionName} onChange={(e) => setInstitutionName(e.target.value)} placeholder="College / School Name" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={universityName} onChange={(e) => setUniversityName(e.target.value)} placeholder="University Name" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={courseDegree} onChange={(e) => setCourseDegree(e.target.value)} placeholder="Course / Degree (e.g., B.Tech)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="Department" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="Branch (e.g., CSE)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={semesterYear} onChange={(e) => setSemesterYear(e.target.value)} placeholder="Semester / Year (e.g., 5th Sem)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <select value={initialBatchId} onChange={(e) => setInitialBatchId(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                  <option value="">Assign Batch (optional)...</option>
                  {batches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                </select>
                <div className="md:col-span-2 lg:col-span-3">
                  <button type="submit" disabled={loading} className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                    {loading ? 'Registering Student...' : 'Register Student'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {activeSection === 'add-trainer' && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <h2 className="text-base font-bold">Register Trainer (Expertise &amp; Batch Assignment)</h2>
              <form onSubmit={handleAddTrainer} className="mt-5 space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name *" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email ID *" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile Number" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <input type="text" value={trainerCode} onChange={(e) => setTrainerCode(e.target.value)} placeholder="Trainer ID (e.g., TR-101)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <input type="text" value={qualification} onChange={(e) => setQualification(e.target.value)} placeholder="Qualification (e.g., M.Tech CSE)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <input type="number" min={0} value={experienceYears} onChange={(e) => setExperienceYears(Number(e.target.value))} placeholder="Experience (Years)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-500">Domain / Area of Expertise (Select Multiple)</label>
                  <div className="flex flex-wrap gap-2">
                    {EXPERTISE_DOMAINS.map((dom) => {
                      const active = selectedDomains.includes(dom);
                      return (
                        <button
                          key={dom}
                          type="button"
                          onClick={() => setSelectedDomains((p) => active ? p.filter((x) => x !== dom) : [...p, dom])}
                          className={`rounded-full px-3 py-1 text-xs font-semibold transition ${active ? 'bg-blue-600 text-white' : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}
                        >
                          {dom}
                        </button>
                      );
                    })}
                  </div>
                  <input type="text" value={customDomain} onChange={(e) => setCustomDomain(e.target.value)} placeholder="Custom domains (comma-separated, optional)" className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-500">Programming Languages</label>
                    <div className="flex flex-wrap gap-2">
                      {PROGRAMMING_LANGS.map((lang) => {
                        const active = selectedLangs.includes(lang);
                        return (
                          <button
                            key={lang}
                            type="button"
                            onClick={() => setSelectedLangs((p) => active ? p.filter((x) => x !== lang) : [...p, lang])}
                            className={`rounded-lg px-3 py-1 text-xs font-semibold ${active ? 'bg-indigo-600 text-white' : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}
                          >
                            {lang}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-500">Additional Skills</label>
                    <input type="text" value={skillsText} onChange={(e) => setSkillsText(e.target.value)} placeholder="Docker, System Design, Spring Boot (comma-separated)" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-500">Assign Batches</label>
                  <div className="flex flex-wrap gap-2">
                    {batches.map((b) => {
                      const active = trainerBatchIds.includes(b.id);
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setTrainerBatchIds((p) => active ? p.filter((x) => x !== b.id) : [...p, b.id])}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${active ? 'bg-emerald-600 text-white' : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}
                        >
                          {b.name} ({b.code})
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button type="submit" disabled={loading} className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  {loading ? 'Registering Trainer...' : 'Create Trainer Account'}
                </button>
              </form>
            </section>
          )}

          {activeSection === 'batches' && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold">Batches ({batches.length})</h2>
                <div className="flex items-center gap-2">
                  <input type="text" placeholder="Search batches..." value={batchSearch} onChange={(e) => setBatchSearch(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <button type="button" onClick={() => setActiveSection('create-batch')} className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700">+ Create Batch</button>
                </div>
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {batches.filter((b) => !batchSearch.trim() || b.name.toLowerCase().includes(batchSearch.toLowerCase()) || b.code.toLowerCase().includes(batchSearch.toLowerCase())).map((b) => (
                  <div key={b.id} className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-semibold">{b.name}</span>
                        <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{b.code}</span>
                      </div>
                      <span className="text-xs uppercase text-slate-500">{b.status}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {b.courseDegree || ''} {b.branch ? `• ${b.branch}` : ''} {b.semesterYear ? `• ${b.semesterYear}` : ''} • {b.members.length} members
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button type="button" onClick={() => setInspectBatch(b)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-700">Batch Details</button>
                      <button type="button" onClick={() => handleArchiveBatch(b)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-amber-700 dark:border-slate-700 dark:text-amber-300">
                        {b.status === 'active' ? 'Archive' : 'Restore'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeSection === 'create-batch' && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <h2 className="text-base font-bold">Create Academic / Corporate Batch</h2>
              <form onSubmit={handleCreateBatch} className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <input type="text" required value={batchName} onChange={(e) => setBatchName(e.target.value)} placeholder="Batch Name * (e.g., B.Tech CSE 2026 - Batch A)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" required value={batchCode} onChange={(e) => setBatchCode(e.target.value)} placeholder="Batch Code * (e.g., CSE26A)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm uppercase dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={bInstitution} onChange={(e) => setBInstitution(e.target.value)} placeholder="School / College / University" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={bCourse} onChange={(e) => setBCourse(e.target.value)} placeholder="Course (e.g., B.Tech)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={bDepartment} onChange={(e) => setBDepartment(e.target.value)} placeholder="Department" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={bBranch} onChange={(e) => setBBranch(e.target.value)} placeholder="Branch (e.g., Computer Science)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={bSemester} onChange={(e) => setBSemester(e.target.value)} placeholder="Semester / Year (e.g., 5th Semester)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={bSession} onChange={(e) => setBSession(e.target.value)} placeholder="Academic Session (e.g., 2025-2026)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={batchDesc} onChange={(e) => setBatchDesc(e.target.value)} placeholder="Description (optional)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <div>
                  <label className="mb-1 block text-xs text-slate-500">Batch Start Date</label>
                  <input type="date" value={bStartsOn} onChange={(e) => setBStartsOn(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-500">Batch End Date</label>
                  <input type="date" value={bEndsOn} onChange={(e) => setBEndsOn(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </div>
                <div className="flex items-end">
                  <button type="submit" disabled={loading} className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                    {loading ? 'Creating...' : 'Create Batch'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {activeSection === 'assignments' && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <h2 className="text-base font-bold">Assign Trainers &amp; Students to Batches</h2>
              <form onSubmit={handleAssignToBatch} className="mt-4 flex flex-wrap gap-3">
                <select required value={assignBatchId} onChange={(e) => setAssignBatchId(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                  <option value="">Select Batch...</option>
                  {batches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                </select>
                <select required value={assignUserId} onChange={(e) => setAssignUserId(e.target.value)} className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                  <option value="">Select User...</option>
                  {members.map((m) => <option key={m.userId} value={m.userId}>{m.fullName || m.email} ({m.roleCode})</option>)}
                </select>
                <select value={assignRole} onChange={(e) => setAssignRole(e.target.value as 'trainer' | 'student')} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                  <option value="student">As Student</option><option value="trainer">As Trainer</option>
                </select>
                <button type="submit" disabled={loading} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">Assign</button>
              </form>
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {batches.map((b) => (
                  <div key={b.id} className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                    <div className="font-semibold">{b.name} ({b.code})</div>
                    <div className="mt-3 space-y-1.5">
                      {b.members.length === 0 ? <p className="text-xs text-slate-500">No members assigned.</p> : b.members.map((bm) => (
                        <div key={bm.id} className="flex items-center justify-between text-xs">
                          <span>{bm.fullName || bm.email} <span className="text-slate-400">({bm.memberRole})</span></span>
                          <button type="button" onClick={() => handleRemoveFromBatch(b.id, bm.userId)} className="text-red-600 hover:underline">Remove</button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeSection === 'examinations' && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <h2 className="text-base font-bold">Organization Examinations ({initialExams.length})</h2>
              <div className="mt-4 space-y-2.5">
                {initialExams.map((ex) => (
                  <div key={ex.id} className="flex items-center justify-between rounded-xl border border-slate-200/80 p-4 text-sm dark:border-slate-800">
                    <div><div className="font-semibold">{ex.title}</div><div className="text-xs text-slate-500">{ex.duration_minutes} mins • {ex.total_marks} marks</div></div>
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{ex.status}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeSection === 'results' && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <h2 className="text-base font-bold">Organization Results ({initialResults.length})</h2>
              <div className="mt-4 space-y-2.5">
                {initialResults.length === 0 ? <p className="text-sm text-slate-500">No results generated yet.</p> : initialResults.map((r) => (
                  <div key={r.id} className="flex items-center justify-between rounded-xl border border-slate-200/80 p-4 text-sm dark:border-slate-800">
                    <div><div className="font-semibold">{r.profiles?.full_name || r.profiles?.email}</div><div className="text-xs text-slate-500">{r.exams?.title} • {r.total_score}/{r.max_score} ({r.percentage}%)</div></div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{r.status}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeSection === 'reports' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
                <h2 className="text-base font-bold">Student Data Export</h2>
                <p className="mt-1 text-xs text-slate-500">Filter by batch, course, semester, or status and download in XLSX or branded PDF.</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <select value={expBatchId} onChange={(e) => setExpBatchId(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                    <option value="">All Batches</option>
                    {batches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                  </select>
                  <select value={expStatus} onChange={(e) => setExpStatus(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                  <input type="text" placeholder="Filter Course (e.g. B.Tech)" value={expCourse} onChange={(e) => setExpCourse(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
                  <input type="text" placeholder="Filter Semester (e.g. 5th)" value={expSemester} onChange={(e) => setExpSemester(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {(['xlsx', 'pdf'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => {
                        const qs = new URLSearchParams({ format: fmt });
                        if (organizationId) qs.set('organizationId', organizationId);
                        if (expBatchId) qs.set('batchId', expBatchId);
                        if (expCourse) qs.set('course', expCourse);
                        if (expSemester) qs.set('semester', expSemester);
                        if (expStatus !== 'all') qs.set('status', expStatus);
                        void apiDownload(`/reports/students/export?${qs.toString()}`, `students-report.${fmt}`);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Download className="h-3.5 w-3.5" /> Export {fmt.toUpperCase()}
                    </button>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
                <h2 className="text-base font-bold">Examination Report Export</h2>
                <p className="mt-1 text-xs text-slate-500">Download official BIG-O Labs examination reports with attendance, grades, and timestamps.</p>
                <div className="mt-4 space-y-3">
                  <select value={expExamId} onChange={(e) => setExpExamId(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                    {initialExams.map((ex) => <option key={ex.id} value={ex.id}>{ex.title} ({ex.total_marks}m)</option>)}
                  </select>
                  <select value={expBatchId} onChange={(e) => setExpBatchId(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                    <option value="">All Batches</option>
                    {batches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                  </select>
                  <div className="flex flex-wrap gap-2">
                    {(['xlsx', 'pdf'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        disabled={!expExamId}
                        onClick={() => {
                          const qs = new URLSearchParams({ format: fmt });
                          if (expBatchId) qs.set('batchId', expBatchId);
                          void apiDownload(`/reports/exams/${expExamId}/export?${qs.toString()}`, `exam-report.${fmt}`);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" /> Export {fmt.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          )}

          {activeSection === 'certificates' && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold">Certificate Management ({certs.length})</h2>
                  <p className="mt-1 text-xs text-slate-500">Download individual PDFs, bulk batch ZIPs, or revoke certificates.</p>
                </div>
                <div className="flex items-center gap-2">
                  <select value={certBatchId} onChange={(e) => setCertBatchId(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950">
                    {batches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                  </select>
                  <button
                    type="button"
                    disabled={!certBatchId}
                    onClick={() => apiDownload(`/certificates/batch/${certBatchId}/zip`, `certificates-${certBatchId.slice(0, 8)}.zip`)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Bulk Batch ZIP
                  </button>
                </div>
              </div>
              <div className="mt-4 space-y-2.5">
                {certs.length === 0 ? <p className="text-sm text-slate-500">No certificates issued yet.</p> : certs.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-3.5 text-xs dark:border-slate-800">
                    <div>
                      <div className="font-semibold">{c.profiles?.full_name || c.profiles?.email} — {c.exams?.title}</div>
                      <div className="font-mono text-slate-500">{c.certificate_code} • Grade: {c.grade || 'Pass'} • {c.status}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => apiDownload(`/certificates/${c.id}/pdf`, `${c.certificate_code}.pdf`)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        PDF
                      </button>
                      {c.status === 'active' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiRequest(`/certificates/${c.id}/revoke`, { method: 'POST', body: { reason: 'Revoked by Org Admin' } });
                              setCerts((prev) => prev.map((item) => item.id === c.id ? { ...item, status: 'revoked' } : item));
                              setNotice({ type: 'success', text: `Revoked certificate ${c.certificate_code}.` });
                            } catch (err) {
                              setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Revoke failed' });
                            }
                          }}
                          className="rounded-lg border border-red-200 px-2.5 py-1 font-semibold text-red-600 hover:bg-red-50 dark:border-red-900"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeSection === 'analytics' && (
            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
                <h2 className="text-base font-bold">Member Distribution</h2>
                <div className="mt-4 space-y-3 text-sm">
                  <div className="flex justify-between"><span>Students</span><span className="font-bold">{students.length}</span></div>
                  <div className="flex justify-between"><span>Trainers</span><span className="font-bold">{trainers.length}</span></div>
                  <div className="flex justify-between"><span>Active Batches</span><span className="font-bold">{batches.filter((b) => b.status === 'active').length}</span></div>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
                <h2 className="text-base font-bold">Published Results Rate</h2>
                <div className="mt-4 space-y-3 text-sm">
                  <div className="flex justify-between"><span>Total Exams</span><span className="font-bold">{initialExams.length}</span></div>
                  <div className="flex justify-between"><span>Published Exams</span><span className="font-bold">{initialExams.filter((e) => e.results_published).length}</span></div>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'settings' && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <div className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-blue-600" /><h2 className="text-base font-bold">Organization Settings</h2></div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 text-sm">
                <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">Default Exam Duration: <strong>{initialSettings?.default_exam_duration_minutes ?? 90} mins</strong></div>
                <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">Require Desktop App: <strong>{initialSettings?.require_desktop_app ? 'Yes' : 'No'}</strong></div>
                <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">Default Proctoring: <strong>{initialSettings?.default_proctoring_enabled ? 'Enabled' : 'Disabled'}</strong></div>
                <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">Trainer Result Publishing: <strong>{initialSettings?.allow_trainer_publish_results ? 'Allowed' : 'Org Admin Controlled'}</strong></div>
              </div>
            </section>
          )}
        </>
      )}

      {/* Inspect Student/Trainer Profile Modal */}
      {inspectMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-lg font-bold text-white">
                {(inspectMember.fullName?.[0] ?? inspectMember.email?.[0] ?? 'U').toUpperCase()}
              </span>
              <div>
                <h3 className="text-base font-bold">{inspectMember.fullName}</h3>
                <p className="text-xs text-slate-500">{inspectMember.email} • {inspectMember.roleName}</p>
              </div>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              {inspectMember.studentProfile && (
                <>
                  <div><strong>Roll No:</strong> {inspectMember.studentProfile.roll_number || '—'} • <strong>Reg No:</strong> {inspectMember.studentProfile.registration_number || '—'}</div>
                  <div><strong>Institution:</strong> {inspectMember.studentProfile.institution_name || '—'} ({inspectMember.studentProfile.university_name || '—'})</div>
                  <div><strong>Course / Branch:</strong> {inspectMember.studentProfile.course_degree || '—'} / {inspectMember.studentProfile.branch || '—'} ({inspectMember.studentProfile.semester_year || '—'})</div>
                </>
              )}
              {inspectMember.trainerProfile && (
                <>
                  <div><strong>Trainer ID:</strong> {inspectMember.trainerProfile.trainer_code || '—'} • <strong>Experience:</strong> {inspectMember.trainerProfile.experience_years} yrs</div>
                  <div><strong>Qualification:</strong> {inspectMember.trainerProfile.qualification || '—'}</div>
                  <div><strong>Expertise:</strong> {(inspectMember.trainerProfile.expertise_domains ?? []).join(', ') || '—'}</div>
                  <div><strong>Languages:</strong> {(inspectMember.trainerProfile.programming_languages ?? []).join(', ') || '—'}</div>
                </>
              )}
            </div>
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setInspectMember(null)} className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Details Modal */}
      {inspectBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950">
            <h3 className="text-base font-bold">{inspectBatch.name} ({inspectBatch.code})</h3>
            <p className="mt-1 text-xs text-slate-500">
              {inspectBatch.institutionName || ''} {inspectBatch.courseDegree ? `• ${inspectBatch.courseDegree}` : ''} {inspectBatch.branch ? `• ${inspectBatch.branch}` : ''} {inspectBatch.semesterYear ? `• ${inspectBatch.semesterYear}` : ''}
            </p>
            <div className="mt-4 max-h-60 space-y-2 overflow-y-auto text-xs">
              {inspectBatch.members.length === 0 ? <p className="text-slate-500">No members in this batch.</p> : inspectBatch.members.map((bm) => (
                <div key={bm.id} className="flex justify-between rounded-lg border border-slate-200 p-2 dark:border-slate-800">
                  <span>{bm.fullName || bm.email}</span>
                  <span className="uppercase font-semibold text-blue-600">{bm.memberRole}</span>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setInspectBatch(null)} className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950">
            <h3 className="text-base font-bold">Edit Member: {editingMember.email}</h3>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3">
              <input type="text" required value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
              <input type="tel" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} placeholder="Phone" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
              <select value={editRole} onChange={(e) => setEditRole(e.target.value as 'trainer' | 'student' | 'org_admin')} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                <option value="student">Student</option><option value="trainer">Trainer</option><option value="org_admin">Organization Admin</option>
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingMember(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700">Cancel</button>
                <button type="submit" disabled={loading} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
