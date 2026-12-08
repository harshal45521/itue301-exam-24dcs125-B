import mongoose from 'mongoose';
import { ALLOWED_TIME_SLOTS, ALLOWED_VISIT_TYPES } from '../models/Appointment.js';

function isValidFutureOrTodayDate(dateStr) {
  if (typeof dateStr !== 'string') return false;
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return false;
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return parsed >= today;
}

export default function validateAppointment(req, res, next) {
  const { doctorId, date, timeSlot, visitType } = req.body || {};

  if (!doctorId || !mongoose.Types.ObjectId.isValid(doctorId)) {
    return res.status(400).json({
      success: false,
      message: 'Validation error: doctorId must be a valid ObjectId',
    });
  }

  if (!isValidFutureOrTodayDate(date)) {
    return res.status(400).json({
      success: false,
      message: 'Validation error: date must be a valid YYYY-MM-DD date and not in the past',
    });
  }

  if (!ALLOWED_TIME_SLOTS.includes(timeSlot)) {
    return res.status(400).json({
      success: false,
      message: `Validation error: timeSlot must be one of ${ALLOWED_TIME_SLOTS.join(', ')}`,
    });
  }

  if (!ALLOWED_VISIT_TYPES.includes(visitType)) {
    return res.status(400).json({
      success: false,
      message: `Validation error: visitType must be one of ${ALLOWED_VISIT_TYPES.join(', ')}`,
    });
  }

  return next();
}
