export default function requestLogger(req, res, next) {
  const startNs = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = (Number(process.hrtime.bigint() - startNs) / 1e6).toFixed(2);
    console.log(
      `[${req.method}] [${req.originalUrl}] [${res.statusCode}] [${durationMs} ms]`
    );
  });

  next();
}
