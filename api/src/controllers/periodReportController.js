const { buildPeriodReport } = require('../services/periodReportService');
const { buildPeriodReportPdf } = require('../services/periodReportPdfService');
const { sendPeriodReportEmail } = require('../services/periodReportEmailService');

const DEFAULT_TIMEZONE = 'America/Sao_Paulo';

const isValidDateParam = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const readPeriodParams = (source = {}) => ({
  startDate: typeof source.startDate === 'string' ? source.startDate.trim() : '',
  endDate: typeof source.endDate === 'string' ? source.endDate.trim() : '',
});

const validatePeriodParams = ({ startDate, endDate }) => {
  if (!startDate) {
    return 'startDate is required. Use YYYY-MM-DD.';
  }
  if (!endDate) {
    return 'endDate is required. Use YYYY-MM-DD.';
  }
  if (!isValidDateParam(startDate) || !isValidDateParam(endDate)) {
    return 'Invalid date format. Use YYYY-MM-DD.';
  }
  if (startDate > endDate) {
    return 'startDate must be less than or equal to endDate.';
  }
  return null;
};

const createGetPeriodReportHandler = ({
  buildReport = buildPeriodReport,
} = {}) => {
  return async function getPeriodReportHandler(req, res) {
    const period = readPeriodParams(req.query);
    const validationError = validatePeriodParams(period);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    try {
      const report = await buildReport(req.app.locals.pool, {
        ...period,
        timezone: DEFAULT_TIMEZONE,
      });
      return res.json(report);
    } catch (err) {
      console.error('[DATABASE ERROR]', err.message);
      return res.status(500).json({
        error: 'Failed to build period report',
      });
    }
  };
};

const createGetPeriodReportPdfHandler = ({
  buildReport = buildPeriodReport,
  buildPdf = buildPeriodReportPdf,
} = {}) => {
  return async function getPeriodReportPdfHandler(req, res) {
    const period = readPeriodParams(req.query);
    const validationError = validatePeriodParams(period);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    try {
      const report = await buildReport(req.app.locals.pool, {
        ...period,
        timezone: DEFAULT_TIMEZONE,
      });
      const pdfBuffer = await buildPdf(report);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="period-report-${period.startDate}-to-${period.endDate}.pdf"`);
      return res.send(pdfBuffer);
    } catch (err) {
      console.error('[DATABASE ERROR]', err.message);
      return res.status(500).json({
        error: 'Failed to build period report pdf',
      });
    }
  };
};

const createSendPeriodReportHandler = ({
  buildReport = buildPeriodReport,
  buildPdf = buildPeriodReportPdf,
  sendEmail = sendPeriodReportEmail,
} = {}) => {
  return async function sendPeriodReportHandler(req, res) {
    const period = readPeriodParams(req.body);
    const to = Array.isArray(req.body?.to) ? req.body.to : req.body?.to;
    const validationError = validatePeriodParams(period);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    try {
      const report = await buildReport(req.app.locals.pool, {
        ...period,
        timezone: DEFAULT_TIMEZONE,
      });
      const pdfBuffer = await buildPdf(report);
      const result = await sendEmail({
        report,
        startDate: period.startDate,
        endDate: period.endDate,
        to,
        pdfBuffer,
      });

      return res.json({
        success: true,
        message: 'Period report sent successfully.',
        startDate: period.startDate,
        endDate: period.endDate,
        recipients: result.recipients,
        attachment: result.attachment,
      });
    } catch (err) {
      if (err.code === 'PERIOD_REPORT_RECIPIENTS_REQUIRED') {
        return res.status(400).json({
          error: 'At least one period report recipient is required.',
        });
      }

      if (err.code === 'SMTP_NOT_CONFIGURED') {
        return res.status(500).json({
          error: 'SMTP is not configured for period report delivery.',
        });
      }

      console.error('[DATABASE ERROR]', err.message);
      return res.status(500).json({
        error: 'Failed to send period report email',
      });
    }
  };
};

module.exports = {
  DEFAULT_TIMEZONE,
  createGetPeriodReportHandler,
  createGetPeriodReportPdfHandler,
  createSendPeriodReportHandler,
  isValidDateParam,
  validatePeriodParams,
};
