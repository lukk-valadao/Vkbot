const PDFDocument = require('pdfkit');

const DEFAULT_MARGIN = 48;
const ROW_HEIGHT = 18;

const formatCurrency = (value) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(value) || 0);
};

const cleanText = (value, fallback = '-') => {
  const text = String(value ?? '').trim();
  return text || fallback;
};

const formatLabelValue = (label, value) => `${label}: ${value}`;

const addDivider = (doc) => {
  const y = doc.y;
  doc
    .moveTo(DEFAULT_MARGIN, y)
    .lineTo(doc.page.width - DEFAULT_MARGIN, y)
    .strokeColor('#D1D5DB')
    .lineWidth(1)
    .stroke();
  doc.moveDown(0.8);
  doc.strokeColor('#111827');
};

const ensureSpace = (doc, minHeight = 80) => {
  const bottomLimit = doc.page.height - DEFAULT_MARGIN;
  if (doc.y + minHeight <= bottomLimit) return;
  doc.addPage();
};

const renderSectionTitle = (doc, title) => {
  ensureSpace(doc, 32);
  doc
    .font('Helvetica-Bold')
    .fontSize(14)
    .fillColor('#111827')
    .text(title);
  doc.moveDown(0.3);
};

const renderKeyValueLines = (doc, lines) => {
  for (const line of lines) {
    ensureSpace(doc, 20);
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#374151')
      .text(line);
  }
  doc.moveDown(0.6);
};

const renderSimpleTable = (doc, columns, rows, emptyMessage) => {
  if (!rows.length) {
    doc
      .font('Helvetica-Oblique')
      .fontSize(10)
      .fillColor('#6B7280')
      .text(emptyMessage);
    doc.moveDown(0.8);
    return;
  }

  const tableWidth = doc.page.width - (DEFAULT_MARGIN * 2);
  const computedColumns = columns.map((column) => ({
    ...column,
    width: tableWidth * column.width,
  }));

  ensureSpace(doc, 28);
  let x = DEFAULT_MARGIN;
  const headerY = doc.y;

  for (const column of computedColumns) {
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor('#111827')
      .text(column.label, x, headerY, {
        width: column.width,
        align: column.align || 'left',
      });
    x += column.width;
  }

  doc.y = headerY + ROW_HEIGHT;

  for (const row of rows) {
    ensureSpace(doc, ROW_HEIGHT + 8);
    let cellX = DEFAULT_MARGIN;
    const rowY = doc.y;

    for (const column of computedColumns) {
      const rawValue = typeof column.value === 'function' ? column.value(row) : row[column.key];
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#374151')
        .text(String(rawValue ?? ''), cellX, rowY, {
          width: column.width,
          align: column.align || 'left',
        });
      cellX += column.width;
    }

    doc.y = rowY + ROW_HEIGHT;
  }

  doc.moveDown(0.6);
};

const buildDailyReportPdf = async (report) => {
  if (!report || typeof report !== 'object') {
    throw new TypeError('report is required');
  }

  return await new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      margin: DEFAULT_MARGIN,
      size: 'A4',
      info: {
        Title: `Relatorio Diario ${report.date || ''}`.trim(),
        Author: cleanText(report.company?.name, 'Barbearia'),
        Subject: 'Relatorio Diario',
      },
    });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc
      .font('Helvetica-Bold')
      .fontSize(18)
      .fillColor('#111827')
      .text(cleanText(report.company?.name, 'Barbearia'));

    const companyLines = [
      report.company?.phone ? formatLabelValue('Telefone', report.company.phone) : null,
      report.company?.address ? formatLabelValue('Endereco', report.company.address) : null,
      report.company?.instagram ? formatLabelValue('Instagram', report.company.instagram) : null,
    ].filter(Boolean);

    if (companyLines.length > 0) {
      renderKeyValueLines(doc, companyLines);
    } else {
      doc.moveDown(0.4);
    }

    addDivider(doc);

    doc
      .font('Helvetica-Bold')
      .fontSize(20)
      .fillColor('#111827')
      .text('Relatorio Diario');
    doc
      .font('Helvetica')
      .fontSize(11)
      .fillColor('#374151')
      .text(`Data do relatorio: ${cleanText(report.date)}`);
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#6B7280')
      .text(`Timezone: ${cleanText(report.timezone, 'America/Sao_Paulo')}`);

    doc.moveDown(0.8);

    renderSectionTitle(doc, 'Resumo Operacional');
    renderKeyValueLines(doc, [
      formatLabelValue('Atendimentos concluidos', report.summary?.completed_count ?? 0),
      formatLabelValue('Cancelamentos', report.summary?.cancelled_count ?? 0),
      formatLabelValue('No-show', report.summary?.no_show_count ?? 0),
      formatLabelValue('Agenda de amanha', report.summary?.scheduled_tomorrow_count ?? 0),
    ]);

    renderSectionTitle(doc, 'Financeiro');
    renderKeyValueLines(doc, [
      formatLabelValue('Faturamento bruto', formatCurrency(report.finance?.gross)),
      formatLabelValue('Comissoes', formatCurrency(report.finance?.commissions)),
      formatLabelValue('Liquido da barbearia', formatCurrency(report.finance?.company_net)),
      formatLabelValue('Ticket medio', formatCurrency(report.finance?.average_ticket)),
    ]);

    renderSectionTitle(doc, 'Profissionais');
    renderSimpleTable(doc, [
      { label: 'Profissional', key: 'name', width: 0.28 },
      { label: 'Concluidos', key: 'completed_count', width: 0.14, align: 'right' },
      { label: 'Bruto', width: 0.19, align: 'right', value: (row) => formatCurrency(row.gross) },
      { label: 'Comissoes', width: 0.19, align: 'right', value: (row) => formatCurrency(row.commissions) },
      { label: 'Liquido', width: 0.20, align: 'right', value: (row) => formatCurrency(row.company_net) },
    ], Array.isArray(report.professionals) ? report.professionals : [], 'Nenhum profissional com movimento neste dia.');

    renderSectionTitle(doc, 'Servicos');
    renderSimpleTable(doc, [
      { label: 'Descricao', key: 'description', width: 0.56 },
      { label: 'Qtd', key: 'quantity', width: 0.14, align: 'right' },
      { label: 'Bruto', width: 0.30, align: 'right', value: (row) => formatCurrency(row.gross) },
    ], Array.isArray(report.services) ? report.services : [], 'Nenhum servico vendido neste dia.');

    renderSectionTitle(doc, 'Produtos');
    renderSimpleTable(doc, [
      { label: 'Descricao', key: 'description', width: 0.56 },
      { label: 'Qtd', key: 'quantity', width: 0.14, align: 'right' },
      { label: 'Bruto', width: 0.30, align: 'right', value: (row) => formatCurrency(row.gross) },
    ], Array.isArray(report.products) ? report.products : [], 'Nenhum produto vendido neste dia.');

    renderSectionTitle(doc, 'Agenda de Amanha');
    renderSimpleTable(doc, [
      { label: 'Hora', key: 'time', width: 0.12 },
      { label: 'Cliente', key: 'customer_name', width: 0.24 },
      { label: 'Servico', key: 'service_name', width: 0.24 },
      { label: 'Profissional', key: 'professional_name', width: 0.24 },
      { label: 'Status', key: 'status', width: 0.16 },
    ], Array.isArray(report.tomorrowSchedule) ? report.tomorrowSchedule : [], 'Nenhum atendimento previsto para amanha.');

    renderSectionTitle(doc, 'Alertas');
    const alerts = Array.isArray(report.alerts) ? report.alerts : [];
    if (alerts.length === 0) {
      doc
        .font('Helvetica-Oblique')
        .fontSize(10)
        .fillColor('#6B7280')
        .text('Nenhum alerta para este dia.');
    } else {
      for (const alert of alerts) {
        ensureSpace(doc, 18);
        doc
          .font('Helvetica')
          .fontSize(10)
          .fillColor('#374151')
          .text(`- ${cleanText(alert)}`);
      }
    }

    doc.end();
  });
};

module.exports = {
  buildDailyReportPdf,
};
