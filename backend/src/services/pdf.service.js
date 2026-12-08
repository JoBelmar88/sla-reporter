const PDFDocument = require('pdfkit');
const { pool } = require('../config/db');
const { calcularSLAPorRango } = require('./sla.service');
const { calcularDuracionMin } = require('./incident.service');

function formatDateTime(value) {
  if (!value) return 'En curso';
  const d = new Date(value);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

/**
 * Genera el Reporte Ejecutivo de Cumplimiento SLA en formato PDF (RF-06 / Diagrama de Clases).
 * Retorna un Promise<Buffer> listo para enviar como application/pdf.
 */
async function generarReportePDF(fechaInicio, fechaFin, idServidor = null, solicitadoPor = null) {
  const startSql = `${fechaInicio} 00:00:00`;
  const endSql = `${fechaFin} 23:59:59`;

  const slaData = await calcularSLAPorRango(startSql, endSql, idServidor);

  const incidentParams = [startSql, endSql];
  let incidentFilter = '';
  if (idServidor) {
    incidentFilter = 'AND i.id_servidor = ?';
    incidentParams.push(idServidor);
  }

  const [incidentes] = await pool.execute(
    `SELECT
       i.id_incidente,
       s.nombre AS servidor_nombre,
       i.tipo_alerta,
       i.estado,
       i.fecha_inicio,
       i.fecha_fin,
       i.descripcion,
       u.nombre AS tecnico_asignado
     FROM incidente i
     INNER JOIN servidor s ON s.id_servidor = i.id_servidor
     LEFT JOIN usuario u ON u.id_usuario = i.id_usuario_asignado
     WHERE i.fecha_inicio BETWEEN ? AND ?
     ${incidentFilter}
     ORDER BY i.fecha_inicio DESC
     LIMIT 100`,
    incidentParams
  );

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const primary = '#0B5D7A';
    const dark = '#1E293B';
    const muted = '#64748B';
    const border = '#CBD5E1';
    const lightBg = '#F1F5F9';

    // Encabezado institucional
    doc.rect(0, 0, doc.page.width, 82).fill(primary);
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(20)
      .text('SLA Reporter', 40, 22);
    doc
      .font('Helvetica')
      .fontSize(11)
      .text('Reporte Ejecutivo de Cumplimiento SLA de Infraestructura TI', 40, 48);

    doc
      .fontSize(9)
      .text(`Período: ${fechaInicio} al ${fechaFin}`, 370, 26, { align: 'right', width: 185 })
      .text(`Generado: ${formatDateTime(new Date())} UTC`, 370, 42, { align: 'right', width: 185 });
    if (solicitadoPor) {
      doc.text(`Usuario: ${solicitadoPor}`, 370, 58, { align: 'right', width: 185 });
    }

    // Tarjetas KPI
    let y = 102;
    const cardWidth = 122;
    const cardGap = 9;
    const kpis = [
      { label: 'SLA Global', value: `${slaData.sla_global.toFixed(2)}%`, accent: slaData.sla_global >= slaData.sla_meta ? '#0F766E' : '#B91C1C' },
      { label: 'Meta SLA', value: `${slaData.sla_meta}%`, accent: primary },
      { label: 'Nodos Evaluados', value: String(slaData.servidores.length), accent: dark },
      { label: 'Incidentes / Caída', value: `${incidentes.length} / ${slaData.tiempo_caida_total_min}m`, accent: incidentes.length > 0 ? '#B45309' : '#0F766E' },
    ];

    kpis.forEach((kpi, idx) => {
      const x = 40 + idx * (cardWidth + cardGap);
      doc.roundedRect(x, y, cardWidth, 56, 6).fillAndStroke(lightBg, border);
      doc.fillColor(muted).font('Helvetica').fontSize(8.5).text(kpi.label, x + 10, y + 10, { width: cardWidth - 20 });
      doc.fillColor(kpi.accent).font('Helvetica-Bold').fontSize(15).text(kpi.value, x + 10, y + 27, { width: cardWidth - 20 });
    });

    // Sección 1: Detalle por Servidor
    y += 76;
    doc.fillColor(dark).font('Helvetica-Bold').fontSize(12).text('1. Cumplimiento SLA por Servidor', 40, y);
    y += 20;

    const cols = [
      { label: 'Servidor', x: 40, w: 95 },
      { label: 'Tipo', x: 135, w: 40 },
      { label: 'Estado', x: 175, w: 58 },
      { label: 'SLA (%)', x: 233, w: 56 },
      { label: 'Caída (m)', x: 289, w: 56 },
      { label: 'CPU %', x: 345, w: 50 },
      { label: 'RAM %', x: 395, w: 50 },
      { label: 'Disco %', x: 445, w: 52 },
      { label: 'Meta', x: 497, w: 58 },
    ];

    // Cabecera de tabla
    doc.rect(40, y, 515, 20).fill(primary);
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8.5);
    cols.forEach((col) => {
      doc.text(col.label, col.x + 4, y + 6, { width: col.w - 8 });
    });
    y += 20;

    slaData.servidores.forEach((srv, idx) => {
      if (y > 740) {
        doc.addPage();
        y = 40;
      }
      if (idx % 2 === 1) {
        doc.rect(40, y, 515, 20).fill('#F8FAFC');
      }
      doc.strokeColor(border).moveTo(40, y + 20).lineTo(555, y + 20).stroke();

      doc.fillColor(dark).font('Helvetica').fontSize(8.5);
      doc.text(srv.nombre, cols[0].x + 4, y + 6, { width: cols[0].w - 8 });
      doc.text(srv.tipo_nodo, cols[1].x + 4, y + 6, { width: cols[1].w - 8 });
      doc.text(srv.estado_actual, cols[2].x + 4, y + 6, { width: cols[2].w - 8 });
      doc.text(`${srv.porcentaje_cumplimiento.toFixed(2)}%`, cols[3].x + 4, y + 6, { width: cols[3].w - 8 });
      doc.text(String(srv.tiempo_caida_min), cols[4].x + 4, y + 6, { width: cols[4].w - 8 });
      doc.text(`${srv.cpu_promedio}%`, cols[5].x + 4, y + 6, { width: cols[5].w - 8 });
      doc.text(`${srv.ram_promedio}%`, cols[6].x + 4, y + 6, { width: cols[6].w - 8 });
      doc.text(`${srv.disco_libre_promedio}%`, cols[7].x + 4, y + 6, { width: cols[7].w - 8 });

      doc
        .fillColor(srv.cumple_sla ? '#0F766E' : '#B91C1C')
        .font('Helvetica-Bold')
        .text(srv.cumple_sla ? 'CUMPLE' : 'INCUMPLE', cols[8].x + 4, y + 6, { width: cols[8].w - 8 });

      y += 20;
    });

    // Sección 2: Incidentes Registrados
    y += 22;
    if (y > 680) {
      doc.addPage();
      y = 40;
    }

    doc.fillColor(dark).font('Helvetica-Bold').fontSize(12).text('2. Registro de Incidentes en el Período', 40, y);
    y += 20;

    if (incidentes.length === 0) {
      doc
        .fillColor(muted)
        .font('Helvetica-Oblique')
        .fontSize(9.5)
        .text('No se registraron incidentes durante el período seleccionado.', 40, y);
      y += 24;
    } else {
      const incCols = [
        { label: 'ID', x: 40, w: 32 },
        { label: 'Servidor', x: 72, w: 85 },
        { label: 'Tipo Alerta', x: 157, w: 85 },
        { label: 'Estado', x: 242, w: 68 },
        { label: 'Inicio (UTC)', x: 310, w: 100 },
        { label: 'Fin (UTC)', x: 410, w: 100 },
        { label: 'Min', x: 510, w: 45 },
      ];

      doc.rect(40, y, 515, 20).fill(primary);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8.5);
      incCols.forEach((col) => {
        doc.text(col.label, col.x + 4, y + 6, { width: col.w - 8 });
      });
      y += 20;

      incidentes.forEach((inc, idx) => {
        if (y > 745) {
          doc.addPage();
          y = 40;
        }
        if (idx % 2 === 1) {
          doc.rect(40, y, 515, 20).fill('#F8FAFC');
        }
        doc.strokeColor(border).moveTo(40, y + 20).lineTo(555, y + 20).stroke();

        const duracion = calcularDuracionMin(inc.fecha_inicio, inc.fecha_fin);
        doc.fillColor(dark).font('Helvetica').fontSize(8);
        doc.text(`#${inc.id_incidente}`, incCols[0].x + 4, y + 6, { width: incCols[0].w - 8 });
        doc.text(inc.servidor_nombre, incCols[1].x + 4, y + 6, { width: incCols[1].w - 8 });
        doc.text(inc.tipo_alerta, incCols[2].x + 4, y + 6, { width: incCols[2].w - 8 });
        doc.text(inc.estado, incCols[3].x + 4, y + 6, { width: incCols[3].w - 8 });
        doc.text(formatDateTime(inc.fecha_inicio), incCols[4].x + 4, y + 6, { width: incCols[4].w - 8 });
        doc.text(formatDateTime(inc.fecha_fin), incCols[5].x + 4, y + 6, { width: incCols[5].w - 8 });
        doc.text(String(duracion), incCols[6].x + 4, y + 6, { width: incCols[6].w - 8 });
        y += 20;
      });
    }

    // Pie de página normativo
    const footerY = doc.page.height - 45;
    doc.strokeColor(border).moveTo(40, footerY - 8).lineTo(555, footerY - 8).stroke();
    doc
      .fillColor(muted)
      .font('Helvetica')
      .fontSize(7.5)
      .text(
        'SLA Reporter - Empresa de Servicios Logísticos S.A. | Reporte generado exclusivamente con métricas técnicas de hardware en cumplimiento de la Ley N.° 19.628 y Ley N.° 21.663.',
        40,
        footerY,
        { width: 515, align: 'center' }
      );

    doc.end();
  });
}

module.exports = {
  generarReportePDF,
};
