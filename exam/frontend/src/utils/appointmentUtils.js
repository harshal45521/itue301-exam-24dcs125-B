export const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export const TIME_SLOTS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '12:30',
];


export function calculatePayableFee(consultationFee, visitType) {
  const baseFee = Number(consultationFee);
  if (!Number.isFinite(baseFee) || baseFee <= 0) return 0;
  return visitType === 'video' ? Math.round(baseFee * 0.8) : Math.round(baseFee);
}


export function formatDateDDMMYYYY(value) {
  if (!value) return '—';
  if (typeof value === 'string') {
    const isoDateMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoDateMatch) {
      const [, year, month, day] = isoDateMatch;
      return `${day}/${month}/${year}`;
    }
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const yyyy = parsed.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiRequest(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const contentType = res.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const message =
      Array.isArray(payload?.errors) && payload.errors.length > 0
        ? payload.errors.join(', ')
        : payload?.message || payload?.error || `Request failed with status ${res.status}`;
    throw new ApiError(message, res.status);
  }

  if (!payload) {
    throw new ApiError('Unexpected non-JSON response from server.', res.status);
  }

  return payload;
}

export async function registerPatient({ name, email, phone, password }) {
  return apiRequest('/api/v1/auth/register', {
    method: 'POST',
    body: { name, email, phone, password },
  });
}

export async function loginUser({ email, password }) {
  return apiRequest('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

export async function fetchDoctors(token) {
  const payload = await apiRequest('/api/v1/doctors', { token });
  const list = Array.isArray(payload) ? payload : payload.data || payload.doctors;
  return Array.isArray(list) ? list : [];
}

export async function fetchMyAppointments(token) {
  const payload = await apiRequest('/api/v1/appointments/my', { token });
  const list = Array.isArray(payload) ? payload : payload.data || payload.appointments;
  return Array.isArray(list) ? list : [];
}

export async function createAppointment(booking, token) {
  const payload = await apiRequest('/api/v1/appointments', {
    method: 'POST',
    token,
    body: booking,
  });
  return payload.data || payload.appointment || payload;
}

export async function cancelAppointment(appointmentId, token) {
  const payload = await apiRequest(`/api/v1/appointments/${appointmentId}/cancel`, {
    method: 'PATCH',
    token,
  });
  return payload.data || payload.appointment || payload;
}
