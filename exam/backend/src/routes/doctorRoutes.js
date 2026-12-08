import express from 'express';
import mongoose from 'mongoose';
import doctorCache, { DOCTORS_CACHE_KEY } from '../cache/doctorCache.js';
import authGuard from '../middleware/authGuard.js';
import authorize from '../middleware/authorize.js';
import Doctor from '../models/Doctor.js';

const router = express.Router();

router.get('/', async (_req, res, next) => {
  try {
    const cachedDoctors = doctorCache.get(DOCTORS_CACHE_KEY);
    if (cachedDoctors) {
      res.set('X-Cache', 'HIT');
      return res.status(200).json({
        success: true,
        count: cachedDoctors.length,
        data: cachedDoctors,
      });
    }

    const doctors = await Doctor.find().sort({ name: 1 });
    const serialized = doctors.map((doc) =>
      typeof doc.toJSON === 'function' ? doc.toJSON() : doc
    );

    doctorCache.set(DOCTORS_CACHE_KEY, serialized);
    res.set('X-Cache', 'MISS');

    return res.status(200).json({
      success: true,
      count: serialized.length,
      data: serialized,
    });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/v1/doctors/:id (Doctor only - toggle isAvailable and invalidate cache)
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
    doctorCache.del(DOCTORS_CACHE_KEY);

    return res.status(200).json({
      success: true,
      data: doctor,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
