'use client';

import { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Building2,
  ClipboardList,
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
import { apiRequest } from '@/lib/api';

export interface OrgMemberItem {
  id: string;
  organizationId: string;
  userId: string;
  status: string;
  joinedAt: string;
  fullName: string;
  email: string;
  roleCode: string;
  roleName: string;
}

export interface OrgBatchItem {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  description: string | null;
  status: string;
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
}: {
  userEmail: string;
  organizationId: string | null;
  initialMembers: OrgMemberItem[];
  initialBatches: OrgBatchItem[];
  initialExams: Array<{ id: string; title: string; duration_minutes: number; total_marks: number; status: string; results_published: boolean }>;
  initialResults: Array<{ id: string; total_score: number; max_score: number; percentage: number; status: string; exams: { title?: string } | null; profiles: { full_name?: string; email?: string } | null }>;
  initialSettings: { default_proctoring_enabled?: boolean; default_exam_duration_minutes?: number; require_desktop_app?: boolean; allow_trainer_publish_results?: boolean } | null;
}) {
  const [activeSection, setActiveSection] = useState('overview');
  const [members, setMembers] = useState<OrgMemberItem[]>(initialMembers);
  const [batches, setBatches] = useState<OrgBatchItem[]>(initialBatches);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters & Pagination
  const [memberSearch, setMemberSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [memberPage, setMemberPage] = useState(1);

  // Add Trainer / Student form
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [initialBatchId, setInitialBatchId] = useState('');

  // Edit User Modal
  const [editingMember, setEditingMember] = useState<OrgMemberItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<'trainer' | 'student' | 'org_admin'>('student');

  // Create Batch
  const [batchName, setBatchName] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [batchDesc, setBatchDesc] = useState('');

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
    { id: 'trainers', label: 'Trainers', icon: <Users className="h-4 w-4" />, badge: trainers.length },
    { id: 'add-trainer', label: 'Add Trainer', icon: <UserPlus className="h-4 w-4" /> },
    { id: 'students', label: 'Students', icon: <GraduationCap className="h-4 w-4" />, badge: students.length },
    { id: 'add-student', label: 'Add Student', icon: <UserPlus className="h-4 w-4" /> },
    { id: 'batches', label: 'Batches', icon: <Layers className="h-4 w-4" />, badge: batches.length },
    { id: 'create-batch', label: 'Create Batch', icon: <PlusCircle className="h-4 w-4" /> },
    { id: 'assignments', label: 'Assignments', icon: <Link2 className="h-4 w-4" /> },
    { id: 'examinations', label: 'Examinations', icon: <ClipboardList className="h-4 w-4" />, badge: initialExams.length },
    { id: 'results', label: 'Results', icon: <Award className="h-4 w-4" /> },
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

  const handleAddMember = async (e: React.FormEvent, roleCode: 'trainer' | 'student') => {
    e.preventDefault();
    if (!organizationId) return;
    setLoading(true);
    setNotice(null);
    try {
      await apiRequest('/org-admin/members', {
        method: 'POST',
        body: { organizationId, fullName, email, roleCode, batchId: initialBatchId || undefined },
      });
      await refreshData();
      setFullName('');
      setEmail('');
      setInitialBatchId('');
      setNotice({ type: 'success', text: `${roleCode === 'trainer' ? 'Trainer' : 'Student'} added successfully.` });
      setActiveSection(roleCode === 'trainer' ? 'trainers' : 'students');
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to add user' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async (member: OrgMemberItem) => {
    const nextStatus = member.status === 'active' ? 'suspended' : 'active';
    if (!window.confirm(`${nextStatus === 'suspended' ? 'Deactivate' : 'Reactivate'} ${member.email}?`)) return;
    setLoading(true);
    setNotice(null);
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
        body: { fullName: editName, roleCode: editRole },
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
        body: { organizationId, name: batchName, code: batchCode, description: batchDesc || undefined },
      });
      await refreshData();
      setBatchName('');
      setBatchCode('');
      setBatchDesc('');
      setNotice({ type: 'success', text: `Batch "${batchName}" created.` });
      setActiveSection('batches');
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create batch' });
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

  const renderMemberTable = (list: OrgMemberItem[], heading: string, addTab: string) => {
    const filtered = list.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (memberSearch.trim()) {
        const q = memberSearch.toLowerCase();
        return m.fullName.toLowerCase().includes(q) || m.email.toLowerCase().includes(q);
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
              <input type="text" placeholder="Search name or email..." value={memberSearch} onChange={(e) => { setMemberSearch(e.target.value); setMemberPage(1); }} className="rounded-xl border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setMemberPage(1); }} className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950">
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
            <button type="button" onClick={() => setActiveSection(addTab)} className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700">
              + Add
            </button>
          </div>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
              <tr><th className="py-3 pr-4">Name</th><th className="py-3 pr-4">Email</th><th className="py-3 pr-4">Status</th><th className="py-3 text-right">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {paged.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 pr-4 font-medium">{m.fullName || '—'}</td>
                  <td className="py-3 pr-4 text-slate-500">{m.email}</td>
                  <td className="py-3 pr-4">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${m.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'}`}>
                      {m.status}
                    </span>
                  </td>
                  <td className="py-3 text-right space-x-2">
                    <button type="button" onClick={() => { setEditingMember(m); setEditName(m.fullName); setEditRole(m.roleCode as 'trainer' | 'student' | 'org_admin'); }} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-700">Edit</button>
                    <button type="button" onClick={() => handleToggleStatus(m)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-amber-700 dark:border-slate-700 dark:text-amber-300">
                      {m.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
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
                <StatCard label="Trainers" value={trainers.length} hint="Active instructors" tone="blue" icon={<Users className="h-5 w-5" />} />
                <StatCard label="Students" value={students.length} hint="Enrolled candidates" tone="indigo" icon={<GraduationCap className="h-5 w-5" />} />
                <StatCard label="Batches" value={batches.length} hint="Learning cohorts" tone="emerald" icon={<Layers className="h-5 w-5" />} />
                <StatCard label="Examinations" value={initialExams.length} hint="Organization tests" tone="amber" icon={<ClipboardList className="h-5 w-5" />} />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <button type="button" onClick={() => setActiveSection('add-trainer')} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-sm font-bold text-blue-600">+ Add Trainer</div>
                  <div className="mt-1 text-xs text-slate-500">Provision an instructor account</div>
                </button>
                <button type="button" onClick={() => setActiveSection('add-student')} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-sm font-bold text-blue-600">+ Add Student</div>
                  <div className="mt-1 text-xs text-slate-500">Enroll a candidate into a batch</div>
                </button>
                <button type="button" onClick={() => setActiveSection('create-batch')} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-sm font-bold text-blue-600">+ Create Batch</div>
                  <div className="mt-1 text-xs text-slate-500">Organize cohorts and schedules</div>
                </button>
              </div>
            </div>
          )}

          {activeSection === 'trainers' && renderMemberTable(trainers, 'Organization Trainers', 'add-trainer')}
          {activeSection === 'students' && renderMemberTable(students, 'Organization Students', 'add-student')}

          {(activeSection === 'add-trainer' || activeSection === 'add-student') && (
            <section className="max-w-xl rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <h2 className="text-base font-bold">{activeSection === 'add-trainer' ? 'Add New Trainer' : 'Add New Student'}</h2>
              <form onSubmit={(e) => handleAddMember(e, activeSection === 'add-trainer' ? 'trainer' : 'student')} className="mt-4 space-y-3.5">
                <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email Address" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <select value={initialBatchId} onChange={(e) => setInitialBatchId(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                  <option value="">Optional: Assign to batch...</option>
                  {batches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                </select>
                <button type="submit" disabled={loading} className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  {loading ? 'Provisioning...' : activeSection === 'add-trainer' ? 'Create Trainer Account' : 'Create Student Account'}
                </button>
              </form>
            </section>
          )}

          {activeSection === 'batches' && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">Batches ({batches.length})</h2>
                <button type="button" onClick={() => setActiveSection('create-batch')} className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700">+ Create Batch</button>
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {batches.map((b) => (
                  <div key={b.id} className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{b.name}</span>
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{b.code}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{b.members.length} assigned member(s)</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeSection === 'create-batch' && (
            <section className="max-w-xl rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <h2 className="text-base font-bold">Create Batch</h2>
              <form onSubmit={handleCreateBatch} className="mt-4 space-y-3.5">
                <input type="text" required value={batchName} onChange={(e) => setBatchName(e.target.value)} placeholder="Batch Name (e.g., CS 2026)" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" required value={batchCode} onChange={(e) => setBatchCode(e.target.value)} placeholder="Batch Code (e.g., CS26)" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm uppercase dark:border-slate-700 dark:bg-slate-950" />
                <input type="text" value={batchDesc} onChange={(e) => setBatchDesc(e.target.value)} placeholder="Description (optional)" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                <button type="submit" disabled={loading} className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  {loading ? 'Creating...' : 'Create Batch'}
                </button>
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
                  <option value="student">As Student</option>
                  <option value="trainer">As Trainer</option>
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
                    <div>
                      <div className="font-semibold">{ex.title}</div>
                      <div className="text-xs text-slate-500">{ex.duration_minutes} mins • {ex.total_marks} marks</div>
                    </div>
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
                    <div>
                      <div className="font-semibold">{r.profiles?.full_name || r.profiles?.email}</div>
                      <div className="text-xs text-slate-500">{r.exams?.title} • {r.total_score}/{r.max_score} ({r.percentage}%)</div>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{r.status}</span>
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
                  <div className="flex justify-between"><span>Trainers</span><span className="font-bold">{trainers.length}</span></div>
                  <div className="flex justify-between"><span>Students</span><span className="font-bold">{students.length}</span></div>
                  <div className="flex justify-between"><span>Active Batches</span><span className="font-bold">{batches.length}</span></div>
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

      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950">
            <h3 className="text-base font-bold">Edit Member: {editingMember.email}</h3>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3">
              <input type="text" required value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
              <select value={editRole} onChange={(e) => setEditRole(e.target.value as 'trainer' | 'student' | 'org_admin')} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                <option value="student">Student</option>
                <option value="trainer">Trainer</option>
                <option value="org_admin">Organization Admin</option>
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
