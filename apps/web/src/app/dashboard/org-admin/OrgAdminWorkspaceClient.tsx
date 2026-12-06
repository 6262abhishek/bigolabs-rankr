'use client';

import { useState } from 'react';
import { Layers, Search, UserPlus, Users } from 'lucide-react';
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

export function OrgAdminWorkspaceClient({
  organizationId,
  initialMembers,
  initialBatches,
}: {
  organizationId: string | null;
  initialMembers: OrgMemberItem[];
  initialBatches: OrgBatchItem[];
}) {
  const [members, setMembers] = useState<OrgMemberItem[]>(initialMembers);
  const [batches, setBatches] = useState<OrgBatchItem[]>(initialBatches);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add Trainer / Student form
  const [addRole, setAddRole] = useState<'trainer' | 'student'>('trainer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [initialBatchId, setInitialBatchId] = useState('');

  // Search & Filter users
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Edit User Modal
  const [editingMember, setEditingMember] = useState<OrgMemberItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<'trainer' | 'student' | 'org_admin'>('student');

  // Create Batch form
  const [batchName, setBatchName] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [batchDesc, setBatchDesc] = useState('');

  // Assign user to batch
  const [assignBatchId, setAssignBatchId] = useState(initialBatches[0]?.id ?? '');
  const [assignUserId, setAssignUserId] = useState('');
  const [assignRole, setAssignRole] = useState<'trainer' | 'student'>('student');

  const refreshData = async () => {
    if (!organizationId) return;
    const [mList, bList] = await Promise.all([
      apiRequest<OrgMemberItem[]>(`/org-admin/members?organizationId=${organizationId}`),
      apiRequest<OrgBatchItem[]>(`/org-admin/batches?organizationId=${organizationId}`),
    ]);
    setMembers(mList);
    setBatches(bList);
  };

  const handleAddMember = async (e: React.FormEvent) => {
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
          roleCode: addRole,
          batchId: initialBatchId || undefined,
        },
      });
      await refreshData();
      setFullName('');
      setEmail('');
      setInitialBatchId('');
      setNotice({ type: 'success', text: `${addRole === 'trainer' ? 'Trainer' : 'Student'} "${email}" added.` });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to add user' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async (member: OrgMemberItem) => {
    const nextStatus = member.status === 'active' ? 'suspended' : 'active';
    if (!window.confirm(`${nextStatus === 'suspended' ? 'Deactivate' : 'Reactivate'} ${member.email}?`)) {
      return;
    }
    setLoading(true);
    setNotice(null);
    try {
      await apiRequest(`/org-admin/members/${member.id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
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
    setNotice(null);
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

  const filteredMembers = members.filter((m) => {
    if (roleFilter !== 'all' && m.roleCode !== roleFilter) return false;
    if (statusFilter !== 'all' && m.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return m.fullName.toLowerCase().includes(q) || m.email.toLowerCase().includes(q);
    }
    return true;
  });

  if (!organizationId) {
    return (
      <div className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        No active organization membership found for your account. Ask a Super Admin to assign you to an organization.
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-8">
      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Add Trainer / Student + Create Batch */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-semibold">Add Trainer or Student</h2>
          </div>
          <form onSubmit={handleAddMember} className="mt-4 space-y-3">
            <div className="flex gap-2">
              {(['trainer', 'student'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setAddRole(r)}
                  className={`flex-1 rounded-lg py-2 text-xs font-semibold capitalize transition ${
                    addRole === r
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  Add {r}
                </button>
              ))}
            </div>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <select
              value={initialBatchId}
              onChange={(e) => setInitialBatchId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">Optional: Assign to batch...</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-blue-600 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Provisioning...' : `Add ${addRole === 'trainer' ? 'Trainer' : 'Student'}`}
            </button>
          </form>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-semibold">Create Batch</h2>
          </div>
          <form onSubmit={handleCreateBatch} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                placeholder="Batch Name (e.g., CS 2026)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="text"
                required
                value={batchCode}
                onChange={(e) => setBatchCode(e.target.value)}
                placeholder="Code (e.g., CS26)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <input
              type="text"
              value={batchDesc}
              onChange={(e) => setBatchDesc(e.target.value)}
              placeholder="Description (optional)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-blue-600 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Create Batch
            </button>
          </form>
        </section>
      </div>

      {/* Members Search, Filter, Edit & Deactivate */}
      <section id="members" className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-semibold">Trainers &amp; Students ({filteredMembers.length})</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="all">All Roles</option>
              <option value="trainer">Trainers</option>
              <option value="student">Students</option>
              <option value="org_admin">Org Admins</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-3 pr-4">Name</th>
                <th className="py-3 pr-4">Email</th>
                <th className="py-3 pr-4">Role</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredMembers.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 pr-4 font-medium">{m.fullName || '—'}</td>
                  <td className="py-3 pr-4 text-slate-500">{m.email}</td>
                  <td className="py-3 pr-4">{m.roleName}</td>
                  <td className="py-3 pr-4">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        m.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
                      }`}
                    >
                      {m.status}
                    </span>
                  </td>
                  <td className="py-3 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMember(m);
                        setEditName(m.fullName);
                        setEditRole(m.roleCode as 'trainer' | 'student' | 'org_admin');
                      }}
                      className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(m)}
                      className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-amber-700 hover:bg-amber-50 dark:border-slate-700 dark:text-amber-300 dark:hover:bg-slate-900"
                    >
                      {m.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Batch Management & Assignment */}
      <section id="exams" className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
        <h2 className="text-base font-semibold">Batch Management &amp; Assignments</h2>
        <form onSubmit={handleAssignToBatch} className="mt-4 flex flex-wrap gap-3">
          <select
            required
            value={assignBatchId}
            onChange={(e) => setAssignBatchId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Select Batch...</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>
          <select
            required
            value={assignUserId}
            onChange={(e) => setAssignUserId(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Select User...</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.fullName || m.email} ({m.roleCode})
              </option>
            ))}
          </select>
          <select
            value={assignRole}
            onChange={(e) => setAssignRole(e.target.value as 'trainer' | 'student')}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="student">As Student</option>
            <option value="trainer">As Trainer</option>
          </select>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            Assign to Batch
          </button>
        </form>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {batches.map((b) => (
            <div key={b.id} className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="font-semibold">{b.name}</span>
                <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                  {b.code}
                </span>
              </div>
              <div className="mt-3 space-y-1.5">
                {b.members.length === 0 ? (
                  <p className="text-xs text-slate-500">No members assigned yet.</p>
                ) : (
                  b.members.map((bm) => (
                    <div key={bm.id} className="flex items-center justify-between text-xs">
                      <span>
                        {bm.fullName || bm.email} <span className="text-slate-400">({bm.memberRole})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveFromBatch(b.id, bm.userId)}
                        className="text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950">
            <h3 className="text-base font-bold">Edit Member: {editingMember.email}</h3>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Full Name"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as 'trainer' | 'student' | 'org_admin')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="student">Student</option>
                <option value="trainer">Trainer</option>
                <option value="org_admin">Organization Admin</option>
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
