import appointmentEvents from '../events/appointmentEvents.js';

let isRegistered = false;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function handleAppointmentBooked(payload) {
  try {
    const { appointmentNo, doctorName, date, timeSlot } = payload || {};
    const dateStr =
      date instanceof Date ? date.toISOString().slice(0, 10) : String(date || '');

    console.log(
      `[REMINDER] start ${new Date().toISOString()} appt=${appointmentNo} doctor="${doctorName}" slot=${dateStr} ${timeSlot}`
    );

    await delay(2000);

    console.log(
      `[REMINDER] done ${new Date().toISOString()} appt=${appointmentNo}`
    );
  } catch (err) {
    console.error('[REMINDER] error processing reminder:', err.message);
  }
}

export function registerReminderListener() {
  if (isRegistered) return;
  isRegistered = true;

  appointmentEvents.on('appointment-booked', (payload) => {
    void handleAppointmentBooked(payload);
  });

  appointmentEvents.on('error', (err) => {
    console.error('[REMINDER] emitter error:', err.message);
  });
}
