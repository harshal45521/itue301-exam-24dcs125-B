import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import Doctor from './models/Doctor.js';
import User from './models/User.js';

async function seed() {
  await connectDB(process.env.MONGO_URI);

  const doctorsData = [
    {
      name: 'Dr. Aarav Mehta',
      specialization: 'Cardiology',
      consultationFee: 700,
      isAvailable: true,
    },
    {
      name: 'Dr. Priya Nair',
      specialization: 'General Medicine',
      consultationFee: 500,
      isAvailable: true,
    },
    {
      name: 'Dr. Rohan Kulkarni',
      specialization: 'Dermatology',
      consultationFee: 600,
      isAvailable: true,
    },
    {
      name: 'Dr. Sneha Joshi',
      specialization: 'Pediatrics',
      consultationFee: 550,
      isAvailable: true,
    },
    {
      name: 'Dr. Vikram Patel',
      specialization: 'Orthopedics',
      consultationFee: 800,
      isAvailable: false,
    },
  ];

  const existingDoctors = await Doctor.countDocuments();
  if (existingDoctors === 0) {
    await Doctor.insertMany(doctorsData);
    console.log('Seeded doctors');
  }

  const passwordHash = await bcrypt.hash('password123', 10);
  const usersData = [
    {
      name: 'Ananya Sharma',
      email: 'ananya@medislot.in',
      password: passwordHash,
      phone: '9876543210',
      role: 'patient',
    },
    {
      name: 'Dr. Priya Nair',
      email: 'priya.nair@medislot.in',
      password: passwordHash,
      phone: '9876501234',
      role: 'doctor',
    },
    {
      name: 'Clinic Admin',
      email: 'admin@medislot.in',
      password: passwordHash,
      phone: '9876599999',
      role: 'admin',
    },
  ];

  for (const user of usersData) {
    await User.updateOne(
      { email: user.email },
      { $setOnInsert: user },
      { upsert: true }
    );
  }
  console.log('Seeded users');

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
