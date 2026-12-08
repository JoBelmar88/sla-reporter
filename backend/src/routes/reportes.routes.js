const express = require('express');
const { generarReportePDF } = require('../services/pdf.service');

const router = express.Router();

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * GET /api/reportes/sla/pdf?fechaInicio=YYYY-MM-DD&fechaFin=YYYY-MM-DD[&id_servidor=1] (RF-06)
 * Valida parámetros de fecha y genera el Reporte Ejecutivo de Cumplimiento SLA en formato PDF.
 */
router.get('/sla/pdf', async (req, res, next) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const defaultStart = `${today.slice(0, 7)}-01`;

    const fechaInicio = (req.query.fechaInicio || defaultStart).trim();
    const fechaFin = (req.query.fechaFin || today).trim();
    const idServidor = req.query.id_servidor
      ? Number.parseInt(req.query.id_servidor, 10)
      : null;

    if (!DATE_REGEX.test(fechaInicio) || !DATE_REGEX.test(fechaFin)) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Las fechas deben tener formato YYYY-MM-DD',
      });
    }

    if (fechaInicio > fechaFin) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'La fecha de inicio no puede ser mayor que la fecha de término',
      });
    }

    const pdfBuffer = await generarReportePDF(
      fechaInicio,
      fechaFin,
      Number.isNaN(idServidor) ? null : idServidor,
      req.user?.nombre || req.user?.email || null
    );

    const fileName = `reporte-sla_${fechaInicio}_a_${fechaFin}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
