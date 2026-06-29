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
  ensureSpace(doc, 40);
  doc.x = DEFAULT_MARGIN;
  doc.moveDown(0.2);
  doc
    .font('Helvetica-Bold')
    .fontSize(14)
    .fillColor('#111827')
    .text(title, DEFAULT_MARGIN, doc.y, {
      width: doc.page.width - (DEFAULT_MARGIN * 2),
      align: 'left',
    });
  doc.moveDown(0.5);
};

const renderKeyValueLines = (doc, lines) => {
  for (const line of lines) {
    ensureSpace(doc, 20);
    doc.x = DEFAULT_MARGIN;
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#374151')
      .text(line, DEFAULT_MARGIN, doc.y, {
        width: doc.page.width - (DEFAULT_MARGIN * 2),
        align: 'left',
      });
  }
  doc.moveDown(0.6);
};

const renderSimpleTable = (doc, columns, rows, emptyMessage) => {
  if (!rows.length) {
    doc.x = DEFAULT_MARGIN;
    doc
      .font('Helvetica-Oblique')
      .fontSize(10)
      .fillColor('#6B7280')
      .text(emptyMessage, DEFAULT_MARGIN, doc.y, {
        width: doc.page.width - (DEFAULT_MARGIN * 2),
        align: 'left',
      });
    doc.moveDown(0.8);
    return;
  }

  const tableWidth = doc.page.width - (DEFAULT_MARGIN * 2);
  const computedColumns = columns.map((column) => ({
    ...column,
    width: tableWidth * column.width,
  }));

  ensureSpace(doc, 42);
  doc.x = DEFAULT_MARGIN;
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

  doc
    .moveTo(DEFAULT_MARGIN, headerY + ROW_HEIGHT - 4)
    .lineTo(doc.page.width - DEFAULT_MARGIN, headerY + ROW_HEIGHT - 4)
    .strokeColor('#E5E7EB')
    .lineWidth(0.75)
    .stroke();
  doc.strokeColor('#111827');

  doc.y = headerY + ROW_HEIGHT + 6;

  for (const row of rows) {
    ensureSpace(doc, ROW_HEIGHT + 12);
    let cellX = DEFAULT_MARGIN;
    const rowY = doc.y;
    let rowHeight = ROW_HEIGHT;

    for (const column of computedColumns) {
      const rawValue = typeof column.value === 'function' ? column.value(row) : row[column.key];
      const textValue = String(rawValue ?? '');
      const textHeight = doc.heightOfString(textValue, {
        width: column.width,
        align: column.align || 'left',
      });

      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#374151')
        .text(textValue, cellX, rowY, {
          width: column.width,
          align: column.align || 'left',
        });
      cellX += column.width;
      rowHeight = Math.max(rowHeight, Math.ceil(textHeight) + 6);
    }

    doc.y = rowY + rowHeight;
  }

  doc.x = DEFAULT_MARGIN;
  doc.moveDown(0.8);
};

const buildPeriodReportPdf = async (report) => {
  if (!report || typeof report !== 'object') {
    throw new TypeError('report is required');
  }

  const startDate = cleanText(report.period?.startDate);
  const endDate = cleanText(report.period?.endDate);

  return await new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      margin: DEFAULT_MARGIN,
      size: 'A4',
      info: {
        Title: `Relatorio por Periodo ${startDate} a ${endDate}`.trim(),
        Author: cleanText(report.company?.name, 'Barbearia'),
        Subject: 'Relatorio por Periodo',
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
      .text('Relatorio por Periodo');
    doc
      .font('Helvetica')
      .fontSize(11)
      .fillColor('#374151')
      .text(`Periodo: ${startDate} ate ${endDate}`);
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#6B7280')
      .text(`Emitido em: ${cleanText(report.issued_at)}`);
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#6B7280')
      .text(`Timezone: ${cleanText(report.timezone, 'America/Sao_Paulo')}`);

    doc.moveDown(0.8);

    renderSectionTitle(doc, 'Resumo Financeiro');
    renderKeyValueLines(doc, [
      formatLabelValue('Faturamento bruto', formatCurrency(report.summary?.faturamento_bruto)),
      formatLabelValue('Comissoes', formatCurrency(report.summary?.comissao_total_pagar)),
      formatLabelValue('Liquido estimado', formatCurrency(report.summary?.receita_liquida_empresa)),
      formatLabelValue('Ticket medio', formatCurrency(report.summary?.ticket_medio)),
      formatLabelValue('Total de atendimentos', Number(report.summary?.total_atendimentos) || 0),
      formatLabelValue('Vendas de servicos', formatCurrency(report.summary?.vendas_servicos)),
      formatLabelValue('Vendas de produtos', formatCurrency(report.summary?.vendas_produtos)),
    ]);

    renderSectionTitle(doc, 'Profissionais');
    renderSimpleTable(doc, [
      { label: 'Profissional', key: 'professional_name', width: 0.34 },
      { label: 'Atend.', key: 'total_atendimentos', width: 0.12, align: 'right' },
      { label: 'Bruto', width: 0.18, align: 'right', value: (row) => formatCurrency(row.faturamento_bruto) },
      { label: 'Comissoes', width: 0.18, align: 'right', value: (row) => formatCurrency(row.comissao_total_pagar) },
      { label: 'Liquido', width: 0.18, align: 'right', value: (row) => formatCurrency(row.receita_liquida_empresa) },
    ], Array.isArray(report.professionals) ? report.professionals : [], 'Nenhum profissional com movimento neste periodo.');

    renderSectionTitle(doc, 'Vendas por Tipo de Item');
    renderSimpleTable(doc, [
      { label: 'Tipo', width: 0.24, value: (row) => row.item_type === 'service' ? 'Servicos' : 'Produtos' },
      { label: 'Qtd', key: 'quantity_sold', width: 0.12, align: 'right' },
      { label: 'Bruto', width: 0.21, align: 'right', value: (row) => formatCurrency(row.gross_amount) },
      { label: 'Comissoes', width: 0.21, align: 'right', value: (row) => formatCurrency(row.commission_amount) },
      { label: 'Liquido', width: 0.22, align: 'right', value: (row) => formatCurrency(row.company_net_amount) },
    ], Array.isArray(report.item_types) ? report.item_types : [], 'Nenhuma venda por tipo de item no periodo.');

    renderSectionTitle(doc, 'Observacoes');
    renderKeyValueLines(doc, [
      cleanText(report.metadata?.rule_note, 'Dados seguem a mesma regra de /api/finance/stats.'),
    ]);

    doc.end();
  });
};

module.exports = {
  buildPeriodReportPdf,
};
