import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function NavBar() {
  const { user, token, role, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const navLinkClass = (path) => {
    const isActive = location.pathname === path;
    return `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      isActive
        ? 'bg-sky-600 text-white'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;
  };

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 text-sm font-bold text-white">
              M
            </span>
            <span>MediSlot</span>
          </Link>

          <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-1.5">
            {!token && (
              <Link to="/" className={navLinkClass('/')}>
                Login
              </Link>
            )}
            {token && (
              <>
                <Link to="/book" className={navLinkClass('/book')}>
                  Book Appointment
                </Link>
                <Link to="/my-appointments" className={navLinkClass('/my-appointments')}>
                  My Appointments
                </Link>
                {role === 'doctor' && (
                  <Link to="/doctor" className={navLinkClass('/doctor')}>
                    Doctor Panel
                  </Link>
                )}
              </>
            )}
          </nav>
        </div>

        {token && (
          <div className="flex items-center gap-3">
            <div className="text-right text-xs">
              <p className="font-semibold text-slate-800">{user?.name || 'User'}</p>
              <p className="capitalize text-slate-500">{role}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
            >
              Logout
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
