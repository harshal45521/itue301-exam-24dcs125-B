import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import doctorCache, { DOCTORS_CACHE_KEY } from '../src/cache/doctorCache.js';
import errorHandler from '../src/middleware/errorHandler.js';
import Appointment from '../src/models/Appointment.js';
import Doctor from '../src/models/Doctor.js';
import User from '../src/models/User.js';

const JWT_SECRET = 'medislot-dev-secret-change-in-production';
process.env.JWT_SECRET = JWT_SECRET;

function makeId() {
  return new mongoose.Types.ObjectId();
}

describe('MediSlot Express API & Middleware Pipeline', () => {
  let server;
  let baseUrl;

  const patientId = makeId();
  const otherPatientId = makeId();
  const doctorUserId = makeId();
  const doctorId = makeId();
  const appointmentId = makeId();

  let patientToken;
  let otherPatientToken;
  let doctorToken;

  before(async () => {
    patientToken = jwt.sign({ id: patientId.toString(), role: 'patient' }, JWT_SECRET, {
      expiresIn: '1h',
    });
    otherPatientToken = jwt.sign(
      { id: otherPatientId.toString(), role: 'patient' },
      JWT_SECRET,
      { expiresIn: '1h' }
    );
    doctorToken = jwt.sign({ id: doctorUserId.toString(), role: 'doctor' }, JWT_SECRET, {
      expiresIn: '1h',
    });

    const app = createApp();
    app.get('/api/v1/test-boom', (_req, _res, next) => {
      next(new Error('Simulated failure with sensitive details'));
    });
    // Ensure errorHandler stays last even with test route by mounting a small wrapper app:
    const testApp = createApp();
    // Override with an express app containing boom before errorHandler? We can test errorHandler directly too.

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
    void testApp;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('logs [METHOD] [PATH] [STATUS] [RESPONSE-TIME ms] via requestLogger and returns 404 JSON on unknown routes', async () => {
    const logs = [];
    const origLog = console.log;
    console.log = (msg) => logs.push(msg);

    try {
      const res = await fetch(`${baseUrl}/api/v1/unknown-route`);
      const body = await res.json();

      assert.equal(res.status, 404);
      assert.equal(body.success, false);
      assert.equal(body.stack, undefined);
      assert.match(logs[0], /^\[GET\] \[\/api\/v1\/unknown-route\] \[404\] \[\d+\.\d+ ms\]$/);
    } finally {
      console.log = origLog;
    }
  });

  it('returns structured 500 JSON without stack trace from errorHandler', () => {
    let statusSent;
    let jsonSent;
    const mockRes = {
      status(code) {
        statusSent = code;
        return this;
      },
      json(payload) {
        jsonSent = payload;
        return this;
      },
    };

    errorHandler(new Error('Database crashed'), {}, mockRes, () => {});
    assert.equal(statusSent, 500);
    assert.deepEqual(jsonSent, {
      success: false,
      message: 'Internal server error',
    });
    assert.equal(jsonSent.stack, undefined);
  });

  it('registers a patient forcing role=patient and never returns password hash, and returns 409 on duplicate email', async () => {
    const origFindOne = User.findOne;
    const origCreate = User.create;
    let createdPayload;

    User.findOne = async ({ email }) => (email === 'dup@medislot.in' ? { _id: makeId() } : null);
    User.create = async (data) => {
      createdPayload = data;
      return {
        _id: patientId,
        ...data,
      };
    };

    try {
      const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Ananya',
          email: 'ananya@medislot.in',
          password: 'password123',
          phone: '9876543210',
          role: 'admin',
        }),
      });
      const body = await res.json();

      assert.equal(res.status, 201);
      assert.equal(createdPayload.role, 'patient');
      assert.notEqual(createdPayload.password, 'password123');
      assert.equal(body.user.role, 'patient');
      assert.equal(body.user.password, undefined);

      const dupRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Dup',
          email: 'dup@medislot.in',
          password: 'password123',
          phone: '9876543210',
        }),
      });
      assert.equal(dupRes.status, 409);
    } finally {
      User.findOne = origFindOne;
      User.create = origCreate;
    }
  });

  it('logs in user, verifies bcrypt hash, issues 1h JWT with id and role, and omits password hash', async () => {
    const origFindOne = User.findOne;
    const passwordHash = await bcrypt.hash('secret123', 10);

    User.findOne = () => ({
      select: async () => ({
        _id: patientId,
        name: 'Ananya',
        email: 'ananya@medislot.in',
        phone: '9876543210',
        role: 'patient',
        password: passwordHash,
      }),
    });

    try {
      const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ananya@medislot.in', password: 'secret123' }),
      });
      const body = await res.json();

      assert.equal(res.status, 200);
      assert.ok(body.token);
      assert.equal(body.user.password, undefined);

      const decoded = jwt.verify(body.token, JWT_SECRET);
      assert.equal(decoded.id, patientId.toString());
      assert.equal(decoded.role, 'patient');
      assert.ok(decoded.exp - decoded.iat === 3600);
    } finally {
      User.findOne = origFindOne;
    }
  });

  it('authGuard returns 401 for missing, invalid, and expired tokens', async () => {
    const missingRes = await fetch(`${baseUrl}/api/v1/appointments/my`);
    assert.equal(missingRes.status, 401);

    const invalidRes = await fetch(`${baseUrl}/api/v1/appointments/my`, {
      headers: { Authorization: 'Bearer not.a.jwt' },
    });
    assert.equal(invalidRes.status, 401);

    const expiredToken = jwt.sign(
      { id: patientId.toString(), role: 'patient' },
      JWT_SECRET,
      { expiresIn: -10 }
    );
    const expiredRes = await fetch(`${baseUrl}/api/v1/appointments/my`, {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    assert.equal(expiredRes.status, 401);
  });

  it('validateAppointment returns 400 before any DB call for invalid inputs', async () => {
    const origDoctorFindById = Doctor.findById;
    let dbCalled = false;
    Doctor.findById = async () => {
      dbCalled = true;
      return null;
    };

    try {
      const res = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${patientToken}`,
        },
        body: JSON.stringify({
          doctorId: 'not-an-object-id',
          date: '2020-01-01',
          timeSlot: '09:00',
          visitType: 'video',
        }),
      });
      assert.equal(res.status, 400);
      assert.equal(dbCalled, false);
    } finally {
      Doctor.findById = origDoctorFindById;
    }
  });

  it('books appointment (201 with 80% rounded video fee) and returns 409 on slot conflict', async () => {
    const origDoctorFindById = Doctor.findById;
    const origApptFindOne = Appointment.findOne;
    const origApptCreate = Appointment.create;

    Doctor.findById = async () => ({
      _id: doctorId,
      name: 'Dr. Priya Nair',
      consultationFee: 500,
      isAvailable: true,
    });

    let callCount = 0;
    Appointment.findOne = async () => {
      callCount += 1;
      return callCount === 1 ? null : { _id: appointmentId };
    };
    Appointment.create = async (data) => ({
      ...data,
      _id: appointmentId,
      toJSON() {
        return { _id: appointmentId, ...data };
      },
      async populate() {
        return {
          ...data,
          _id: appointmentId,
          doctorId: { _id: doctorId, name: 'Dr. Priya Nair', consultationFee: 500 },
          toJSON() {
            return {
              _id: appointmentId,
              ...data,
              doctorId: { _id: doctorId, name: 'Dr. Priya Nair', consultationFee: 500 },
            };
          },
        };
      },
    });

    const futureDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

    try {
      const okRes = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${patientToken}`,
        },
        body: JSON.stringify({
          doctorId: doctorId.toString(),
          date: futureDate,
          timeSlot: '09:00',
          visitType: 'video',
        }),
      });
      const okBody = await okRes.json();
      assert.equal(okRes.status, 201);
      assert.equal(okBody.data.fee, 400);

      const conflictRes = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${patientToken}`,
        },
        body: JSON.stringify({
          doctorId: doctorId.toString(),
          date: futureDate,
          timeSlot: '09:00',
          visitType: 'video',
        }),
      });
      assert.equal(conflictRes.status, 409);
    } finally {
      Doctor.findById = origDoctorFindById;
      Appointment.findOne = origApptFindOne;
      Appointment.create = origApptCreate;
    }
  });

  it('enforces role authorization and owner-only cancellation (403 vs 200)', async () => {
    const origDoctorFind = Doctor.find;
    const origDoctorFindById = Doctor.findById;
    const origApptFindById = Appointment.findById;

    Doctor.find = () => ({
      sort: async () => [{ _id: doctorId, name: 'Dr. Priya Nair', consultationFee: 500, isAvailable: true }],
    });
    Doctor.findById = async () => ({
      _id: doctorId,
      name: 'Dr. Priya Nair',
      isAvailable: true,
      async save() {
        return this;
      },
    });
    Appointment.findById = async () => ({
      _id: appointmentId,
      appointmentNo: 'MS-1001',
      patientId,
      status: 'booked',
      async save() {
        return this;
      },
      async populate() {
        return this;
      },
      toJSON() {
        return {
          _id: appointmentId,
          appointmentNo: 'MS-1001',
          patientId,
          status: this.status,
        };
      },
    });

    try {
      doctorCache.del(DOCTORS_CACHE_KEY);
      const docsRes = await fetch(`${baseUrl}/api/v1/doctors`);
      assert.equal(docsRes.status, 200);
      assert.equal(docsRes.headers.get('x-cache'), 'MISS');

      // Patient cannot toggle doctor availability -> 403
      const forbiddenToggle = await fetch(`${baseUrl}/api/v1/doctors/${doctorId}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${patientToken}` },
      });
      assert.equal(forbiddenToggle.status, 403);

      // Doctor can toggle availability -> 200
      const doctorToggle = await fetch(`${baseUrl}/api/v1/doctors/${doctorId}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${doctorToken}` },
      });
      const toggleBody = await doctorToggle.json();
      assert.equal(doctorToggle.status, 200);
      assert.equal(toggleBody.data.isAvailable, false);

      // Non-owner cannot cancel -> 403
      const nonOwnerCancel = await fetch(
        `${baseUrl}/api/v1/appointments/${appointmentId}/cancel`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${otherPatientToken}` },
        }
      );
      assert.equal(nonOwnerCancel.status, 403);

      // Owner can cancel -> 200
      const ownerCancel = await fetch(
        `${baseUrl}/api/v1/appointments/${appointmentId}/cancel`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${patientToken}` },
        }
      );
      const cancelBody = await ownerCancel.json();
      assert.equal(ownerCancel.status, 200);
      assert.equal(cancelBody.data.status, 'cancelled');

      // Patient cannot advance consultation status -> 403
      const patientStatusRes = await fetch(
        `${baseUrl}/api/v1/appointments/${appointmentId}/status`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${patientToken}` },
        }
      );
      assert.equal(patientStatusRes.status, 403);

      // Doctor advances consultation status -> 200
      let currentStatus = 'booked';
      Appointment.findById = async () => ({
        _id: appointmentId,
        appointmentNo: 'MS-1001',
        patientId,
        status: currentStatus,
        async save() {
          currentStatus = this.status;
          return this;
        },
        async populate() {
          return this;
        },
        toJSON() {
          return {
            _id: appointmentId,
            appointmentNo: 'MS-1001',
            patientId,
            status: this.status,
          };
        },
      });

      const step1 = await fetch(
        `${baseUrl}/api/v1/appointments/${appointmentId}/status`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${doctorToken}` },
        }
      );
      assert.equal(step1.status, 200);
      assert.equal((await step1.json()).data.status, 'checked-in');

      const step2 = await fetch(
        `${baseUrl}/api/v1/appointments/${appointmentId}/status`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${doctorToken}` },
        }
      );
      assert.equal(step2.status, 200);
      assert.equal((await step2.json()).data.status, 'in-consultation');

      const step3 = await fetch(
        `${baseUrl}/api/v1/appointments/${appointmentId}/status`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${doctorToken}` },
        }
      );
      assert.equal(step3.status, 200);
      assert.equal((await step3.json()).data.status, 'completed');

      // Backward or skipped status transition -> 400
      currentStatus = 'checked-in';
      const backwardMove = await fetch(
        `${baseUrl}/api/v1/appointments/${appointmentId}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${doctorToken}`,
          },
          body: JSON.stringify({ status: 'booked' }),
        }
      );
      assert.equal(backwardMove.status, 400);

      const skippedMove = await fetch(
        `${baseUrl}/api/v1/appointments/${appointmentId}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${doctorToken}`,
          },
          body: JSON.stringify({ status: 'completed' }),
        }
      );
      assert.equal(skippedMove.status, 400);

      // Cancel when status is not booked -> 400
      const cancelCheckedIn = await fetch(
        `${baseUrl}/api/v1/appointments/${appointmentId}/cancel`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${patientToken}` },
        }
      );
      assert.equal(cancelCheckedIn.status, 400);
    } finally {
      Doctor.find = origDoctorFind;
      Doctor.findById = origDoctorFindById;
      Appointment.findById = origApptFindById;
    }
  });

  it('validates Mongoose schemas, indexes, UTC midnight date normalization, server-computed fee, and error mapping', async () => {
    // 1. User 10-digit phone validation
    const invalidUser = new User({
      name: 'Test',
      email: 'test@medislot.in',
      password: 'hashedpassword',
      phone: '12345',
    });
    const userErr = invalidUser.validateSync();
    assert.ok(userErr.errors.phone);

    // 2. Doctor consultationFee bounds [100, 5000]
    const lowFeeDoc = new Doctor({
      name: 'Dr. Low',
      specialization: 'General',
      consultationFee: 50,
    });
    assert.ok(lowFeeDoc.validateSync().errors.consultationFee);

    const highFeeDoc = new Doctor({
      name: 'Dr. High',
      specialization: 'Surgery',
      consultationFee: 6000,
    });
    assert.ok(highFeeDoc.validateSync().errors.consultationFee);

    // 3. Appointment compound indexes
    const indexes = Appointment.schema.indexes();
    assert.ok(
      indexes.some(
        ([fields]) =>
          fields.doctorId === 1 && fields.date === 1 && fields.timeSlot === 1
      )
    );
    assert.ok(
      indexes.some(([fields]) => fields.patientId === 1 && fields.date === -1)
    );

    // 4. Error handler maps ValidationError (400 + list), 11000 (409), CastError (400)
    const makeMockRes = () => {
      const out = { statusCode: null, body: null };
      return {
        out,
        res: {
          status(code) {
            out.statusCode = code;
            return this;
          },
          json(payload) {
            out.body = payload;
            return this;
          },
        },
      };
    };

    const valRes = makeMockRes();
    errorHandler(userErr, {}, valRes.res, () => {});
    assert.equal(valRes.out.statusCode, 400);
    assert.ok(Array.isArray(valRes.out.body.errors));
    assert.ok(valRes.out.body.errors.length >= 1);

    const dupRes = makeMockRes();
    errorHandler(
      { code: 11000, keyPattern: { email: 1 } },
      {},
      dupRes.res,
      () => {}
    );
    assert.equal(dupRes.out.statusCode, 409);

    const castRes = makeMockRes();
    errorHandler(
      { name: 'CastError', path: 'id', value: 'bad-id' },
      {},
      castRes.res,
      () => {}
    );
    assert.equal(castRes.out.statusCode, 400);

    // 5. POST /appointments returns 400 if doctor missing/unavailable & ignores client fee
    const origDoctorFindById = Doctor.findById;
    const origApptFindOne = Appointment.findOne;
    const origApptCreate = Appointment.create;

    const futureDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

    try {
      Doctor.findById = async () => null;
      const missingDocRes = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${patientToken}`,
        },
        body: JSON.stringify({
          doctorId: doctorId.toString(),
          date: futureDate,
          timeSlot: '10:00',
          visitType: 'video',
          fee: 1,
        }),
      });
      assert.equal(missingDocRes.status, 400);

      Doctor.findById = async () => ({
        _id: doctorId,
        name: 'Dr. Priya Nair',
        consultationFee: 500,
        isAvailable: true,
      });
      Appointment.findOne = async () => null;
      let savedDate;
      let savedFee;
      Appointment.create = async (data) => {
        savedDate = data.date;
        savedFee = data.fee;
        return {
          ...data,
          _id: appointmentId,
          async populate() {
            return {
              ...data,
              _id: appointmentId,
              doctorId: { _id: doctorId, name: 'Dr. Priya Nair', specialization: 'General Medicine' },
              toJSON() {
                return {
                  _id: appointmentId,
                  ...data,
                  doctorId: { _id: doctorId, name: 'Dr. Priya Nair', specialization: 'General Medicine' },
                };
              },
            };
          },
        };
      };

      const createdRes = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${patientToken}`,
        },
        body: JSON.stringify({
          doctorId: doctorId.toString(),
          date: futureDate,
          timeSlot: '10:00',
          visitType: 'video',
          fee: 1,
        }),
      });
      const createdBody = await createdRes.json();
      assert.equal(createdRes.status, 201);
      assert.equal(savedFee, 400);
      assert.equal(createdBody.data.fee, 400);
      assert.ok(savedDate instanceof Date);
      assert.equal(savedDate.toISOString(), `${futureDate}T00:00:00.000Z`);
      assert.match(createdBody.appointmentNo, /^MS\d+$/);
    } finally {
      Doctor.findById = origDoctorFindById;
      Appointment.findOne = origApptFindOne;
      Appointment.create = origApptCreate;
    }
  });

  it('caches GET /doctors (MISS -> HIT), invalidates on PATCH /doctors/:id, and runs non-blocking 2s reminder after 201', async () => {
    doctorCache.del(DOCTORS_CACHE_KEY);

    const origDoctorFind = Doctor.find;
    const origDoctorFindById = Doctor.findById;
    const origApptFindOne = Appointment.findOne;
    const origApptCreate = Appointment.create;

    let dbFindCalls = 0;
    let currentAvailability = true;

    Doctor.find = () => ({
      sort: async () => {
        dbFindCalls += 1;
        return [
          {
            _id: doctorId,
            name: 'Dr. Priya Nair',
            specialization: 'General Medicine',
            consultationFee: 500,
            isAvailable: currentAvailability,
          },
        ];
      },
    });

    Doctor.findById = async () => ({
      _id: doctorId,
      name: 'Dr. Priya Nair',
      consultationFee: 500,
      isAvailable: currentAvailability,
      async save() {
        currentAvailability = this.isAvailable;
        return this;
      },
    });

    Appointment.findOne = async () => null;
    Appointment.create = async (data) => ({
      ...data,
      _id: appointmentId,
      async populate() {
        return {
          ...data,
          _id: appointmentId,
          doctorId: { _id: doctorId, name: 'Dr. Priya Nair', specialization: 'General Medicine' },
          toJSON() {
            return {
              _id: appointmentId,
              ...data,
              doctorId: { _id: doctorId, name: 'Dr. Priya Nair', specialization: 'General Medicine' },
            };
          },
        };
      },
    });

    const capturedLogs = [];
    const origLog = console.log;
    console.log = (msg) => capturedLogs.push(String(msg));

    try {
      // 1. First GET -> MISS
      const missRes = await fetch(`${baseUrl}/api/v1/doctors`);
      assert.equal(missRes.status, 200);
      assert.equal(missRes.headers.get('x-cache'), 'MISS');
      assert.equal(dbFindCalls, 1);

      // 2. Second GET -> HIT (no DB call)
      const hitRes = await fetch(`${baseUrl}/api/v1/doctors`);
      assert.equal(hitRes.status, 200);
      assert.equal(hitRes.headers.get('x-cache'), 'HIT');
      assert.equal(dbFindCalls, 1);

      // 3. Doctor toggles availability -> cache invalidated
      const toggleRes = await fetch(`${baseUrl}/api/v1/doctors/${doctorId}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${doctorToken}` },
      });
      assert.equal(toggleRes.status, 200);

      // 4. Next GET -> MISS with updated availability
      const afterToggleRes = await fetch(`${baseUrl}/api/v1/doctors`);
      const afterToggleBody = await afterToggleRes.json();
      assert.equal(afterToggleRes.status, 200);
      assert.equal(afterToggleRes.headers.get('x-cache'), 'MISS');
      assert.equal(dbFindCalls, 2);
      assert.equal(afterToggleBody.data[0].isAvailable, false);

      // Restore availability for booking test
      currentAvailability = true;

      // 5. Book appointment -> 201 returns fast, requestLogger logs before [REMINDER] done
      const futureDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      const startMs = Date.now();
      const bookRes = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${patientToken}`,
        },
        body: JSON.stringify({
          doctorId: doctorId.toString(),
          date: futureDate,
          timeSlot: '11:00',
          visitType: 'video',
        }),
      });
      const responseElapsed = Date.now() - startMs;
      assert.equal(bookRes.status, 201);
      assert.ok(responseElapsed < 1000, `Expected fast response, got ${responseElapsed}ms`);

      // Wait for the 2-second async reminder to finish
      await new Promise((resolve) => setTimeout(resolve, 2150));

      const startIdx = capturedLogs.findIndex((line) => line.startsWith('[REMINDER] start'));
      const reqLogIdx = capturedLogs.findIndex((line) =>
        line.startsWith('[POST] [/api/v1/appointments] [201]')
      );
      const doneIdx = capturedLogs.findIndex((line) => line.startsWith('[REMINDER] done'));

      assert.ok(startIdx !== -1, 'Expected [REMINDER] start log');
      assert.ok(reqLogIdx !== -1, 'Expected requestLogger line for POST /api/v1/appointments');
      assert.ok(doneIdx !== -1, 'Expected [REMINDER] done log');
      assert.ok(
        reqLogIdx < doneIdx,
        `Expected requestLogger (${reqLogIdx}) before [REMINDER] done (${doneIdx})`
      );
    } finally {
      console.log = origLog;
      doctorCache.del(DOCTORS_CACHE_KEY);
      Doctor.find = origDoctorFind;
      Doctor.findById = origDoctorFindById;
      Appointment.findOne = origApptFindOne;
      Appointment.create = origApptCreate;
    }
  });
});
