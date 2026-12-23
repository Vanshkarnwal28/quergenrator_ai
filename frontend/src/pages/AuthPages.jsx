import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { api } from '../lib/api';
import { BrandMark, HeroGraphCanvas } from '../components/HeroGraphCanvas';

function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="relative min-h-screen flex items-center justify-center px-5 py-12 bg-white overflow-hidden">
      <div className="absolute inset-0 z-0 opacity-75">
        <HeroGraphCanvas density={70} opacity={0.85} />
      </div>
      <div className="relative z-10 w-full max-w-md">
        <div className="text-center mb-7">
          <Link to="/" className="inline-flex mb-5">
            <BrandMark size={28} />
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
        </div>

        <div className="glass-card p-6 sm:p-7">{children}</div>

        <div className="mt-5 text-center text-sm text-slate-600">{footer}</div>
        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-[#1d6996]" />
          Tenant-isolated workspace · Encrypted credentials · JWT Auth
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email, password);
      toast.success('Signed in to your workspace.');
      navigate('/app/overview');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your isolated GraphQuery AI company workspace."
      footer={
        <>
          New organization?{' '}
          <Link to="/register" className="text-[#1d6996] hover:text-[#14557c] font-medium">
            Register your company
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Work Email</label>
          <input
            type="email"
            required
            className="input-field"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-slate-700">Password</label>
            <Link to="/forgot-password" className="text-xs text-[#1d6996] hover:text-[#14557c]">
              Forgot password?
            </Link>
          </div>
          <input
            type="password"
            required
            className="input-field"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
          <Lock className="h-4 w-4" />
          {busy ? 'Signing in…' : 'Sign In'}
        </button>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({
    company_name: '',
    company_email: '',
    full_name: '',
    password: '',
  });
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await register(form);
      toast.success('Company workspace created! You are signed in as Company Admin.');
      navigate('/app/overview');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Create Company Workspace"
      subtitle="Register your organization for a dedicated, isolated graph workspace."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="text-[#1d6996] hover:text-[#14557c] font-medium">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Company Name</label>
          <input
            required
            className="input-field"
            placeholder="Acme Analytics Corp"
            value={form.company_name}
            onChange={(e) => setForm({ ...form, company_name: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Company Email</label>
          <input
            type="email"
            required
            className="input-field"
            placeholder="admin@company.com"
            value={form.company_email}
            onChange={(e) => setForm({ ...form, company_email: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name (Company Admin)</label>
          <input
            required
            className="input-field"
            placeholder="Your full name"
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Password (min 8 characters)</label>
          <input
            type="password"
            required
            minLength={8}
            className="input-field"
            placeholder="Create a strong password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </div>
        <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
          {busy ? 'Creating workspace…' : 'Register Company'}
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setMessage(res.message);
      toast.info('Password reset request processed.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Reset Password"
      subtitle="Enter your account email to request a reset token."
      footer={
        <Link to="/login" className="text-[#1d6996] hover:text-[#14557c] font-medium">
          Back to Sign In
        </Link>
      }
    >
      {message ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          {message}
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Account Email</label>
            <input
              type="email"
              required
              className="input-field"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
            {busy ? 'Submitting…' : 'Request Reset Link'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
