import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AppointmentCard from '../components/AppointmentCard';
import { useAuth } from '../context/AuthContext';
import { cancelAppointment, fetchMyAppointments } from '../utils/appointmentUtils';

const STATUS_OPTIONS = [
  'All',
  'booked',
  'checked-in',
  'in-consultation',
  'completed',
  'cancelled',
];

const VISIT_TYPE_OPTIONS = ['All', 'in-person', 'video'];

export default function MyAppointmentsPage() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [statusFilter, setStatusFilter] = useState('All');
  const [visitTypeFilter, setVisitTypeFilter] = useState('All');
  const [cancelError, setCancelError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadMyAppointments() {
      setLoading(true);
      setError('');
      try {
        const list = await fetchMyAppointments(token);
        if (!active) return;
        setAppointments(list);
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          logout();
          navigate('/', { replace: true });
          return;
        }
        setError('Unable to load your appointments. Please try again.');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadMyAppointments();
    return () => {
      active = false;
    };
  }, [token, logout, navigate]);

  const handleCancel = async (appointmentNo) => {
    setCancelError('');
    const target = appointments.find((item) => item.appointmentNo === appointmentNo);
    const targetId = target?._id || target?.id || appointmentNo;

    try {
      const updated = await cancelAppointment(targetId, token);
      setAppointments((prev) =>
        prev.map((item) => {
          const isMatch =
            (updated?._id && item._id === updated._id) ||
            item.appointmentNo === (updated?.appointmentNo || appointmentNo);
          if (!isMatch) return item;
          return {
            ...item,
            ...updated,
            status: updated?.status || 'cancelled',
          };
        })
      );
    } catch (err) {
      if (err.status === 401) {
        logout();
        navigate('/', { replace: true });
        return;
      }
      setCancelError(err.message || 'Failed to cancel appointment.');
    }
  };

  const filteredAppointments = appointments.filter((appt) => {
    const matchesStatus = statusFilter === 'All' || appt.status === statusFilter;
    const matchesVisitType =
      visitTypeFilter === 'All' || appt.visitType === visitTypeFilter;
    return matchesStatus && matchesVisitType;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Appointments</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track upcoming consultations and cancel booked slots if needed.
          </p>
        </div>

        <Link
          to="/book"
          className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700"
        >
          + Book New
        </Link>
      </div>

      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2">
        <div>
          <label
            htmlFor="status-filter"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
          >
            Filter by Status
          </label>
          <select
            id="status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          >
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="visit-type-filter"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
          >
            Filter by Visit Type
          </label>
          <select
            id="visit-type-filter"
            value={visitTypeFilter}
            onChange={(e) => setVisitTypeFilter(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          >
            {VISIT_TYPE_OPTIONS.map((visitType) => (
              <option key={visitType} value={visitType}>
                {visitType}
              </option>
            ))}
          </select>
        </div>
      </div>

      {cancelError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {cancelError}
        </div>
      )}

      {loading ? (
        <div
          role="status"
          className="flex items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-8 text-sm font-medium text-slate-600"
        >
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-sky-600 border-t-transparent" />
          Loading your appointments...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-medium text-rose-700"
        >
          {error}
        </div>
      ) : filteredAppointments.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">No appointments match the selected filters.</p>
          <Link
            to="/book"
            className="mt-3 inline-block text-sm font-semibold text-sky-600 hover:underline"
          >
            Schedule an appointment
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredAppointments.map((appt) => (
            <AppointmentCard
              key={appt._id || appt.appointmentNo}
              appointmentNo={appt.appointmentNo}
              doctorName={appt.doctorName || appt.doctorId?.name || 'Doctor'}
              date={appt.date}
              timeSlot={appt.timeSlot}
              visitType={appt.visitType}
              status={appt.status}
              fee={appt.fee}
              onCancel={handleCancel}
            />
          ))}
        </div>
      )}
    </div>
  );
}
