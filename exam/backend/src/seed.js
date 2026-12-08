import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { connectDB } from './config/db.js';
import Appointment from './models/Appointment.js';
import Doctor from './models/Doctor.js';
import User from './models/User.js';

function utcDateOffset(daysOffset) {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysOffset)
  );
}

export async function seedIfEmpty() {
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
    {
      name: 'Dr. Kavita Rao',
      specialization: 'Neurology',
      consultationFee: 900,
      isAvailable: true,
    },
  ];

  let doctors = await Doctor.find().sort({ name: 1 });
  if (doctors.length === 0) {
    doctors = await Doctor.insertMany(doctorsData);
    console.log(`Seeded ${doctors.length} doctors`);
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
      name: 'Kabir Verma',
      email: 'kabir@medislot.in',
      password: passwordHash,
      phone: '9876511111',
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

  const existingAppointments = await Appointment.countDocuments();
  if (existingAppointments === 0) {
    const ananya = await User.findOne({ email: 'ananya@medislot.in' });
    const kabir = await User.findOne({ email: 'kabir@medislot.in' });
    const byName = Object.fromEntries(doctors.map((d) => [d.name, d]));

    const priya = byName['Dr. Priya Nair'] || doctors[0];
    const aarav = byName['Dr. Aarav Mehta'] || doctors[0];
    const rohan = byName['Dr. Rohan Kulkarni'] || doctors[0];
    const sneha = byName['Dr. Sneha Joshi'] || doctors[0];
    const kavita = byName['Dr. Kavita Rao'] || doctors[0];

    const appointmentsData = [
      {
        appointmentNo: 'MS1001',
        patientId: ananya._id,
        doctorId: priya._id,
        date: utcDateOffset(1),
        timeSlot: '09:30',
        visitType: 'video',
        fee: Math.round(priya.consultationFee * 0.8),
        status: 'booked',
      },
      {
        appointmentNo: 'MS1002',
        patientId: ananya._id,
        doctorId: aarav._id,
        date: utcDateOffset(1),
        timeSlot: '10:30',
        visitType: 'in-person',
        fee: aarav.consultationFee,
        status: 'checked-in',
      },
      {
        appointmentNo: 'MS1003',
        patientId: kabir._id,
        doctorId: rohan._id,
        date: utcDateOffset(0),
        timeSlot: '11:00',
        visitType: 'in-person',
        fee: rohan.consultationFee,
        status: 'in-consultation',
      },
      {
        appointmentNo: 'MS1004',
        patientId: ananya._id,
        doctorId: sneha._id,
        date: utcDateOffset(-3),
        timeSlot: '12:00',
        visitType: 'video',
        fee: Math.round(sneha.consultationFee * 0.8),
        status: 'completed',
      },
      {
        appointmentNo: 'MS1005',
        patientId: ananya._id,
        doctorId: kavita._id,
        date: utcDateOffset(2),
        timeSlot: '11:30',
        visitType: 'in-person',
        fee: kavita.consultationFee,
        status: 'booked',
      },
      {
        appointmentNo: 'MS1006',
        patientId: kabir._id,
        doctorId: priya._id,
        date: utcDateOffset(-1),
        timeSlot: '10:00',
        visitType: 'video',
        fee: Math.round(priya.consultationFee * 0.8),
        status: 'cancelled',
      },
    ];

    await Appointment.insertMany(appointmentsData);
    console.log(`Seeded ${appointmentsData.length} appointments`);
  }

  return {
    doctors: await Doctor.countDocuments(),
    users: await User.countDocuments(),
    appointments: await Appointment.countDocuments(),
  };
}

async function runCliSeed() {
  await connectDB(process.env.MONGO_URI);
  const summary = await seedIfEmpty();
  console.log('Database counts:', summary);
  await mongoose.disconnect();
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  runCliSeed().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}
