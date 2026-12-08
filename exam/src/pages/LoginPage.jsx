import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/appointmentUtils';

const DEMO_ACCOUNTS = [
  {
    label: 'Patient Demo',
    user: {
      _id: 'pat-1',
      name: 'Ananya Sharma',
      email: 'ananya@medislot.in',
      phone: '9876543210',
      role: 'patient',
    },
  },
  {
    label: 'Doctor Demo',
    user: {
      _id: 'doc-2',
      name: 'Dr. Priya Nair',
      email: 'priya.nair@medislot.in',
      phone: '9876501234',
      role: 'doctor',
    },
  },
  {
    label: 'Admin Demo',
    user: {
      _id: 'adm-1',
      name: 'Clinic Admin',
      email: 'admin@medislot.in',
      phone: '9876599999',
      role: 'admin',
    },
  },
];

export default function LoginPage() {
  const { token, user, role, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const redirectByRole = (nextRole) => {
    if (nextRole === 'doctor') {
      navigate('/doctor');
    } else {
      navigate('/book');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password.trim()) {
      setError('Please enter both email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
      });
      const loggedUser = data.user || {
        email: email.trim(),
        name: email.split('@')[0],
        role: data.role || 'patient',
      };
      const loggedRole = data.role || loggedUser.role || 'patient';
      login({
        user: loggedUser,
        token: data.token,
        role: loggedRole,
      });
      redirectByRole(loggedRole);
    } catch (err) {
      setError(err.message || 'Unable to sign in. Check credentials or API server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = (account) => {
    login({
      user: account.user,
      token: `demo-token-${account.user.role}`,
      role: account.user.role,
    });
    redirectByRole(account.user.role);
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900">Sign in to MediSlot</h1>
          <p className="mt-1 text-sm text-slate-600">
            Book clinic visits, track appointments, and manage consultations.
          </p>
        </div>

        {token && (
          <div className="mb-5 rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-sm text-sky-900">
            Signed in as <span className="font-semibold">{user?.name}</span> ({role}).
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@medislot.in"
              required
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              required
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full cursor-pointer rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Offline UI Preview (Role Switch)
          </p>
          <div className="grid grid-cols-3 gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.user.role}
                type="button"
                onClick={() => handleDemoLogin(account)}
                className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700"
              >
                {account.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
