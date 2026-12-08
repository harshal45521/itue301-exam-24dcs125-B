import express from 'express';
import mongoose from 'mongoose';
import appointmentEvents from '../events/appointmentEvents.js';
import authGuard from '../middleware/authGuard.js';
import authorize from '../middleware/authorize.js';
import validateAppointment from '../middleware/validateAppointment.js';
import Appointment from '../models/Appointment.js';
import Doctor from '../models/Doctor.js';

const router = express.Router();

const NEXT_STATUS = {
  booked: 'checked-in',
  'checked-in': 'in-consultation',
  'in-consultation': 'completed',
};

function normalizeUtcMidnightDate(dateStr) {
  const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return new Date(dateStr);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatAppointmentResponse(doc) {
  const plain = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  const doctorObj =
    plain.doctorId && typeof plain.doctorId === 'object' ? plain.doctorId : null;
  return {
    ...plain,
    doctorName: plain.doctorName || doctorObj?.name || undefined,
  };
}

// POST /api/v1/appointments (Patient only)
router.post(
  '/',
  authGuard,
  authorize('patient'),
  validateAppointment,
  async (req, res, next) => {
    try {
      const { doctorId, date, timeSlot, visitType } = req.body;
      const normalizedDate = normalizeUtcMidnightDate(date);

      const doctor = await Doctor.findById(doctorId);
      if (!doctor || !doctor.isAvailable) {
        return res.status(400).json({
          success: false,
          message: !doctor
            ? 'Selected doctor does not exist'
            : 'Selected doctor is currently unavailable',
        });
      }

      const existingSlot = await Appointment.findOne({
        doctorId,
        date: normalizedDate,
        timeSlot,
        status: { $ne: 'cancelled' },
      });

      if (existingSlot) {
        return res.status(409).json({
          success: false,
          message: 'This time slot is already booked for the selected doctor',
        });
      }

      // Compute fee strictly on the server, ignoring any client-supplied fee
      const fee =
        visitType === 'video'
          ? Math.round(doctor.consultationFee * 0.8)
          : Math.round(doctor.consultationFee);

      const randomDigits = Math.floor(100 + Math.random() * 900);
      const appointmentNo = `MS${Date.now()}${randomDigits}`;

      const created = await Appointment.create({
        appointmentNo,
        patientId: req.user.id,
        doctorId: doctor._id,
        date: normalizedDate,
        timeSlot,
        visitType,
        fee,
        status: 'booked',
      });

      const populated = await created.populate('doctorId', 'name specialization');
      const data = formatAppointmentResponse(populated);

      appointmentEvents.emit('appointment-booked', {
        appointmentNo: data.appointmentNo,
        doctorName: doctor.name,
        date: data.date,
        timeSlot: data.timeSlot,
      });

      return res.status(201).json({
        success: true,
        appointmentNo: data.appointmentNo,
        data,
      });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/v1/appointments/my (Patient only - newest date first)
router.get('/my', authGuard, authorize('patient'), async (req, res, next) => {
  try {
    const appointments = await Appointment.find({ patientId: req.user.id })
      .sort({ date: -1, timeSlot: 1 })
      .populate('doctorId', 'name specialization');

    const formatted = appointments.map(formatAppointmentResponse);

    return res.status(200).json({
      success: true,
      count: formatted.length,
      data: formatted,
    });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/v1/appointments/:id/cancel (Owner only - booked -> cancelled)
router.patch('/:id/cancel', authGuard, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid appointment ID',
      });
    }

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found',
      });
    }

    if (appointment.patientId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: only the appointment owner can cancel this booking',
      });
    }

    if (appointment.status !== 'booked') {
      return res.status(400).json({
        success: false,
        message: `Cannot cancel an appointment with status '${appointment.status}'`,
      });
    }

    appointment.status = 'cancelled';
    await appointment.save();
    await appointment.populate('doctorId', 'name specialization');

    return res.status(200).json({
      success: true,
      data: formatAppointmentResponse(appointment),
    });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/v1/appointments/:id/status (Doctor only - forward-only status moves)
router.patch('/:id/status', authGuard, authorize('doctor'), async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid appointment ID',
      });
    }

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found',
      });
    }

    const nextStatus = NEXT_STATUS[appointment.status];
    if (!nextStatus) {
      return res.status(400).json({
        success: false,
        message: `Cannot transition appointment from status '${appointment.status}'`,
      });
    }

    if (req.body?.status && req.body.status !== nextStatus) {
      return res.status(400).json({
        success: false,
        message: `Invalid status transition: next allowed status is '${nextStatus}'`,
      });
    }

    appointment.status = nextStatus;
    await appointment.save();
    await appointment.populate('doctorId', 'name specialization');

    return res.status(200).json({
      success: true,
      data: formatAppointmentResponse(appointment),
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
