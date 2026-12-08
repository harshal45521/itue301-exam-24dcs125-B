import cors from 'cors';
import express from 'express';
import { registerReminderListener } from './listeners/reminderListener.js';
import errorHandler from './middleware/errorHandler.js';
import notFoundHandler from './middleware/notFoundHandler.js';
import requestLogger from './middleware/requestLogger.js';
import appointmentRoutes from './routes/appointmentRoutes.js';
import authRoutes from './routes/authRoutes.js';
import doctorRoutes from './routes/doctorRoutes.js';

export function createApp() {
  const app = express();

  registerReminderListener();

  app.use(
    cors({
      origin: process.env.CORS_ORIGIN || '*',
      exposedHeaders: ['X-Cache'],
    })
  );
  app.use(express.json());
  app.use(requestLogger);

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/doctors', doctorRoutes);
  app.use('/api/v1/appointments', appointmentRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
