import express from 'express';
import mongoose from 'mongoose';
import authGuard from '../middleware/authGuard.js';
import authorize from '../middleware/authorize.js';
import Doctor from '../models/Doctor.js';

const router = express.Router();

// GET /api/v1/doctors (Public)
router.get('/', async (_req, res, next) => {
  try {
    const doctors = await Doctor.find().sort({ name: 1 });
    return res.status(200).json({
      success: true,
      count: doctors.length,
      data: doctors,
    });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/v1/doctors/:id (Doctor only - toggle isAvailable)
router.patch('/:id', authGuard, authorize('doctor'), async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid doctor ID',
      });
    }

    const doctor = await Doctor.findById(id);
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found',
      });
    }

    doctor.isAvailable =
      typeof req.body?.isAvailable === 'boolean'
        ? req.body.isAvailable
        : !doctor.isAvailable;

    await doctor.save();

    return res.status(200).json({
      success: true,
      data: doctor,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
