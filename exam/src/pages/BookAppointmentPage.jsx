import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  TIME_SLOTS,
  calculatePayableFee,
  createAppointment,
  fetchDoctors,
} from '../utils/appointmentUtils';

export default function BookAppointmentPage() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [doctors, setDoctors] = useState([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [doctorsError, setDoctorsError] = useState('');

  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[0]);
  const [visitType, setVisitType] = useState('in-person');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [bookedAppointmentNo, setBookedAppointmentNo] = useState('');

  useEffect(() => {
    let active = true;
    async function loadDoctors() {
      setLoadingDoctors(true);
      setDoctorsError('');
      try {
        const list = await fetchDoctors(token);
        if (!active) return;
        setDoctors(list);
        const firstAvailable = list.find((doc) => doc.isAvailable) || list[0];
        if (firstAvailable) {
          setDoctorId(firstAvailable._id);
        }
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          logout();
          navigate('/', { replace: true });
          return;
        }
        setDoctorsError('Unable to load doctors list from server.');
      } finally {
        if (active) {
          setLoadingDoctors(false);
        }
      }
    }
    loadDoctors();
    return () => {
      active = false;
    };
  }, [token, logout, navigate]);

  // Derived during render from selected doctor and visitType (not stored in state)
  const selectedDoctor = doctors.find((doc) => doc._id === doctorId) || null;
  const payableFee = selectedDoctor
    ? calculatePayableFee(selectedDoctor.consultationFee, visitType)
    : 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBookedAppointmentNo('');

    if (!selectedDoctor) {
      setError('Please select a doctor.');
      return;
    }
    if (!selectedDoctor.isAvailable) {
      setError('Selected doctor is currently unavailable. Please choose another doctor.');
      return;
    }
    if (!date) {
      setError('Please choose an appointment date.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createAppointment(
        {
          doctorId: selectedDoctor._id,
          date,
          timeSlot,
          visitType,
        },
        token
      );
      setBookedAppointmentNo(created.appointmentNo);
    } catch (err) {
      if (err.status === 401) {
        logout();
        navigate('/', { replace: true });
        return;
      }
      setError(err.message || 'Failed to book appointment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Book an Appointment</h1>
        <p className="mt-1 text-sm text-slate-600">
          Select a specialist, preferred date, slot, and visit mode. Video consultations receive a 20% discount.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        {doctorsError && (
          <div
            role="alert"
            className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          >
            {doctorsError}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            {error}
          </div>
        )}

        {bookedAppointmentNo && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            <span>
              Appointment booked! Appointment No:{' '}
              <strong className="font-mono">#{bookedAppointmentNo}</strong>
            </span>
            <Link
              to="/my-appointments"
              className="font-semibold text-emerald-900 underline"
            >
              View My Appointments
            </Link>
          </div>
        )}

        <div>
          <label htmlFor="doctor-select" className="block text-sm font-medium text-slate-700">
            Doctor
          </label>
          <select
            id="doctor-select"
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
            disabled={loadingDoctors || doctors.length === 0}
            required
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 disabled:bg-slate-100"
          >
            {loadingDoctors ? (
              <option value="">Loading doctors...</option>
            ) : doctors.length === 0 ? (
              <option value="">No doctors available</option>
            ) : (
              doctors.map((doc) => (
                <option key={doc._id} value={doc._id} disabled={!doc.isAvailable}>
                  {doc.name} — {doc.specialization} (₹{doc.consultationFee})
                  {!doc.isAvailable ? ' [Unavailable]' : ''}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="appointment-date" className="block text-sm font-medium text-slate-700">
              Date
            </label>
            <input
              id="appointment-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>

          <div>
            <label htmlFor="time-slot" className="block text-sm font-medium text-slate-700">
              Time Slot
            </label>
            <select
              id="time-slot"
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            >
              {TIME_SLOTS.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <span className="block text-sm font-medium text-slate-700">Visit Type</span>
          <div className="mt-2 grid grid-cols-2 gap-3">
            {[
              { value: 'in-person', label: 'In-Person Visit', hint: 'Standard clinic fee' },
              { value: 'video', label: 'Video Consultation', hint: '20% fee discount' },
            ].map((option) => {
              const active = visitType === option.value;
              return (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                    active
                      ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-500'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="visitType"
                    value={option.value}
                    checked={active}
                    onChange={(e) => setVisitType(e.target.value)}
                    className="mt-0.5 accent-sky-600"
                  />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{option.label}</div>
                    <div className="text-xs text-slate-500">{option.hint}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Payable fee: ₹{payableFee}
            </p>
            {selectedDoctor && visitType === 'video' && (
              <p className="text-xs text-slate-500">
                Includes 20% video discount off ₹{selectedDoctor.consultationFee}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || loadingDoctors || !selectedDoctor?.isAvailable}
            className="cursor-pointer rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Booking...' : 'Confirm Booking'}
          </button>
        </div>
      </form>
    </div>
  );
}
