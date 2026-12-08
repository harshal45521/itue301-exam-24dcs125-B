import { EventEmitter } from 'node:events';

export class AppointmentEmitter extends EventEmitter {}

const appointmentEvents = new AppointmentEmitter();

export default appointmentEvents;
