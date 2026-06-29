import { useEffect, useState } from 'react';
import {
  TrendingUp,
  DollarSign,
  Users,
  Calendar,
  Download,
  Mail,
  PieChart as PieChartIcon,
  BarChart3,
  RefreshCw,
  Briefcase,
  ShoppingBag,
  Scissors,
  Wallet,
} from 'lucide-react';
import { API_URL, fetchWithAuth } from '../api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';

const EMPTY_STATS = {
  by_professional: [],
  summary: {},
  commission_by_professional: [],
  commission_by_item_type: [],
};

const formatDateInput = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const parseRecipients = (value) => {
  return String(value || '')
    .split(/[,;\n]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
};

export default function Finance() {
  const [stats, setStats] = useState(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [dailyReportDate, setDailyReportDate] = useState(() => formatDateInput());
  const [dailyReportMessage, setDailyReportMessage] = useState(null);
  const [periodReportRange, setPeriodReportRange] = useState(() => ({
    start: formatDateInput(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
    end: formatDateInput(),
  }));
  const [periodReportMessage, setPeriodReportMessage] = useState(null);
  const [downloadingDailyReport, setDownloadingDailyReport] = useState(false);
  const [downloadingPeriodReport, setDownloadingPeriodReport] = useState(false);
  const [emailModalContext, setEmailModalContext] = useState(null);
  const [emailRecipientsInput, setEmailRecipientsInput] = useState('');
  const [emailError, setEmailError] = useState('');
  const [emailConfirmRecipients, setEmailConfirmRecipients] = useState([]);
  const [sendingReportEmail, setSendingReportEmail] = useState(false);
  const [filterDates, setFilterDates] = useState(() => {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    return {
      start: firstOfMonth.toISOString().split('T')[0],
      end: tomorrow.toISOString().split('T')[0],
    };
  });

  const fetchStats = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (filterDates.start) params.append('startDate', filterDates.start);
    if (filterDates.end) params.append('endDate', filterDates.end);

    fetchWithAuth(`${API_URL}/api/finance/stats?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        if (d && !d.error) {
          setStats({
            by_professional: Array.isArray(d.by_professional) ? d.by_professional : [],
            summary: d.summary || {},
            commission_by_professional: Array.isArray(d.commission_by_professional) ? d.commission_by_professional : [],
            commission_by_item_type: Array.isArray(d.commission_by_item_type) ? d.commission_by_item_type : [],
          });
        } else {
          console.warn('API de finanças retornou erro ou formato inválido:', d);
          setStats(EMPTY_STATS);
        }
        setLoading(false);
      })
      .catch((e) => {
        console.error('Erro na busca de estatísticas:', e);
        setStats(EMPTY_STATS);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchStats();
  }, [filterDates.start, filterDates.end]);

  const readApiError = async (response, fallback) => {
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await response.json().catch(() => null);
      return data?.error || fallback;
    }
    const text = await response.text().catch(() => '');
    return text || fallback;
  };

  const getFriendlyReportError = (message) => {
    if (
      message === 'SMTP is not configured for daily report delivery.'
      || message === 'SMTP is not configured for period report delivery.'
    ) {
      return 'Envio de e-mail não configurado. Verifique as configurações SMTP.';
    }
    return message || 'Não foi possível concluir a ação do relatório.';
  };

  const validatePeriodReportRange = () => {
    if (!periodReportRange.start) {
      setPeriodReportMessage({ type: 'error', text: 'Selecione a data inicial do relatório por período.' });
      return false;
    }

    if (!periodReportRange.end) {
      setPeriodReportMessage({ type: 'error', text: 'Selecione a data final do relatório por período.' });
      return false;
    }

    if (periodReportRange.start > periodReportRange.end) {
      setPeriodReportMessage({ type: 'error', text: 'A data inicial deve ser menor ou igual à data final.' });
      return false;
    }

    return true;
  };

  const handleDownloadDailyReport = async () => {
    if (!dailyReportDate) {
      setDailyReportMessage({ type: 'error', text: 'Selecione uma data para baixar o relatório diário.' });
      return;
    }

    setDownloadingDailyReport(true);
    setDailyReportMessage(null);

    try {
      const params = new URLSearchParams({ date: dailyReportDate });
      const response = await fetchWithAuth(`${API_URL}/api/reports/daily/pdf?${params.toString()}`, {
        headers: {},
      });

      if (!response.ok) {
        const error = await readApiError(response, 'Não foi possível gerar o PDF do relatório diário.');
        setDailyReportMessage({ type: 'error', text: getFriendlyReportError(error) });
        return;
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `daily-report-${dailyReportDate}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setDailyReportMessage({ type: 'success', text: 'PDF do relatório diário baixado.' });
    } catch (error) {
      console.error(error);
      setDailyReportMessage({ type: 'error', text: 'API indisponível ao baixar o relatório diário.' });
    } finally {
      setDownloadingDailyReport(false);
    }
  };

  const handleDownloadPeriodReport = async () => {
    if (!validatePeriodReportRange()) {
      return;
    }

    setDownloadingPeriodReport(true);
    setPeriodReportMessage(null);

    try {
      const params = new URLSearchParams({
        startDate: periodReportRange.start,
        endDate: periodReportRange.end,
      });
      const response = await fetchWithAuth(`${API_URL}/api/reports/period/pdf?${params.toString()}`, {
        headers: {},
      });

      if (!response.ok) {
        const error = await readApiError(response, 'Não foi possível gerar o PDF do relatório por período.');
        setPeriodReportMessage({ type: 'error', text: getFriendlyReportError(error) });
        return;
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `period-report-${periodReportRange.start}-to-${periodReportRange.end}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setPeriodReportMessage({ type: 'success', text: 'PDF do relatório por período baixado.' });
    } catch (error) {
      console.error(error);
      setPeriodReportMessage({ type: 'error', text: 'API indisponível ao baixar o relatório por período.' });
    } finally {
      setDownloadingPeriodReport(false);
    }
  };

  const openEmailModal = (context) => {
    setEmailModalContext(context);
    setEmailRecipientsInput('');
    setEmailError('');
    setEmailConfirmRecipients([]);
  };

  const closeEmailModal = (options = {}) => {
    if (sendingReportEmail && !options.force) return;
    setEmailModalContext(null);
    setEmailRecipientsInput('');
    setEmailError('');
    setEmailConfirmRecipients([]);
  };

  const handleValidateEmailRecipients = () => {
    const recipients = parseRecipients(emailRecipientsInput);

    if (recipients.length === 0) {
      setEmailError('Informe pelo menos um destinatário.');
      setEmailConfirmRecipients([]);
      return;
    }

    const invalidRecipients = recipients.filter((recipient) => !EMAIL_PATTERN.test(recipient));
    if (invalidRecipients.length > 0) {
      setEmailError(`E-mail inválido: ${invalidRecipients.join(', ')}`);
      setEmailConfirmRecipients([]);
      return;
    }

    const uniqueRecipients = Array.from(new Set(recipients));
    setEmailError('');
    setEmailConfirmRecipients(uniqueRecipients);
  };

  const handleSendReportEmail = async () => {
    if (!emailModalContext) {
      return;
    }

    const isDailyReport = emailModalContext.type === 'daily';

    if (isDailyReport && !dailyReportDate) {
      setEmailError('Selecione uma data para enviar o relatório diário.');
      return;
    }

    if (!isDailyReport && !validatePeriodReportRange()) {
      setEmailError('Selecione um período válido para enviar o relatório por período.');
      return;
    }

    if (emailConfirmRecipients.length === 0) {
      handleValidateEmailRecipients();
      return;
    }

    setSendingReportEmail(true);
    setEmailError('');
    if (isDailyReport) {
      setDailyReportMessage(null);
    } else {
      setPeriodReportMessage(null);
    }

    try {
      const endpoint = isDailyReport ? '/api/reports/daily/send' : '/api/reports/period/send';
      const body = isDailyReport
        ? {
          date: dailyReportDate,
          to: emailConfirmRecipients,
        }
        : {
          startDate: periodReportRange.start,
          endDate: periodReportRange.end,
          to: emailConfirmRecipients,
        };

      const response = await fetchWithAuth(`${API_URL}${endpoint}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const error = await readApiError(response, isDailyReport
          ? 'Não foi possível enviar o relatório diário.'
          : 'Não foi possível enviar o relatório por período.');
        setEmailError(getFriendlyReportError(error));
        return;
      }

      const data = await response.json().catch(() => ({}));
      const recipients = Array.isArray(data.recipients) ? data.recipients : emailConfirmRecipients;
      const message = isDailyReport
        ? `Relatório diário enviado para ${recipients.join(', ')}.`
        : `Relatório por período enviado para ${recipients.join(', ')}.`;
      const setter = isDailyReport ? setDailyReportMessage : setPeriodReportMessage;
      setter({
        type: 'success',
        text: message,
      });
      closeEmailModal({ force: true });
    } catch (error) {
      console.error(error);
      setEmailError(isDailyReport
        ? 'API indisponível ao enviar o relatório diário.'
        : 'API indisponível ao enviar o relatório por período.');
    } finally {
      setSendingReportEmail(false);
    }
  };

  const emailModalTitle = emailModalContext?.type === 'period' ? 'Relatório por período' : 'Relatório diário';
  const emailModalDetails = emailModalContext?.type === 'period'
    ? `Período: ${periodReportRange.start || '-'} até ${periodReportRange.end || '-'}`
    : `Data: ${dailyReportDate || '-'}`;
  const emailModalConfirmLabel = emailModalContext?.type === 'period'
    ? 'Confirme o envio do relatório por período para:'
    : 'Confirme o envio do relatório diário para:';

  const currencyFormatter = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });

  const numberFormatter = new Intl.NumberFormat('pt-BR');
  const formatCurrency = (value) => currencyFormatter.format(Number(value || 0));
  const formatCount = (value) => numberFormatter.format(Number(value || 0));
  const formatItemTypeLabel = (type) => (type === 'service' ? 'Serviços' : 'Produtos');
  const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

  const summary = stats.summary || {};
  const byProfessional = Array.isArray(stats.by_professional) ? stats.by_professional : [];
  const commissionByProfessional = Array.isArray(stats.commission_by_professional) ? stats.commission_by_professional : [];
  const commissionByItemType = Array.isArray(stats.commission_by_item_type) ? stats.commission_by_item_type : [];

  const kpis = [
    {
      title: 'Faturamento Bruto',
      value: formatCurrency(summary.faturamento_bruto),
      icon: DollarSign,
      color: 'text-emerald-400',
      bg: 'bg-emerald-400/10',
    },
    {
      title: 'Comissão Total a Pagar',
      value: formatCurrency(summary.comissao_total_pagar),
      icon: Wallet,
      color: 'text-amber-400',
      bg: 'bg-amber-400/10',
    },
    {
      title: 'Receita Líquida da Empresa',
      value: formatCurrency(summary.receita_liquida_empresa),
      icon: TrendingUp,
      color: 'text-cyan-400',
      bg: 'bg-cyan-400/10',
    },
    {
      title: 'Vendas de Serviços',
      value: formatCurrency(summary.vendas_servicos),
      icon: Scissors,
      color: 'text-blue-400',
      bg: 'bg-blue-400/10',
    },
    {
      title: 'Vendas de Produtos',
      value: formatCurrency(summary.vendas_produtos),
      icon: ShoppingBag,
      color: 'text-fuchsia-400',
      bg: 'bg-fuchsia-400/10',
    },
    {
      title: 'Atendimentos',
      value: formatCount(summary.total_atendimentos),
      icon: Users,
      color: 'text-white',
      bg: 'bg-white/10',
    },
  ];

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[#262626] pb-6">
        <div>
          <h1 className="text-3xl font-bold text-white">Financeiro</h1>
          <p className="text-neutral-400 mt-1">Bruto, comissão e líquido separados por equipe e por tipo de venda.</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={fetchStats}
            className="p-2.5 bg-white/5 text-emerald-400 rounded-xl border border-white/5 hover:bg-white/10 transition-all"
            title="Atualizar financeiro"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      <section className="bg-[#0A0A0A] p-5 rounded-2xl border border-[#262626] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">Relatório diário</h2>
            <p className="text-sm text-neutral-400 mt-1">Baixe o PDF ou envie o fechamento diário por e-mail.</p>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-2 bg-white/5 px-3 py-2 rounded-xl border border-white/10">
              <Calendar className="w-4 h-4 text-neutral-400" />
              <input
                type="date"
                value={dailyReportDate}
                onChange={(e) => {
                  setDailyReportDate(e.target.value);
                  setDailyReportMessage(null);
                }}
                className="bg-transparent border-0 text-sm text-white focus:outline-none font-mono"
              />
            </div>
            <button
              type="button"
              onClick={handleDownloadDailyReport}
              disabled={downloadingDailyReport || !dailyReportDate}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-500 text-white rounded-xl font-bold shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              <Download className="w-4 h-4" />
              {downloadingDailyReport ? 'Baixando...' : 'Baixar PDF'}
            </button>
            <button
              type="button"
              onClick={() => openEmailModal({ type: 'daily' })}
              disabled={!dailyReportDate}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white/5 text-white rounded-xl font-bold border border-white/10 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              <Mail className="w-4 h-4" />
              Enviar por e-mail
            </button>
          </div>
        </div>

        {dailyReportMessage && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              dailyReportMessage.type === 'success'
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300'
                : 'border-red-500/20 bg-red-500/10 text-red-300'
            }`}
          >
            {dailyReportMessage.text}
          </div>
        )}
      </section>

      <section className="bg-[#0A0A0A] p-5 rounded-2xl border border-[#262626] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">Relatório por período</h2>
            <p className="text-sm text-neutral-400 mt-1">Gere um PDF consolidado por intervalo e envie por e-mail com confirmação.</p>
          </div>
          <div className="flex flex-col xl:flex-row xl:items-center gap-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="flex items-center gap-2 bg-white/5 px-3 py-2 rounded-xl border border-white/10">
                <Calendar className="w-4 h-4 text-neutral-400" />
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase tracking-widest text-neutral-500 font-black">Data inicial</span>
                  <input
                    type="date"
                    value={periodReportRange.start}
                    onChange={(e) => {
                      setPeriodReportRange((prev) => ({ ...prev, start: e.target.value }));
                      setPeriodReportMessage(null);
                    }}
                    className="bg-transparent border-0 text-sm text-white focus:outline-none font-mono"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 bg-white/5 px-3 py-2 rounded-xl border border-white/10">
                <Calendar className="w-4 h-4 text-neutral-400" />
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase tracking-widest text-neutral-500 font-black">Data final</span>
                  <input
                    type="date"
                    value={periodReportRange.end}
                    onChange={(e) => {
                      setPeriodReportRange((prev) => ({ ...prev, end: e.target.value }));
                      setPeriodReportMessage(null);
                    }}
                    className="bg-transparent border-0 text-sm text-white focus:outline-none font-mono"
                  />
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadPeriodReport}
              disabled={downloadingPeriodReport || !periodReportRange.start || !periodReportRange.end}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-500 text-white rounded-xl font-bold shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              <Download className="w-4 h-4" />
              {downloadingPeriodReport ? 'Baixando...' : 'Baixar PDF'}
            </button>
            <button
              type="button"
              onClick={() => openEmailModal({ type: 'period' })}
              disabled={!periodReportRange.start || !periodReportRange.end}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white/5 text-white rounded-xl font-bold border border-white/10 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              <Mail className="w-4 h-4" />
              Enviar por e-mail
            </button>
          </div>
        </div>

        {periodReportMessage && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              periodReportMessage.type === 'success'
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300'
                : 'border-red-500/20 bg-red-500/10 text-red-300'
            }`}
          >
            {periodReportMessage.text}
          </div>
        )}
      </section>

      <div className="bg-[#0A0A0A] p-4 rounded-2xl border border-[#262626] flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2 bg-white/5 p-1 rounded-xl border border-white/10">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-white/5 rounded-lg">
            <Calendar className="w-3.5 h-3.5 text-textMuted" />
            <input
              type="date"
              value={filterDates.start}
              onChange={(e) => setFilterDates((prev) => ({ ...prev, start: e.target.value }))}
              className="bg-transparent border-0 text-xs text-white focus:outline-none font-mono"
            />
          </div>
          <span className="text-textMuted text-xs">até</span>
          <div className="flex items-center gap-2 px-3 py-1.5 bg-white/5 rounded-lg">
            <Calendar className="w-3.5 h-3.5 text-textMuted" />
            <input
              type="date"
              value={filterDates.end}
              onChange={(e) => setFilterDates((prev) => ({ ...prev, end: e.target.value }))}
              className="bg-transparent border-0 text-xs text-white focus:outline-none font-mono"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {kpis.map((kpi, idx) => (
          <div key={idx} className="bg-[#0A0A0A] p-6 rounded-3xl border border-[#262626] flex items-center gap-4 shadow-xl relative overflow-hidden group">
            <div className={`p-4 rounded-2xl ${kpi.bg} ${kpi.color}`}>
              <kpi.icon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest">{kpi.title}</p>
              <p className="text-2xl font-bold text-white mt-1">{kpi.value}</p>
            </div>
            <div className="absolute -right-4 -bottom-4 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl group-hover:bg-emerald-500/10 transition-colors" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 bg-[#0A0A0A] p-8 rounded-3xl border border-[#262626] shadow-2xl space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-emerald-400" /> Comissão por Profissional
            </h3>
          </div>
          <div className="h-[300px] w-full min-h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={commissionByProfessional}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                <XAxis dataKey="professional_name" stroke="#6b7280" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis
                  stroke="#6b7280"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value) => formatCurrency(value)}
                />
                <Tooltip
                  cursor={{ fill: '#ffffff05' }}
                  contentStyle={{ backgroundColor: '#121212', border: '1px solid #262626', borderRadius: '12px' }}
                  itemStyle={{ color: '#ffffff' }}
                  formatter={(value) => formatCurrency(value)}
                />
                <Bar dataKey="commission_amount" radius={[8, 8, 0, 0]}>
                  {commissionByProfessional.map((entry, index) => (
                    <Cell key={`commission-prof-${entry.professional_id || index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#0A0A0A] p-8 rounded-3xl border border-[#262626] shadow-2xl space-y-6">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <PieChartIcon className="w-5 h-5 text-emerald-400" /> Comissão por Tipo
          </h3>
          <div className="h-[220px] w-full relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={commissionByItemType}
                  innerRadius={60}
                  outerRadius={86}
                  paddingAngle={5}
                  dataKey="commission_amount"
                  nameKey="item_type"
                >
                  {commissionByItemType.map((entry, index) => (
                    <Cell key={`commission-type-${entry.item_type || index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: '#121212', border: '1px solid #262626', borderRadius: '12px' }}
                  formatter={(value) => formatCurrency(value)}
                  labelFormatter={(label) => formatItemTypeLabel(label)}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex items-center justify-center flex-col pointer-events-none">
              <span className="text-2xl font-bold text-white">{formatCurrency(summary.comissao_total_pagar)}</span>
              <span className="text-[10px] text-neutral-400 uppercase font-bold">Comissão Total</span>
            </div>
          </div>
          <div className="space-y-3 pt-4 border-t border-white/5">
            {commissionByItemType.map((item, idx) => (
              <div key={item.item_type || idx} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                  <span className="text-neutral-400">{formatItemTypeLabel(item.item_type)}</span>
                </div>
                <span className="text-white font-bold">{formatCurrency(item.commission_amount)}</span>
              </div>
            ))}
            {commissionByItemType.length === 0 && (
              <p className="text-xs text-neutral-400 italic">Sem comissão detalhada no período.</p>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-[#0A0A0A] p-8 rounded-3xl border border-[#262626] shadow-2xl space-y-6">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-emerald-400" /> Vendas por Tipo de Item
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {commissionByItemType.map((item) => (
              <div key={item.item_type} className="rounded-2xl border border-white/5 bg-white/5 p-5 space-y-3">
                <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest">{formatItemTypeLabel(item.item_type)}</p>
                <p className="text-2xl font-bold text-white">{formatCurrency(item.gross_amount)}</p>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-neutral-400">
                    <span>Quantidade vendida</span>
                    <span className="text-white font-bold">{formatCount(item.quantity_sold)}</span>
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Comissão</span>
                    <span className="text-white font-bold">{formatCurrency(item.commission_amount)}</span>
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Líquido</span>
                    <span className="text-emerald-400 font-bold">{formatCurrency(item.company_net_amount)}</span>
                  </div>
                </div>
              </div>
            ))}
            {commissionByItemType.length === 0 && (
              <div className="sm:col-span-2 rounded-2xl border border-white/5 bg-white/5 p-5">
                <p className="text-sm text-neutral-400">Nenhum dado de serviços ou produtos no período.</p>
              </div>
            )}
          </div>
        </div>

        <div className="bg-[#0A0A0A] p-8 rounded-3xl border border-[#262626] shadow-2xl space-y-6">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-emerald-400" /> Comissão por Profissional
          </h3>
          <div className="space-y-3">
            {commissionByProfessional.map((prof) => (
              <div key={prof.professional_id || prof.professional_name} className="rounded-2xl border border-white/5 bg-white/5 p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-white">{prof.professional_name || 'Desconhecido'}</p>
                  <p className="text-[10px] uppercase tracking-widest text-neutral-400">Comissão a pagar</p>
                </div>
                <span className="text-lg font-bold text-amber-400 font-mono">{formatCurrency(prof.commission_amount)}</span>
              </div>
            ))}
            {commissionByProfessional.length === 0 && (
              <p className="text-sm text-neutral-400">Nenhuma comissão detalhada por profissional no período.</p>
            )}
          </div>
        </div>
      </div>

      <div className="bg-[#0A0A0A] rounded-3xl border border-[#262626] shadow-2xl overflow-hidden">
        <div className="p-6 border-b border-white/5 bg-white/2">
          <h3 className="text-lg font-bold text-white">Detalhamento por Equipe</h3>
        </div>
        <div className="overflow-auto">
          <table className="w-full text-left text-sm border-separate border-spacing-0">
            <thead className="bg-[#121212] text-neutral-400">
              <tr>
                <th className="px-6 py-4 font-medium uppercase tracking-wider text-[10px]">Profissional</th>
                <th className="px-6 py-4 font-medium uppercase tracking-wider text-[10px]">Serviços</th>
                <th className="px-6 py-4 font-medium uppercase tracking-wider text-[10px]">Produtos</th>
                <th className="px-6 py-4 font-medium uppercase tracking-wider text-[10px]">Bruto</th>
                <th className="px-6 py-4 font-medium uppercase tracking-wider text-[10px]">Comissão</th>
                <th className="px-6 py-4 font-medium uppercase tracking-wider text-[10px] text-right">Líquido</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {byProfessional.map((prof, idx) => (
                <tr key={prof.professional_id || idx} className="hover:bg-white/5 transition-all">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center text-xs text-emerald-400 font-bold">
                        {prof.professional_name?.charAt(0) || '?'}
                      </div>
                      <div>
                        <span className="text-white font-medium block">{prof.professional_name || 'Desconhecido'}</span>
                        <span className="text-[10px] uppercase tracking-widest text-neutral-400">{formatCount(prof.total_atendimentos)} atendimentos</span>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="px-3 py-1 bg-white/5 rounded-full text-neutral-400 text-xs">{formatCount(prof.services_sold)} vendidos</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="px-3 py-1 bg-white/5 rounded-full text-neutral-400 text-xs">{formatCount(prof.products_sold)} vendidos</span>
                  </td>
                  <td className="px-6 py-4 text-white font-mono">{formatCurrency(prof.faturamento_bruto)}</td>
                  <td className="px-6 py-4 text-amber-400 font-mono">{formatCurrency(prof.comissao_total_pagar)}</td>
                  <td className="px-6 py-4 text-right">
                    <span className="text-emerald-400 font-bold font-mono">{formatCurrency(prof.receita_liquida_empresa)}</span>
                  </td>
                </tr>
              ))}
              {byProfessional.length === 0 && (
                <tr>
                  <td colSpan="6" className="px-6 py-12 text-center text-neutral-400 italic">
                    {loading ? 'Processando dados...' : 'Nenhum dado financeiro capturado no período.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {emailModalContext && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[#262626] bg-[#111111] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] text-neutral-400 uppercase tracking-[0.2em] font-black">{emailModalTitle}</p>
                <h3 className="text-lg font-bold text-white mt-1">Enviar por e-mail</h3>
                <p className="text-sm text-neutral-400 mt-1">{emailModalDetails}</p>
              </div>
              <button
                type="button"
                onClick={closeEmailModal}
                disabled={sendingReportEmail}
                className="text-neutral-400 hover:text-white text-xl leading-none px-2 disabled:opacity-50"
                aria-label="Fechar"
              >
                x
              </button>
            </div>

            {emailConfirmRecipients.length === 0 ? (
              <div className="space-y-3">
                <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest">
                  Destinatários
                </label>
                <textarea
                  value={emailRecipientsInput}
                  onChange={(event) => {
                    setEmailRecipientsInput(event.target.value);
                    setEmailError('');
                  }}
                  rows={5}
                  className="w-full resize-none bg-[#0A0A0A] border border-[#262626] rounded-2xl px-4 py-3 focus:outline-none focus:border-emerald-500/50 text-white text-sm"
                  placeholder="financeiro@empresa.com, gerente@empresa.com"
                />
                <p className="text-xs text-neutral-500">Separe múltiplos e-mails por vírgula, ponto e vírgula ou quebra de linha.</p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-neutral-300">{emailModalConfirmLabel}</p>
                <div className="space-y-2">
                  {emailConfirmRecipients.map((recipient) => (
                    <div key={recipient} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white">
                      {recipient}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {emailError && (
              <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                {emailError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={emailConfirmRecipients.length > 0 ? () => setEmailConfirmRecipients([]) : closeEmailModal}
                disabled={sendingReportEmail}
                className="px-4 py-2 rounded-xl border border-[#303030] text-neutral-300 hover:text-white hover:border-neutral-500 disabled:opacity-50 transition"
              >
                {emailConfirmRecipients.length > 0 ? 'Voltar' : 'Cancelar'}
              </button>
              <button
                type="button"
                onClick={emailConfirmRecipients.length > 0 ? handleSendReportEmail : handleValidateEmailRecipients}
                disabled={sendingReportEmail}
                className="px-4 py-2 rounded-xl bg-emerald-500 text-white font-bold hover:bg-emerald-400 disabled:opacity-50 transition"
              >
                {emailConfirmRecipients.length > 0
                  ? (sendingReportEmail ? 'Enviando...' : 'Confirmar envio')
                  : 'Continuar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
