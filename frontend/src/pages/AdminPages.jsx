import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { api } from '../lib/api';
import { formatDate } from '../lib/utils';

const ROLES = ['Company Admin', 'Database Administrator', 'Developer', 'Viewer'];

export function TeamPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [members, setMembers] = useState([]);
  const [form, setForm] = useState({ full_name: '', email: '', role: 'Developer', password: '' });
  const [busy, setBusy] = useState(false);

  const isAdmin = user?.role === 'Company Admin';

  const load = useCallback(async () => {
    const data = await api.get('/auth/team');
    setMembers(data);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const onInvite = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/auth/team', form);
      setForm({ full_name: '', email: '', role: 'Developer', password: '' });
      await load();
      toast.success('Team member added to your company workspace.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const onRoleChange = async (id, role) => {
    try {
      await api.patch(`/auth/team/${id}/role`, { role });
      await load();
      toast.success('Role updated.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const onRemove = async (id) => {
    if (!window.confirm('Remove this user from your workspace?')) return;
    try {
      await api.del(`/auth/team/${id}`);
      await load();
      toast.success('Member removed.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Layout title="Team Management" subtitle={`Manage users and RBAC roles inside ${user?.company?.name}.`}>
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 glass-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Users className="h-4 w-4 text-[#1d6996]" /> Workspace Members ({members.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Last Login</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {members.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{m.full_name}</td>
                    <td className="px-4 py-3 text-slate-600">{m.email}</td>
                    <td className="px-4 py-3">
                      {isAdmin && m.id !== user.id ? (
                        <select
                          value={m.role}
                          onChange={(e) => onRoleChange(m.id, e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
                        >
                          {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                        </select>
                      ) : (
                        <StatusBadge variant="indigo">{m.role}</StatusBadge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{formatDate(m.last_login_at)}</td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        {m.id !== user.id && (
                          <button onClick={() => onRemove(m.id)} className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 glass-card p-5 h-fit">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-4">
            <UserPlus className="h-4 w-4 text-emerald-600" /> Add Team Member
          </h3>
          {isAdmin ? (
            <form onSubmit={onInvite} className="space-y-3">
              <div>
                <label className="text-xs text-slate-600">Full Name</label>
                <input required className="input-field mt-1 text-xs" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-600">Work Email</label>
                <input type="email" required className="input-field mt-1 text-xs" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-600">Role</label>
                <select className="input-field mt-1 text-xs" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-600">Temporary Password (min 8 chars)</label>
                <input type="password" required minLength={8} className="input-field mt-1 text-xs" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </div>
              <button type="submit" disabled={busy} className="btn-primary w-full text-xs mt-2">
                {busy ? 'Adding…' : 'Create Member Account'}
              </button>
            </form>
          ) : (
            <p className="text-xs text-slate-600">Only Company Admins can add or manage workspace members.</p>
          )}
        </div>
      </div>
    </Layout>
  );
}

export function SettingsPage() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [saving, setSaving] = useState(false);

  const onSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.put('/auth/profile', { full_name: fullName });
      setUser(updated);
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout title="Settings & Profile" subtitle="Manage your user profile and review workspace security controls.">
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-card p-6">
          <h3 className="text-base font-semibold text-slate-900 mb-4">User Profile</h3>
          <form onSubmit={onSave} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-600 mb-1">Full Name</label>
              <input className="input-field" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Email</label>
              <input disabled className="input-field opacity-60 cursor-not-allowed" value={user?.email || ''} />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                <div className="text-slate-500">Company</div>
                <div className="font-semibold text-slate-900 mt-0.5">{user?.company?.name}</div>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                <div className="text-slate-500">Role</div>
                <div className="mt-0.5"><StatusBadge variant="indigo">{user?.role}</StatusBadge></div>
              </div>
            </div>
            <button type="submit" disabled={saving} className="btn-primary text-xs">
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </form>
        </div>

        <div className="glass-card p-6 space-y-3">
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            Workspace Security Posture
          </h3>
          {[
            ['Tenant Isolation', 'Strict company_id enforcement on all API resources'],
            ['Credential Storage', 'Fernet symmetric encryption at rest; never sent to browser'],
            ['Query Guardrails', 'Read-only default; destructive Cypher blocked server-side'],
            ['Authentication', 'JWT Bearer tokens + PBKDF2-HMAC-SHA256 password hashing'],
            ['API Protection', 'Sliding-window rate limiting + Pydantic input validation'],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-900">{k}</div>
                <div className="text-[11px] text-slate-600 mt-0.5">{v}</div>
              </div>
              <StatusBadge variant="green">Active</StatusBadge>
            </div>
          ))}
        </div>
      </div>
    </Layout>
  );
}
