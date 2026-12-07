'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  CreditCard,
  Edit3,
  Package,
  PlusCircle,
  Search,
  Settings,
  Shield,
  UserCheck,
  Users,
} from 'lucide-react';
import type { Database } from '@bigolabs/shared';
import { DashboardShell, type NavItem } from '@/components/DashboardShell';
import { DataTablePagination } from '@/components/DataTablePagination';
import { StatCard } from '@/components/StatCard';
import { apiRequest } from '@/lib/api';

type Org = Database['public']['Tables']['organizations']['Row'] & { memberCount?: number };
type Profile = { id: string; email: string; full_name: string; is_active: boolean; is_super_admin: boolean; created_at: string };
type ExamSummary = { id: string; status: string; title: string; total_marks: number };
type SubscriptionRow = Database['public']['Tables']['subscriptions']['Row'] & {
  organizations: { name?: string } | null;
};
type AuditLogRow = Database['public']['Tables']['audit_logs']['Row'];
type ReleaseRow = Database['public']['Tables']['application_releases']['Row'];
type OrgAdminMember = {
  id: string;
  status: string;
  profiles: { full_name?: string; email?: string } | null;
  organizations: { name?: string } | null;
};

const ORG_TYPE_OPTIONS = [
  { value: 'school', label: 'School' },
  { value: 'college', label: 'College' },
  { value: 'university', label: 'University' },
  { value: 'training_institute', label: 'Training Institute' },
  { value: 'it_company', label: 'IT Company' },
  { value: 'corporate', label: 'Corporate' },
] as const;

const VALID_TABS = [
  'overview',
  'organizations',
  'create-org',
  'org-admins',
  'users',
  'analytics',
  'subscriptions',
  'audit-logs',
  'settings',
];

export function SuperAdminDashboardClient({
  userEmail,
  initialOrgs,
  initialProfiles,
  initialOrgAdmins,
  initialExams,
  initialSubscriptions,
  initialAuditLogs,
  initialReleases,
  platformMetrics = {
    activeCertificates: 0,
    revokedCertificates: 0,
    importJobs: 0,
    importedQuestions: 0,
    failedImportQuestions: 0,
  },
}: {
  userEmail: string;
  initialOrgs: Org[];
  initialProfiles: Profile[];
  initialOrgAdmins: OrgAdminMember[];
  initialExams: ExamSummary[];
  initialSubscriptions: SubscriptionRow[];
  initialAuditLogs: AuditLogRow[];
  initialReleases: ReleaseRow[];
  platformMetrics?: {
    activeCertificates: number;
    revokedCertificates: number;
    importJobs: number;
    importedQuestions: number;
    failedImportQuestions: number;
  };
}) {
  const [activeSection, setActiveSection] = useState('overview');
  const [orgs, setOrgs] = useState<Org[]>(initialOrgs);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters & Pagination
  const [orgSearch, setOrgSearch] = useState('');
  const [orgPage, setOrgPage] = useState(1);
  const [userSearch, setUserSearch] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditPage, setAuditPage] = useState(1);

  // Create Org Form
  const [name, setName] = useState('');
  const [orgType, setOrgType] = useState<string>('university');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [address, setAddress] = useState('');
  const [status, setStatus] = useState<'active' | 'suspended' | 'archived'>('active');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');

  // Edit Modal
  const [editingOrg, setEditingOrg] = useState<Org | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPerson, setEditPerson] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editStatus, setEditStatus] = useState<'active' | 'suspended' | 'archived'>('active');

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t && VALID_TABS.includes(t)) setActiveSection(t);
  }, []);

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { id: 'organizations', label: 'Organizations', icon: <Building2 className="h-4 w-4" />, badge: orgs.length },
    { id: 'create-org', label: 'Create Organization', icon: <PlusCircle className="h-4 w-4" /> },
    { id: 'org-admins', label: 'Organization Admins', icon: <UserCheck className="h-4 w-4" />, badge: initialOrgAdmins.length },
    { id: 'users', label: 'Users', icon: <Users className="h-4 w-4" />, badge: initialProfiles.length },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'subscriptions', label: 'Subscriptions', icon: <CreditCard className="h-4 w-4" /> },
    { id: 'audit-logs', label: 'Audit Logs', icon: <Shield className="h-4 w-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setNotice(null);
    try {
      const created = await apiRequest<Org>('/organizations', {
        method: 'POST',
        body: {
          name,
          orgType,
          contactEmail,
          contactPerson,
          contactPhone: contactPhone || undefined,
          address: address || undefined,
          status,
          adminName,
          adminEmail,
        },
      });
      setOrgs([created, ...orgs]);
      setName('');
      setContactEmail('');
      setContactPerson('');
      setContactPhone('');
      setAddress('');
      setAdminName('');
      setAdminEmail('');
      setNotice({
        type: 'success',
        text: `Organization "${created.name}" created and ${adminEmail} assigned as Org Admin.`,
      });
      setActiveSection('organizations');
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create organization' });
    } finally {
      setLoading(false);
    }
  };

  const openEdit = (org: Org) => {
    setEditingOrg(org);
    setEditName(org.name);
    setEditType(org.org_type);
    setEditEmail(org.contact_email ?? '');
    setEditPerson(org.contact_person ?? '');
    setEditPhone(org.contact_phone ?? '');
    setEditAddress(org.address ?? '');
    setEditStatus(org.status as 'active' | 'suspended' | 'archived');
  };

  const handleUpdateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrg) return;
    setLoading(true);
    setNotice(null);
    try {
      const updated = await apiRequest<Org>(`/organizations/${editingOrg.id}`, {
        method: 'PATCH',
        body: {
          name: editName,
          orgType: editType,
          contactEmail: editEmail || undefined,
          contactPerson: editPerson || undefined,
          contactPhone: editPhone,
          address: editAddress,
          status: editStatus,
        },
      });
      setOrgs((prev) => prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)));
      setEditingOrg(null);
      setNotice({ type: 'success', text: `Organization "${updated.name}" updated.` });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Update failed' });
    } finally {
      setLoading(false);
    }
  };

  const filteredOrgs = orgs.filter((o) => {
    if (!orgSearch.trim()) return true;
    const q = orgSearch.toLowerCase();
    return o.name.toLowerCase().includes(q) || o.slug.toLowerCase().includes(q) || (o.contact_email ?? '').toLowerCase().includes(q);
  });
  const pagedOrgs = filteredOrgs.slice((orgPage - 1) * 8, orgPage * 8);

  const filteredUsers = initialProfiles.filter((p) => {
    if (!userSearch.trim()) return true;
    const q = userSearch.toLowerCase();
    return p.full_name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q);
  });
  const pagedUsers = filteredUsers.slice((userPage - 1) * 8, userPage * 8);

  const filteredLogs = initialAuditLogs.filter((l) => {
    if (!auditSearch.trim()) return true;
    const q = auditSearch.toLowerCase();
    return l.action.toLowerCase().includes(q) || l.resource_type.toLowerCase().includes(q);
  });
  const pagedLogs = filteredLogs.slice((auditPage - 1) * 10, auditPage * 10);

  return (
    <DashboardShell
      title="Platform Control Center"
      roleLabel="Super Admin"
      userEmail={userEmail}
      navItems={navItems}
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      onNotificationClick={() => setActiveSection('audit-logs')}
      onProfileClick={() => setActiveSection('settings')}
    >
      {notice && (
        <div
          className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {activeSection === 'overview' && (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Organizations" value={orgs.length} hint="Multi-tenant SaaS orgs" tone="blue" icon={<Building2 className="h-5 w-5" />} />
            <StatCard label="Registered Users" value={initialProfiles.length} hint="Platform accounts" tone="indigo" icon={<Users className="h-5 w-5" />} />
            <StatCard label="Total Exams" value={initialExams.length} hint="Across all tenants" tone="emerald" icon={<Activity className="h-5 w-5" />} />
            <StatCard label="Desktop Releases" value={initialReleases.length} hint="Win / macOS / Linux" tone="amber" icon={<Package className="h-5 w-5" />} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <h2 className="text-base font-bold">Recent Organizations</h2>
                <button type="button" onClick={() => setActiveSection('create-org')} className="text-xs font-semibold text-blue-600 hover:underline">
                  + New Organization
                </button>
              </div>
              <div className="mt-4 space-y-2.5">
                {orgs.slice(0, 5).map((o) => (
                  <div key={o.id} className="flex items-center justify-between rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
                    <div>
                      <div className="text-sm font-semibold">{o.name}</div>
                      <div className="text-xs text-slate-500">{o.org_type} • /{o.slug}</div>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      {o.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <h2 className="text-base font-bold">Recent Security Audit Logs</h2>
                <button type="button" onClick={() => setActiveSection('audit-logs')} className="text-xs font-semibold text-blue-600 hover:underline">
                  View All
                </button>
              </div>
              <div className="mt-4 space-y-2.5">
                {initialAuditLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="rounded-xl border border-slate-200/80 p-3 text-xs dark:border-slate-800">
                    <div className="font-semibold">{log.action}</div>
                    <div className="mt-0.5 text-slate-500">{log.resource_type} • {new Date(log.created_at).toLocaleString()}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'organizations' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-base font-bold">Tenant Organizations ({filteredOrgs.length})</h2>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search name, slug, email..."
                  value={orgSearch}
                  onChange={(e) => { setOrgSearch(e.target.value); setOrgPage(1); }}
                  className="rounded-xl border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('create-org')}
                className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                + Create
              </button>
            </div>
          </div>
          <div className="mt-4 space-y-2.5">
            {pagedOrgs.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                <div>
                  <div className="font-semibold">{o.name}</div>
                  <div className="text-xs text-slate-500">
                    {o.org_type} • /{o.slug} {o.contact_email ? `• ${o.contact_email}` : ''} {o.contact_person ? `• ${o.contact_person}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${o.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'}`}>
                    {o.status}
                  </span>
                  <button type="button" onClick={() => openEdit(o)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                </div>
              </div>
            ))}
          </div>
          <DataTablePagination total={filteredOrgs.length} page={orgPage} pageSize={8} onPageChange={setOrgPage} />
        </section>
      )}

      {activeSection === 'create-org' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Create Organization &amp; Assign Organization Admin</h2>
          <form onSubmit={handleCreateOrg} className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Organization Name *</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="MIT Engineering College" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Organization Type *</label>
              <select value={orgType} onChange={(e) => setOrgType(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                {ORG_TYPE_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Organization Email *</label>
              <input type="email" required value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="exams@mitcollege.edu" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Contact Person *</label>
              <input type="text" required value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} placeholder="Dr. Rajesh Verma" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Phone Number</label>
              <input type="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="+91 98765 43210" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'suspended' | 'archived')} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div className="md:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-xs font-medium text-slate-500">Address</label>
              <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Campus Road, Bengaluru, KA" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Org Admin Name *</label>
              <input type="text" required value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder="Priya Nair" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Org Admin Email *</label>
              <input type="email" required value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="admin@mitcollege.edu" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div className="flex items-end">
              <button type="submit" disabled={loading} className="w-full rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                {loading ? 'Creating...' : 'Create Organization'}
              </button>
            </div>
          </form>
        </section>
      )}

      {activeSection === 'org-admins' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Organization Admins ({initialOrgAdmins.length})</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr><th className="py-3 pr-4">Admin Name</th><th className="py-3 pr-4">Email</th><th className="py-3 pr-4">Organization</th><th className="py-3">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {initialOrgAdmins.map((oa) => (
                  <tr key={oa.id}>
                    <td className="py-3 pr-4 font-medium">{oa.profiles?.full_name || '—'}</td>
                    <td className="py-3 pr-4 text-slate-500">{oa.profiles?.email}</td>
                    <td className="py-3 pr-4">{oa.organizations?.name}</td>
                    <td className="py-3"><span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{oa.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeSection === 'users' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-base font-bold">Platform Users ({filteredUsers.length})</h2>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input type="text" placeholder="Search users..." value={userSearch} onChange={(e) => { setUserSearch(e.target.value); setUserPage(1); }} className="rounded-xl border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr><th className="py-3 pr-4">Name</th><th className="py-3 pr-4">Email</th><th className="py-3 pr-4">Super Admin</th><th className="py-3">Active</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {pagedUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4 font-medium">{u.full_name || '—'}</td>
                    <td className="py-3 pr-4 text-slate-500">{u.email}</td>
                    <td className="py-3 pr-4">{u.is_super_admin ? 'Yes' : 'No'}</td>
                    <td className="py-3">{u.is_active ? 'Active' : 'Inactive'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DataTablePagination total={filteredUsers.length} page={userPage} pageSize={8} onPageChange={setUserPage} />
        </section>
      )}

      {activeSection === 'analytics' && (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <h2 className="text-base font-bold">Organizations by Type</h2>
            <div className="mt-4 space-y-3">
              {ORG_TYPE_OPTIONS.map((t) => {
                const count = orgs.filter((o) => o.org_type === t.value).length;
                return (
                  <div key={t.value} className="flex items-center justify-between text-sm">
                    <span>{t.label}</span>
                    <span className="rounded-full bg-blue-50 px-3 py-0.5 font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <h2 className="text-base font-bold">Examinations by Status</h2>
            <div className="mt-4 space-y-3">
              {['draft', 'scheduled', 'active', 'completed', 'archived'].map((st) => {
                const count = initialExams.filter((e) => e.status === st).length;
                return (
                  <div key={st} className="flex items-center justify-between text-sm capitalize">
                    <span>{st}</span>
                    <span className="rounded-full bg-indigo-50 px-3 py-0.5 font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <h2 className="text-base font-bold">Certificate Analytics</h2>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between"><span>Active Certificates</span><span className="rounded-full bg-emerald-50 px-3 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{platformMetrics.activeCertificates}</span></div>
              <div className="flex items-center justify-between"><span>Revoked Certificates</span><span className="rounded-full bg-red-50 px-3 py-0.5 font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">{platformMetrics.revokedCertificates}</span></div>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <h2 className="text-base font-bold">Bulk Import Statistics</h2>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between"><span>Total Import Jobs</span><span className="font-bold">{platformMetrics.importJobs}</span></div>
              <div className="flex items-center justify-between"><span>Questions Imported</span><span className="font-bold text-emerald-600">{platformMetrics.importedQuestions}</span></div>
              <div className="flex items-center justify-between"><span>Skipped / Invalid Rows</span><span className="font-bold text-amber-600">{platformMetrics.failedImportQuestions}</span></div>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'subscriptions' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Organization Subscriptions</h2>
          <div className="mt-4 space-y-2.5">
            {initialSubscriptions.map((sub) => (
              <div key={sub.id} className="flex items-center justify-between rounded-xl border border-slate-200/80 p-4 text-sm dark:border-slate-800">
                <div>
                  <div className="font-semibold">{sub.organizations?.name}</div>
                  <div className="text-xs text-slate-500">Max Candidates: {sub.max_candidates} • Status: {sub.status}</div>
                </div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold uppercase text-blue-700 dark:bg-blue-950 dark:text-blue-300">{sub.plan_code}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'audit-logs' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-base font-bold">Security Audit Logs ({filteredLogs.length})</h2>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input type="text" placeholder="Filter action or resource..." value={auditSearch} onChange={(e) => { setAuditSearch(e.target.value); setAuditPage(1); }} className="rounded-xl border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
          </div>
          <div className="mt-4 space-y-2">
            {pagedLogs.map((log) => (
              <div key={log.id} className="rounded-xl border border-slate-200/80 p-3 text-xs dark:border-slate-800">
                <div className="font-semibold">{log.action}</div>
                <div className="mt-0.5 text-slate-500">{log.resource_type} • {new Date(log.created_at).toLocaleString()}</div>
              </div>
            ))}
          </div>
          <DataTablePagination total={filteredLogs.length} page={auditPage} pageSize={10} onPageChange={setAuditPage} />
        </section>
      )}

      {activeSection === 'settings' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-bold">Desktop Application Releases &amp; System Config</h2>
          <div className="mt-4 space-y-2.5">
            {initialReleases.map((rel) => (
              <div key={rel.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-4 text-sm dark:border-slate-800">
                <div>
                  <div className="font-semibold capitalize">{rel.platform} ({rel.arch}) — v{rel.version}</div>
                  <div className="text-xs text-slate-500 truncate max-w-xl">{rel.storage_path}</div>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  {rel.is_latest ? 'Latest' : 'Archived'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Edit Modal */}
      {editingOrg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950">
            <h3 className="text-base font-bold">Edit Organization: {editingOrg.name}</h3>
            <form onSubmit={handleUpdateOrg} className="mt-4 space-y-3">
              <input type="text" required value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
              <div className="grid grid-cols-2 gap-3">
                <select value={editType} onChange={(e) => setEditType(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                  {ORG_TYPE_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
                <select value={editStatus} onChange={(e) => setEditStatus(e.target.value as 'active' | 'suspended' | 'archived')} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} placeholder="Contact Email" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
              <div className="grid grid-cols-2 gap-3">
                <input type="text" value={editPerson} onChange={(e) => setEditPerson(e.target.value)} placeholder="Contact Person" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                <input type="tel" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} placeholder="Phone" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
              </div>
              <input type="text" value={editAddress} onChange={(e) => setEditAddress(e.target.value)} placeholder="Address" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingOrg(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700">Cancel</button>
                <button type="submit" disabled={loading} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">{loading ? 'Saving...' : 'Save Changes'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
