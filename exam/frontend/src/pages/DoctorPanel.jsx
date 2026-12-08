import { useAuth } from '../context/AuthContext';

export default function DoctorPanel() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Doctor Panel</h1>
        <p className="mt-1 text-sm text-slate-600">
          Signed in as {user?.name || 'Doctor'}. Manage patient consultation statuses here.
        </p>
      </div>

      <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm">
        <h2 className="text-base font-semibold text-slate-800">
          Patient Status Updates
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Placeholder for doctor consultation queue and status transitions (booked → checked-in → in-consultation → completed).
        </p>
      </section>
    </div>
  );
}
