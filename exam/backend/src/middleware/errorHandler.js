export default function errorHandler(err, _req, res, _next) {
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(400).json({
      success: false,
      message: errors[0] || 'Validation failed',
      errors,
    });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: `Invalid ${err.path || 'ObjectId'}: ${err.value}`,
    });
  }

  if (err.code === 11000) {
    const dupFields = Object.keys(err.keyPattern || err.keyValue || {});
    let message = 'Duplicate resource conflict';
    if (dupFields.includes('email')) {
      message = 'Email is already registered';
    } else if (dupFields.includes('doctorId') && dupFields.includes('timeSlot')) {
      message = 'This time slot is already booked for the selected doctor';
    } else if (dupFields.length > 0) {
      message = `Duplicate value for ${dupFields.join(', ')}`;
    }
    return res.status(409).json({
      success: false,
      message,
    });
  }

  const statusCode = err.statusCode || err.status || 500;
  const message =
    statusCode === 500 ? 'Internal server error' : err.message || 'Request failed';

  return res.status(statusCode).json({
    success: false,
    message,
  });
}
