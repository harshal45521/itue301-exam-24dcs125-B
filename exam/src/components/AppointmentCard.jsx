import { formatDateDDMMYYYY } from '../utils/appointmentUtils';

const STATUS_STYLE_MAP = {
  booked: 'bg-blue-100 text-blue-800 border-blue-200',
  'checked-in': 'bg-teal-100 text-teal-800 border-teal-200',
  'in-consultation': 'bg-orange-100 text-orange-800 border-orange-200',
  completed: 'bg-green-100 text-green-800 border-green-200',
  cancelled: 'bg-gray-100 text-gray-700 border-gray-200',
};

export default function AppointmentCard({
  appointmentNo,
  doctorName,
  date,
  timeSlot,
  visitType,
  status,
  fee,
  onCancel,
}) {
  const statusClasses =
    STATUS_STYLE_MAP[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  const formattedDate = formatDateDDMMYYYY(date);
  const isVideo = visitType === 'video';
  const canCancel = status === 'booked';

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold uppercase tracking-wide text-slate-500">
              #{appointmentNo}
            </span>
            {isVideo && (
              <span className="rounded-md bg-violet-100 px-2 py-0.5 text-xs font-bold tracking-wide text-violet-800">
                VIDEO
              </span>
            )}
          </div>
          <h3 className="mt-1 text-lg font-semibold text-slate-900">
            {doctorName}
          </h3>
        </div>

        <span
          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold capitalize ${statusClasses}`}
        >
          {status}
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs font-medium text-slate-500">Date</dt>
          <dd className="mt-0.5 font-medium text-slate-800">{formattedDate}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">Time Slot</dt>
          <dd className="mt-0.5 font-medium text-slate-800">{timeSlot}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">Visit Type</dt>
          <dd className="mt-0.5 font-medium capitalize text-slate-800">
            {visitType}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">Fee</dt>
          <dd className="mt-0.5 font-semibold text-slate-900">₹{fee}</dd>
        </div>
      </dl>

      {canCancel && (
        <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => onCancel?.(appointmentNo)}
            className="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-sm font-medium text-rose-700 transition hover:bg-rose-100"
          >
            Cancel
          </button>
        </div>
      )}
    </article>
  );
}
