import { useEffect, useState, Fragment } from 'react';
import { Calendar, Clock, Play, User, Phone, CheckCircle2, XCircle, AlertCircle, RefreshCw, MessageCircle, Plus, ShoppingBag, Pencil, FileText } from 'lucide-react';
import { API_URL, fetchWithAuth } from '../api';
import { getProfessionalColor } from '../utils/colorHelper';

function calculateEndTime(startTime, durationMin) {
  if (!startTime) return '';
  const [hours, minutes] = startTime.split(':').map(Number);
  const totalMinutes = hours * 60 + minutes + Number(durationMin || 0);
  const endHours = String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0');
  const endMinutes = String(totalMinutes % 60).padStart(2, '0');
  return `${endHours}:${endMinutes}`;
}

export default function Appointments() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterProfessional, setFilterProfessional] = useState('');
  const [filterDates, setFilterDates] = useState({ start: '', end: '' });
  const [expandedId, setExpandedId] = useState(null);
  
  // Modal de Produto
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [selectedApp, setSelectedApp] = useState(null);
  const [productForm, setProductForm] = useState({ name: '', price: '' });
  const [addingProduct, setAddingProduct] = useState(false);
  const [products, setProducts] = useState([]);
  const [services, setServices] = useState([]);
  const [professionalsList, setProfessionalsList] = useState([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({ customer_name: '', customer_phone: '', service_id: '', appointment_date: '', appointment_time: '', professional_id: 'any' });
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState(null);
  const [editForm, setEditForm] = useState({ appointment_date: '', appointment_time: '', duration_min: 30, professional_id: '' });
  const [savingEdit, setSavingEdit] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState(null);

  // Walk-In States
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [walkInForm, setWalkInForm] = useState({ customer_name: '', customer_phone: '', service_id: '', professional_id: 'any' });
  const [creatingWalkIn, setCreatingWalkIn] = useState(false);

  // Modal de Desconto
  const [isDiscountModalOpen, setIsDiscountModalOpen] = useState(false);
  const [discountForm, setDiscountForm] = useState({ description: '', value: '' });
  const [applyingDiscount, setApplyingDiscount] = useState(false);
  const [discountError, setDiscountError] = useState('');
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [receiptPreview, setReceiptPreview] = useState(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptError, setReceiptError] = useState('');

  const fetchAppointments = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (filterStatus) params.append('status', filterStatus);
    if (filterProfessional) params.append('professional_id', filterProfessional);
    if (filterDates.start) params.append('startDate', filterDates.start);
    if (filterDates.end) params.append('endDate', filterDates.end);

    fetchWithAuth(`${API_URL}/api/appointments?${params.toString()}`)
      .then(r => r.json())
      .then(d => {
        setAppointments(d.data || []);
        setLoading(false);
      })
      .catch(e => {
        console.error(e);
        setLoading(false);
      });
  };

  const fetchProducts = () => {
    fetchWithAuth(`${API_URL}/api/products?activeOnly=true`)
      .then(r => r.json())
      .then(d => setProducts(d || []))
      .catch(console.error);
  };

  useEffect(() => {
    fetchAppointments();
    fetchProducts();
  }, [filterStatus, filterProfessional, filterDates.start, filterDates.end]);

  const fetchServices = () => {
    fetchWithAuth(`${API_URL}/api/services?activeOnly=true`)
      .then(r => r.json())
      .then(d => setServices(Array.isArray(d) ? d : []))
      .catch(console.error);
  };

  const fetchProfessionalsForForm = () => {
    fetchWithAuth(`${API_URL}/api/professionals`)
      .then(r => r.json())
      .then(d => setProfessionalsList(Array.isArray(d) ? d : []))
      .catch(console.error);
  };

  useEffect(() => {
    fetchServices();
    fetchProfessionalsForForm();
  }, []);

  const handleStatusUpdate = async (id, newStatus) => {
    try {
      const res = await fetchWithAuth(`${API_URL}/api/appointments/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.ok) {
        setAppointments(prev => prev.map(app => app.id === id ? { ...app, status: newStatus } : app));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const openEditModal = (appointment) => {
    setEditingAppointment(appointment);
    setEditForm({
      appointment_date: String(appointment.appointment_date || '').split('T')[0],
      appointment_time: String(appointment.appointment_time || '').slice(0, 5),
      duration_min: Number(appointment.duration_min || 30),
      professional_id: appointment.professional_id || '',
    });
    setFeedbackMessage(null);
    setShowEditModal(true);
  };

  const closeEditModal = () => {
    setShowEditModal(false);
    setEditingAppointment(null);
    setSavingEdit(false);
  };

  const handleSaveEdit = async (event) => {
    event.preventDefault();
    if (!editingAppointment) return;

    if (!editForm.appointment_date || !editForm.appointment_time) {
      setFeedbackMessage({ type: 'error', text: 'Preencha data e hora para reagendar.' });
      return;
    }

    if (!editForm.professional_id) {
      setFeedbackMessage({ type: 'error', text: 'Selecione um profissional responsável.' });
      return;
    }

    const nextDuration = Number(editForm.duration_min || 0);
    if (!nextDuration || nextDuration < 1) {
      setFeedbackMessage({ type: 'error', text: 'Informe uma duração válida.' });
      return;
    }

    const payload = {};
    const nextDate = editForm.appointment_date;
    const nextTime = editForm.appointment_time;
    const nextProfessionalId = editForm.professional_id;
    const nextEndTime = calculateEndTime(nextTime, nextDuration);

    if (String(editingAppointment.appointment_date || '').split('T')[0] !== nextDate) {
      payload.appointment_date = nextDate;
    }
    if (String(editingAppointment.appointment_time || '').slice(0, 5) !== nextTime) {
      payload.appointment_time = nextTime;
    }
    if (Number(editingAppointment.duration_min || 30) !== nextDuration) {
      payload.duration_min = nextDuration;
    }
    if (String(editingAppointment.professional_id || '') !== nextProfessionalId) {
      payload.professional_id = nextProfessionalId;
    }

    const currentEndTime = String(editingAppointment.end_time || '').slice(0, 5);
    if (currentEndTime !== nextEndTime || payload.duration_min || payload.appointment_time) {
      payload.end_time = nextEndTime;
    }

    if (Object.keys(payload).length === 0) {
      setFeedbackMessage({ type: 'error', text: 'Nenhuma alteração foi feita no agendamento.' });
      return;
    }

    setSavingEdit(true);
    try {
      const response = await fetchWithAuth(`${API_URL}/api/appointments/${editingAppointment.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        setFeedbackMessage({ type: 'error', text: errorData.error || 'Não foi possível reagendar o atendimento.' });
        return;
      }

      const updated = await response.json();
      setAppointments((prev) => prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
      setFeedbackMessage({ type: 'success', text: 'Agendamento reagendado com sucesso.' });
      closeEditModal();
      fetchAppointments();
    } catch (error) {
      console.error(error);
      setFeedbackMessage({ type: 'error', text: 'API indisponível no momento. Tente novamente.' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateWalkIn = async (e) => {
    e.preventDefault();
    if (!walkInForm.customer_name || !walkInForm.service_id) return;
    
    setCreatingWalkIn(true);
    try {
      const payload = {
        customer_name: walkInForm.customer_name,
        customer_phone: walkInForm.customer_phone || null,
        service_id: walkInForm.service_id,
        professional_id: walkInForm.professional_id === 'any' ? null : walkInForm.professional_id,
        professional_preference: walkInForm.professional_id === 'any' ? 'any' : 'explicit',
        notes: { walk_in: true }
      };
      
      const res = await fetchWithAuth(`${API_URL}/api/attendance-queue/walk-in`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      if (res.ok) {
        setShowWalkInModal(false);
        setWalkInForm({ customer_name: '', customer_phone: '', service_id: '', professional_id: 'any' });
        fetchAppointments();
      } else {
        const errorData = await res.json();
        alert('Erro ao criar atendimento avulso: ' + (errorData.error || 'Erro desconhecido'));
      }
    } catch (err) {
      console.error(err);
      alert('Erro de conexão ao criar atendimento avulso');
    } finally {
      setCreatingWalkIn(false);
    }
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!productForm.name || !productForm.price) return;
    
    setAddingProduct(true);
    try {
      const res = await fetchWithAuth(`${API_URL}/api/appointments/${selectedApp.id}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: productForm.name, price: parseFloat(productForm.price) })
      });
      if (res.ok) {
        const updatedApp = await res.json();
        setAppointments(prev => prev.map(a => a.id === updatedApp.id ? updatedApp : a));
        setIsProductModalOpen(false);
        setProductForm({ name: '', price: '' });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setAddingProduct(false);
    }
  };

  const handleApplyDiscount = async (e) => {
    e.preventDefault();
    if (!discountForm.description || !discountForm.value) {
      setDiscountError('Preencha a descrição e o valor do desconto.');
      return;
    }

    if (!selectedApp?.id) {
      setDiscountError('Não foi possível identificar o atendimento para aplicar o desconto.');
      return;
    }
    
    setApplyingDiscount(true);
    setDiscountError('');
    try {
      const res = await fetchWithAuth(`${API_URL}/api/appointments/${selectedApp.id}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          item_type: 'discount',
          name: `Desconto: ${discountForm.description || 'desconto'}`, 
          description: discountForm.description || 'desconto',
          price: -Math.abs(parseFloat(discountForm.value)),
          quantity: 1
        })
      });

      const responseData = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (responseData?.code === 'INVALID_BODY') {
          setDiscountError('A API atual ainda não aceita desconto como item negativo. O clique foi recebido, mas a operação foi bloqueada pela validação.');
        } else {
          setDiscountError(responseData?.error || 'Não foi possível aplicar o desconto neste atendimento.');
        }
        return;
      }

      setAppointments(prev => prev.map(a => a.id === responseData.id ? responseData : a));
      setIsDiscountModalOpen(false);
      setDiscountForm({ description: '', value: '' });
      setDiscountError('');
    } catch (e) {
      console.error(e);
      setDiscountError('Erro de conexão ao aplicar desconto. Tente novamente.');
    } finally {
      setApplyingDiscount(false);
    }
  };

  const closeReceiptModal = () => {
    setIsReceiptModalOpen(false);
    setReceiptPreview(null);
    setReceiptLoading(false);
    setReceiptError('');
  };

  const openReceiptModal = async (appointmentId) => {
    setIsReceiptModalOpen(true);
    setReceiptPreview(null);
    setReceiptError('');
    setReceiptLoading(true);

    try {
      const response = await fetchWithAuth(`${API_URL}/api/appointments/${appointmentId}/receipt`);
      const data = await response.json().catch(() => ({}));

      if (!response.ok || data?.success === false) {
        const errorMap = {
          appointment_not_found: 'Atendimento não encontrado.',
          appointment_not_completed: 'O comprovante só está disponível para atendimentos concluídos.',
        };
        setReceiptError(errorMap[data?.error] || 'Não foi possível carregar o comprovante.');
        return;
      }

      setReceiptPreview(data.receipt || null);
    } catch (error) {
      console.error(error);
      setReceiptError('API indisponível no momento. Tente novamente.');
    } finally {
      setReceiptLoading(false);
    }
  };

  const statusColors = {
    scheduled: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    confirmed: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    cancelled: 'bg-red-500/10 text-red-400 border-red-500/20',
    completed: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
    no_show: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
    waiting: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
    calling: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    in_progress: 'bg-pink-500/10 text-pink-400 border-pink-500/20',
  };

  const statusLabels = {
    scheduled: 'Agendado',
    confirmed: 'Confirmado',
    cancelled: 'Cancelado',
    completed: 'Concluído',
    no_show: 'Faltou',
    waiting: 'Aguardando',
    calling: 'Chamando',
    in_progress: 'Em Atendimento',
  };

  const formatWhatsAppLink = (phone) => {
    if (!phone) return null;
    const cleanPhone = phone.replace(/\D/g, '');
    const finalPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;
    return `https://wa.me/${finalPhone}`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    // Pega apenas a parte da data YYYY-MM-DD
    const datePart = dateStr.split('T')[0];
    const [year, month, day] = datePart.split('-');
    return `${day}/${month}/${year}`;
  };

  const formatDateTime = (dateTimeStr) => {
    if (!dateTimeStr) return '';
    const parsed = new Date(dateTimeStr);
    if (Number.isNaN(parsed.getTime())) return String(dateTimeStr);
    return parsed.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const currencyFormatter = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
  const formatCurrency = (value) => currencyFormatter.format(Number(value || 0));
  const escapeHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
  const formatCommissionPercent = (value) => `${Number(value || 0).toFixed(2)}%`;
  const formatItemTypeLabel = (type) => {
    if (type === 'service') return 'Serviço';
    if (type === 'discount') return 'Desconto';
    return 'Produto';
  };
  const getDetailedFinancialItems = (app) => {
    const detailedItems = app?.appointment_financial_items ?? app?.financial_items;
    return Array.isArray(detailedItems) ? detailedItems : [];
  };
  const getFinancialSummary = (app) => app?.appointment_financial_summary ?? app?.financial_summary ?? null;
  const getLegacyItems = (app) => Array.isArray(app?.items) ? app.items : [];
  const getAppointmentTotal = (app, financialSummary, hasDetailedFinancialItems) => {
    if (hasDetailedFinancialItems && financialSummary) {
      return financialSummary.total_gross_amount ?? financialSummary.total_price ?? app.total_price ?? app.price ?? 0;
    }
    return app.total_price ?? app.price ?? 0;
  };
  const hasReceiptReady = !receiptLoading && !receiptError && !!receiptPreview;

  const buildReceiptPrintDocument = (receipt) => {
    const businessDetails = [
      receipt?.business?.phone ? `Telefone: ${receipt.business.phone}` : '',
      receipt?.business?.address ? `Endereço: ${receipt.business.address}` : '',
      receipt?.business?.instagram ? `Instagram: ${receipt.business.instagram}` : '',
    ].filter(Boolean);

    const appointmentDetails = [
      `Data: ${formatDate(receipt?.appointment?.date) || '--/--/----'}`,
      `Hora: ${receipt?.appointment?.time || '--:--'}`,
      receipt?.appointment?.finished_at ? `Finalização: ${formatDateTime(receipt.appointment.finished_at)}` : '',
    ].filter(Boolean);

    const itemsMarkup = (receipt?.items || []).length > 0
      ? (receipt.items || []).map((item, index) => `
          <div class="receipt-item">
            <div class="receipt-item-main">
              <p class="receipt-item-title">${escapeHtml(item.description || 'Item')}</p>
              <p class="receipt-item-meta">Qtd: ${escapeHtml(item.quantity || 1)}</p>
            </div>
            <div class="receipt-item-values">
              <p>${escapeHtml(formatCurrency(item.unit_price))}</p>
              <strong>${escapeHtml(formatCurrency(item.gross_amount))}</strong>
            </div>
          </div>
        `).join('')
      : '<p class="receipt-empty">Nenhum item encontrado para este comprovante.</p>';

    return `<!DOCTYPE html>
      <html lang="pt-BR">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>${escapeHtml(receipt?.receipt_number || 'Comprovante')}</title>
          <style>
            @page {
              size: auto;
              margin: 8mm;
            }

            * {
              box-sizing: border-box;
            }

            html, body {
              margin: 0;
              padding: 0;
              background: #ffffff;
              color: #111111;
              font-family: Arial, sans-serif;
            }

            body {
              display: flex;
              justify-content: center;
              padding: 8mm 0;
            }

            .receipt-sheet {
              width: 80mm;
              max-width: 100%;
            }

            .receipt-card {
              border: 1px solid #d4d4d4;
              border-radius: 8px;
              padding: 12px;
            }

            .receipt-title,
            .receipt-section-label,
            .receipt-footer-label {
              text-transform: uppercase;
              letter-spacing: 0.12em;
              font-size: 10px;
              font-weight: 700;
              margin: 0;
            }

            .receipt-title {
              text-align: center;
            }

            .receipt-business {
              text-align: center;
              margin: 8px 0 14px;
            }

            .receipt-business h1 {
              margin: 6px 0 8px;
              font-size: 20px;
              line-height: 1.15;
            }

            .receipt-business p,
            .receipt-block p,
            .receipt-item p,
            .receipt-totals p {
              margin: 0;
              font-size: 12px;
              line-height: 1.45;
            }

            .receipt-divider {
              border: 0;
              border-top: 1px dashed #a3a3a3;
              margin: 12px 0;
            }

            .receipt-block {
              margin-bottom: 12px;
            }

            .receipt-block strong,
            .receipt-item-title,
            .receipt-total-amount {
              font-weight: 700;
            }

            .receipt-item {
              display: grid;
              grid-template-columns: minmax(0, 1fr) auto;
              gap: 12px;
              padding: 8px 0;
              border-bottom: 1px dashed #d4d4d4;
            }

            .receipt-item:last-of-type {
              border-bottom: 0;
            }

            .receipt-item-meta {
              color: #525252;
              font-size: 11px;
            }

            .receipt-item-values {
              text-align: right;
              white-space: nowrap;
            }

            .receipt-empty {
              text-align: center;
              color: #525252;
              padding: 8px 0;
            }

            .receipt-totals {
              margin-top: 12px;
            }

            .receipt-totals-row {
              display: flex;
              justify-content: space-between;
              gap: 12px;
              margin-bottom: 4px;
            }

            .receipt-total-final {
              margin-top: 8px;
              padding-top: 8px;
              border-top: 1px solid #111111;
            }

            .receipt-total-amount {
              font-size: 22px;
            }

            .receipt-footer {
              margin-top: 12px;
              text-align: center;
            }

            .receipt-footer p {
              margin: 6px 0 0;
              font-size: 11px;
            }

            @media print {
              body {
                padding: 0;
              }

              .receipt-sheet {
                width: 72mm;
              }

              .receipt-card {
                border: 0;
                border-radius: 0;
                padding: 0;
              }
            }
          </style>
        </head>
        <body>
          <main class="receipt-sheet">
            <section class="receipt-card">
              <p class="receipt-title">${escapeHtml(receipt?.title || 'Comprovante')}</p>
              <div class="receipt-business">
                <h1>${escapeHtml(receipt?.business_name || 'Barbearia')}</h1>
                ${businessDetails.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}
              </div>

              <hr class="receipt-divider" />

              <div class="receipt-block">
                <p class="receipt-section-label">Numero do comprovante</p>
                <p><strong>${escapeHtml(receipt?.receipt_number || '--')}</strong></p>
              </div>

              <div class="receipt-block">
                <p class="receipt-section-label">Cliente</p>
                <p><strong>${escapeHtml(receipt?.customer?.name || 'Cliente')}</strong></p>
                <p>${escapeHtml(receipt?.customer?.phone || 'Telefone não informado')}</p>
              </div>

              <div class="receipt-block">
                <p class="receipt-section-label">Profissional</p>
                <p><strong>${escapeHtml(receipt?.professional?.name || 'Profissional')}</strong></p>
                ${appointmentDetails.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}
              </div>

              <hr class="receipt-divider" />

              <div class="receipt-block">
                <p class="receipt-section-label">Itens</p>
                ${itemsMarkup}
              </div>

              <hr class="receipt-divider" />

              <div class="receipt-totals">
                <div class="receipt-totals-row">
                  <p>Subtotal</p>
                  <p><strong>${escapeHtml(formatCurrency(receipt?.totals?.gross))}</strong></p>
                </div>
                ${Number(receipt?.totals?.discount || 0) > 0 ? `
                  <div class="receipt-totals-row">
                    <p>Desconto</p>
                    <p><strong>${escapeHtml(formatCurrency(receipt.totals.discount))}</strong></p>
                  </div>
                ` : ''}
                <div class="receipt-totals-row receipt-total-final">
                  <p class="receipt-footer-label">Total final</p>
                  <p class="receipt-total-amount">${escapeHtml(formatCurrency(receipt?.totals?.net))}</p>
                </div>
              </div>

              <div class="receipt-footer">
                <p>Comprovante operacional, sem valor fiscal.</p>
              </div>
            </section>
          </main>
        </body>
      </html>`;
  };

  const printReceiptWithIframe = (html) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');

    document.body.appendChild(iframe);

    const iframeWindow = iframe.contentWindow;
    const iframeDocument = iframe.contentDocument || iframeWindow?.document;

    if (!iframeWindow || !iframeDocument) {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
      window.alert('Não foi possível abrir a impressão do comprovante.');
      return;
    }

    try {
      iframeDocument.open();
      iframeDocument.write(html);
      iframeDocument.close();
    } catch (error) {
      console.error('Não foi possível preparar o iframe de impressão.', error);
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
      window.alert('Não foi possível montar o comprovante para impressão.');
      return;
    }

    window.setTimeout(() => {
      iframeWindow.focus();
      iframeWindow.print();

      window.setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1000);
    }, 300);
  };

  const handlePrintReceipt = () => {
    if (!receiptPreview) return;

    const html = buildReceiptPrintDocument(receiptPreview);
    printReceiptWithIframe(html);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[#262626] pb-6">
        <div>
          <h1 className="text-3xl font-bold text-white">Agendamentos</h1>
          <p className="text-neutral-400 mt-1">Gerencie a agenda da barbearia em tempo real.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchAppointments}
            className="p-2.5 bg-emerald-500 text-white rounded-xl hover:scale-105 active:scale-95 transition-all shadow-lg shadow-emerald-500/20"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="p-2.5 bg-blue-500 text-white rounded-xl hover:scale-105 active:scale-95 transition-all shadow-lg shadow-blue-500/20 font-bold"
          >
            Criar Agendamento
          </button>
          <button
            onClick={() => setShowWalkInModal(true)}
            className="p-2.5 bg-cyan-500 text-white rounded-xl hover:scale-105 active:scale-95 transition-all shadow-lg shadow-cyan-500/20 font-bold"
          >
            + Atendimento Avulso
          </button>
        </div>
      </header>

      {/* FILTROS */}
      <div className="bg-[#0A0A0A] p-4 rounded-2xl border border-[#262626] flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-[150px]">
          <select 
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary/50"
          >
            <option value="">Todos os Status</option>
            {Object.entries(statusLabels).map(([val, label]) => (
              <option key={val} value={val}>{label}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 bg-white/5 p-1 rounded-xl border border-white/10">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white/5 rounded-lg">
                <Calendar className="w-3.5 h-3.5 text-textMuted" />
                <input 
                  type="date"
                  value={filterDates.start}
                  onChange={(e) => setFilterDates(prev => ({ ...prev, start: e.target.value }))}
                  className="bg-transparent border-0 text-xs text-white focus:outline-none font-mono"
                />
            </div>
            <span className="text-textMuted text-xs">até</span>
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white/5 rounded-lg">
                <Calendar className="w-3.5 h-3.5 text-textMuted" />
                <input 
                  type="date"
                  value={filterDates.end}
                  onChange={(e) => setFilterDates(prev => ({ ...prev, end: e.target.value }))}
                  className="bg-transparent border-0 text-xs text-white focus:outline-none font-mono"
                />
            </div>
        </div>
      </div>

      <div className="bg-[#0A0A0A] rounded-3xl border border-[#262626] shadow-2xl overflow-hidden">
        {feedbackMessage && (
          <div
            className={`mx-4 mt-4 rounded-2xl border px-4 py-3 text-sm ${
              feedbackMessage.type === 'success'
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300'
                : 'border-red-500/20 bg-red-500/10 text-red-300'
            }`}
          >
            {feedbackMessage.text}
          </div>
        )}
        <div className="overflow-auto">
          <table className="w-full text-left text-sm border-separate border-spacing-0">
            <thead className="bg-[#121212] text-neutral-400 sticky top-0 z-10">
              <tr>
                <th className="px-6 py-4 font-medium">Data/Hora</th>
                <th className="px-6 py-4 font-medium">Cliente</th>
                <th className="px-6 py-4 font-medium">Serviço / Ticket</th>
                <th className="px-6 py-4 font-medium">Barbeiro</th>
                <th className="px-6 py-4 font-medium">Total</th>
                <th className="px-6 py-4 font-medium">Status</th>
                <th className="px-6 py-4 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262626]/50">
              {appointments.length > 0 ? appointments.map((app) => {
                const financialItems = getDetailedFinancialItems(app);
                const hasFinancialItems = financialItems.length > 0;
                const financialSummary = getFinancialSummary(app);
                const legacyItems = getLegacyItems(app);
                const totalToDisplay = getAppointmentTotal(app, financialSummary, hasFinancialItems);

                return (
                <Fragment key={app.id}>
                  <tr
                    onClick={() => setExpandedId(expandedId === app.id ? null : app.id)}
                    className={`hover:bg-white/5 transition-all cursor-pointer ${expandedId === app.id ? 'bg-emerald-500/5' : ''}`}
                  >
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-white font-medium">
                          {formatDate(app.appointment_date)}
                        </span>
                        <span className="text-xs text-neutral-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {app.appointment_time.substring(0, 5)}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-white">{app.customer_name || 'Não informado'}</span>
                        <span className="text-xs text-neutral-400">{app.customer_phone}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                       <span className="text-white font-medium">{app.service_name}</span>
                       {(hasFinancialItems || legacyItems.length > 0) && <span className="ml-2 text-[10px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded-md">+{hasFinancialItems ? financialItems.length : legacyItems.length} itens</span>}
                    </td>
                    <td className="px-6 py-4">
                      {(() => {
                        const profColor = getProfessionalColor(app.professional_id || app.professional_name);
                        return (
                          <div className="flex items-center gap-2">
                            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${profColor.bg} ${profColor.text} border ${profColor.border}`}>
                              {app.professional_name?.charAt(0) || '?'}
                            </div>
                            <span className={`px-2.5 py-1 rounded-md text-[10px] font-semibold ${profColor.bg} ${profColor.text} border ${profColor.border}`}>{app.professional_name}</span>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-6 py-4">
                       <span className="text-white font-mono font-bold">{formatCurrency(totalToDisplay)}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${statusColors[app.status]}`}>
                        {statusLabels[app.status]}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                       <div className="flex justify-end gap-2">
                          {app.status === 'scheduled' && (
                            <button
                              onClick={(e) => { e.stopPropagation(); handleStatusUpdate(app.id, 'confirmed'); }}
                              className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg hover:bg-emerald-500/20 border border-emerald-500/20 transition-all"
                              title="Confirmar"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                          {app.status !== 'cancelled' && (
                            <button
                              onClick={(e) => { e.stopPropagation(); handleStatusUpdate(app.id, 'cancelled'); }}
                              className="p-2 bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500/20 border border-red-500/20 transition-all"
                              title="Cancelar"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={(e) => { e.stopPropagation(); openEditModal(app); }}
                            className="p-2 bg-white/5 text-white rounded-lg hover:bg-white/10 border border-white/10 transition-all"
                            title="Reagendar"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                       </div>
                    </td>
                  </tr>
                  {expandedId === app.id && (
                    <tr className="bg-emerald-500/5 border-l-2 border-emerald-500 animate-in slide-in-from-top-1">
                       <td colSpan="7" className="px-8 py-6">
                          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                             <div className="space-y-4">
                                <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-widest">Detalhes do Agendamento</h4>
                                <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                                   <div>
                                      <p className="text-[10px] text-neutral-400 uppercase font-bold">Duração</p>
                                      <p className="text-sm text-white">{app.duration_min} min</p>
                                   </div>
                                   <div>
                                      <p className="text-[10px] text-neutral-400 uppercase font-bold">Fonte</p>
                                      <p className="text-sm text-white capitalize">{app.source}</p>
                                   </div>
                                   <div>
                                      <p className="text-[10px] text-neutral-400 uppercase font-bold">Criado em</p>
                                      <p className="text-sm text-white">{new Date(app.created_at).toLocaleString('pt-BR')}</p>
                                   </div>
                                   <div className="col-span-2 pt-2">
                                      <a
                                        href={formatWhatsAppLink(app.customer_phone)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-3 px-4 py-2 bg-emerald-500/10 text-emerald-400 rounded-xl font-bold hover:bg-emerald-500/20 transition-all border border-emerald-500/20"
                                      >
                                        <MessageCircle className="w-4 h-4" /> Contato WhatsApp
                                      </a>
                                   </div>
                                </div>
                             </div>

                             <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                 <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-widest">Ticket / Adicionais</h4>
                                    <div className="flex gap-2">
                                       <button
                                         onClick={(e) => { e.stopPropagation(); setSelectedApp(app); setDiscountError(''); setIsDiscountModalOpen(true); }}
                                         className="p-1.5 bg-orange-500/20 text-orange-400 rounded-lg hover:bg-orange-500/30 transition-all flex items-center gap-1.5 text-[10px] font-bold border border-orange-500/20"
                                       >
                                          <XCircle className="w-3.5 h-3.5" /> Desconto
                                       </button>
                                       <button
                                         onClick={(e) => { e.stopPropagation(); setSelectedApp(app); setIsProductModalOpen(true); }}
                                         className="p-1.5 bg-emerald-500/20 text-emerald-400 rounded-lg hover:bg-emerald-500/30 transition-all flex items-center gap-1.5 text-[10px] font-bold"
                                       >
                                          <Plus className="w-3.5 h-3.5" /> Acrescentar Item
                                       </button>
                                    </div>
                                </div>
                                <div className="space-y-2 max-h-[220px] overflow-y-auto">
                                  {hasFinancialItems ? (
                                    financialItems.map((item, idx) => (
                                      <div key={item.id ?? idx} className="space-y-3 bg-white/5 p-3 rounded-2xl border border-white/5 animate-in slide-in-from-right-1">
                                        <div className="flex justify-between gap-4">
                                          <div className="min-w-0">
                                            <p className="text-[10px] text-neutral-400 uppercase tracking-widest">{formatItemTypeLabel(item.item_type)}</p>
                                            <p className="text-sm text-white truncate">{item.description || item.item_id || 'Item'}</p>
                                          </div>
                                          <div className="text-right">
                                            <p className="text-[10px] text-neutral-400 uppercase tracking-widest">Valor Bruto</p>
                                            <p className="text-sm text-white font-mono">{formatCurrency(item.gross_amount)}</p>
                                          </div>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[10px] text-neutral-400">
                                          <div className="bg-slate-950/40 rounded-xl p-2">
                                            <p className="uppercase font-bold">Percentual de Comissão</p>
                                            <p className="text-white font-bold">{formatCommissionPercent(item.commission_percent)}</p>
                                          </div>
                                          <div className="bg-slate-950/40 rounded-xl p-2">
                                            <p className="uppercase font-bold">Valor da Comissão</p>
                                            <p className="text-white font-bold font-mono">{formatCurrency(item.commission_amount)}</p>
                                          </div>
                                          <div className="bg-slate-950/40 rounded-xl p-2">
                                            <p className="uppercase font-bold">Líquido da Empresa</p>
                                            <p className="text-white font-bold font-mono">{formatCurrency(item.company_net_amount)}</p>
                                          </div>
                                        </div>
                                      </div>
                                    ))
                                  ) : (
                                    <>
                                      <div className="flex justify-between items-center bg-white/5 p-2 rounded-lg border border-white/5">
                                        <span className="text-xs text-neutral-400">{app.service_name} (Serviço)</span>
                                        <span className="text-xs text-white font-mono">{formatCurrency(app.price || 0)}</span>
                                      </div>
                                      {app.items?.map((item, idx) => (
                                        <div key={idx} className="flex justify-between items-center bg-white/5 p-2 rounded-lg border border-white/5 animate-in slide-in-from-right-1">
                                          <div className="flex items-center gap-2">
                                            <ShoppingBag className="w-3 h-3 text-emerald-400" />
                                            <span className="text-xs text-white">{item.name || item.description || 'Item'}</span>
                                          </div>
                                          <span className="text-xs text-white font-mono">{formatCurrency(item.price || 0)}</span>
                                        </div>
                                      ))}
                                      {(!app.items || app.items.length === 0) && (
                                        <p className="text-[10px] text-neutral-400 italic text-center py-2">Nenhum produto adicional</p>
                                      )}
                                    </>
                                  )}
                                </div>
                                <div className="pt-2 border-t border-white/10 space-y-2">
                                  {hasFinancialItems ? (
                                    <>
                                      <div className="flex justify-between">
                                        <span className="text-xs font-bold text-white uppercase">Total Final</span>
                                        <span className="text-lg font-bold text-emerald-400 font-mono">{formatCurrency(totalToDisplay)}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-xs font-bold text-neutral-400 uppercase">Comissão Profissional</span>
                                        <span className="text-xs text-white font-mono">{formatCurrency(financialSummary?.total_commission_amount)}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-xs font-bold text-neutral-400 uppercase">Líquido da Empresa</span>
                                        <span className="text-xs text-white font-mono">{formatCurrency(financialSummary?.total_company_net_amount)}</span>
                                      </div>
                                    </>
                                  ) : (
                                    <div className="flex justify-between items-center">
                                      <span className="text-xs font-bold text-white uppercase">Total Final</span>
                                      <span className="text-lg font-bold text-emerald-400 font-mono">{formatCurrency(app.total_price || app.price || 0)}</span>
                                    </div>
                                  )}
                                </div>
                             </div>
                             
                             <div className="space-y-4">
                                 <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-widest">Ações Rápidas</h4>
                                 <div className="flex flex-col gap-2">
                                    {(app.status === 'scheduled' || app.status === 'confirmed') && (
                                       <button
                                         onClick={(e) => { e.stopPropagation(); handleStatusUpdate(app.id, 'waiting'); }}
                                         className="w-full flex items-center justify-center gap-3 px-6 py-3 bg-cyan-500 text-white rounded-xl font-bold hover:bg-cyan-600 transition-all shadow-lg shadow-cyan-500/20"
                                       >
                                         <Clock className="w-5 h-5" /> Fazer Check-In (Fila)
                                       </button>
                                    )}
                                    {app.status === 'waiting' && (
                                       <>
                                         <button
                                           onClick={(e) => { e.stopPropagation(); handleStatusUpdate(app.id, 'calling'); }}
                                           className="w-full flex items-center justify-center gap-3 px-6 py-3 bg-amber-500 text-white rounded-xl font-bold hover:bg-amber-600 transition-all shadow-lg shadow-amber-500/20"
                                         >
                                           <User className="w-5 h-5" /> Chamar Cliente
                                         </button>
                                         <button
                                           onClick={(e) => { e.stopPropagation(); handleStatusUpdate(app.id, 'in_progress'); }}
                                           className="w-full flex items-center justify-center gap-3 px-6 py-3 bg-pink-500 text-white rounded-xl font-bold hover:bg-pink-600 transition-all shadow-lg shadow-pink-500/20 mt-2"
                                         >
                                           <Play className="w-5 h-5" /> Iniciar Atendimento
                                         </button>
                                       </>
                                    )}
                                    {app.status === 'calling' && (
                                       <button
                                         onClick={(e) => { e.stopPropagation(); handleStatusUpdate(app.id, 'in_progress'); }}
                                         className="w-full flex items-center justify-center gap-3 px-6 py-3 bg-pink-500 text-white rounded-xl font-bold hover:bg-pink-600 transition-all shadow-lg shadow-pink-500/20"
                                       >
                                         <Play className="w-5 h-5" /> Iniciar Atendimento
                                       </button>
                                    )}
                                    {app.status === 'in_progress' && (
                                       <button
                                         onClick={(e) => { e.stopPropagation(); handleStatusUpdate(app.id, 'completed'); }}
                                         className="w-full flex items-center justify-center gap-3 px-6 py-3 bg-purple-500 text-white rounded-xl font-bold hover:bg-purple-600 transition-all shadow-lg shadow-purple-500/20"
                                       >
                                         <CheckCircle2 className="w-5 h-5" /> Finalizar e Cobrar
                                       </button>
                                    )}
                                    {app.status === 'completed' && (
                                       <button
                                         onClick={(e) => { e.stopPropagation(); openReceiptModal(app.id); }}
                                         className="w-full flex items-center justify-center gap-3 px-6 py-3 bg-white/5 text-white rounded-xl font-bold hover:bg-white/10 border border-white/10 transition-all"
                                       >
                                         <FileText className="w-5 h-5" /> Comprovante
                                       </button>
                                    )}
                                    {['scheduled', 'confirmed', 'waiting', 'calling'].includes(app.status) && (
                                       <button
                                         onClick={(e) => { e.stopPropagation(); handleStatusUpdate(app.id, 'no_show'); }}
                                         className="w-full flex items-center justify-center gap-3 px-6 py-3 bg-orange-500/10 text-orange-400 rounded-xl font-bold hover:bg-orange-500/20 border border-orange-500/20 transition-all mt-2"
                                       >
                                         <AlertCircle className="w-5 h-5" /> Marcar como No-Show
                                       </button>
                                    )}
                                 </div>
                              </div>
                          </div>
                       </td>
                    </tr>
                  )}
                </Fragment>
              );
              }) : (
                <tr>
                  <td colSpan="7" className="px-6 py-12 text-center text-neutral-400">
                    {loading ? (
                       <div className="flex items-center justify-center gap-3">
                          <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" /> Carregando agenda...
                       </div>
                    ) : 'Nenhum agendamento encontrado.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isReceiptModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-[#0A0A0A] w-full max-w-2xl rounded-3xl border border-[#262626] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between gap-4 px-8 py-6 border-b border-white/10">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-emerald-500/15 rounded-2xl flex items-center justify-center">
                  <FileText className="w-6 h-6 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white">Preview do Comprovante</h3>
                  <p className="text-xs text-neutral-400 uppercase tracking-widest font-bold">Somente leitura</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeReceiptModal}
                className="w-10 h-10 rounded-2xl bg-white/5 border border-white/10 text-neutral-300 hover:bg-white/10 transition-all flex items-center justify-center"
                aria-label="Fechar comprovante"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="px-8 py-6 space-y-6">
              {receiptLoading && (
                <div className="flex items-center justify-center gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-6 py-10 text-emerald-300">
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>Carregando comprovante...</span>
                </div>
              )}

              {!receiptLoading && receiptError && (
                <div className="rounded-2xl border border-red-500/20 bg-red-500/10 px-5 py-4 text-sm text-red-300">
                  {receiptError}
                </div>
              )}

              {!receiptLoading && !receiptError && receiptPreview && (
                <div className="space-y-6">
                  <div className="rounded-3xl border border-white/10 bg-white/5 p-6 space-y-5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-[10px] text-emerald-400 uppercase tracking-[0.3em] font-bold">{receiptPreview.title}</p>
                        <h4 className="text-2xl font-bold text-white mt-2">{receiptPreview.business_name}</h4>
                        <div className="mt-3 space-y-1 text-sm text-neutral-300">
                          {receiptPreview.business?.phone && (
                            <p>Telefone: {receiptPreview.business.phone}</p>
                          )}
                          {receiptPreview.business?.address && (
                            <p>Endereço: {receiptPreview.business.address}</p>
                          )}
                          {receiptPreview.business?.instagram && (
                            <p>Instagram: {receiptPreview.business.instagram}</p>
                          )}
                        </div>
                      </div>
                      <div className="bg-slate-950/40 border border-white/10 rounded-2xl px-4 py-3">
                        <p className="text-[10px] text-neutral-400 uppercase tracking-widest font-bold">Número do comprovante</p>
                        <p className="text-sm text-white font-mono mt-1">{receiptPreview.receipt_number}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="rounded-2xl bg-slate-950/40 border border-white/10 p-4 space-y-2">
                        <p className="text-[10px] text-neutral-400 uppercase tracking-widest font-bold">Cliente</p>
                        <p className="text-white font-semibold">{receiptPreview.customer?.name || 'Cliente'}</p>
                        <p className="text-sm text-neutral-300">{receiptPreview.customer?.phone || 'Telefone não informado'}</p>
                      </div>
                      <div className="rounded-2xl bg-slate-950/40 border border-white/10 p-4 space-y-2">
                        <p className="text-[10px] text-neutral-400 uppercase tracking-widest font-bold">Profissional</p>
                        <p className="text-white font-semibold">{receiptPreview.professional?.name || 'Profissional'}</p>
                        <div className="flex flex-wrap gap-4 text-sm text-neutral-300">
                          <span>Data: {formatDate(receiptPreview.appointment?.date)}</span>
                          <span>Hora: {receiptPreview.appointment?.time || '--:--'}</span>
                          {receiptPreview.appointment?.finished_at && (
                            <span>Concluído em: {formatDateTime(receiptPreview.appointment.finished_at)}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h5 className="text-xs font-bold text-emerald-400 uppercase tracking-widest">Itens do atendimento</h5>
                        <span className="text-[10px] text-neutral-400 uppercase tracking-widest font-bold">
                          {(receiptPreview.items || []).length} item(ns)
                        </span>
                      </div>
                      <div className="space-y-2">
                        {(receiptPreview.items || []).map((item, index) => (
                          <div key={`${item.description}-${index}`} className="grid grid-cols-[1fr_auto] gap-4 rounded-2xl border border-white/10 bg-slate-950/30 px-4 py-3">
                            <div>
                              <p className="text-white font-medium">{item.description}</p>
                              <p className="text-xs text-neutral-400">Quantidade: {item.quantity}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs text-neutral-400">Unitário</p>
                              <p className="text-sm text-white font-mono">{formatCurrency(item.unit_price)}</p>
                              <p className="text-[10px] text-emerald-400 font-mono mt-1">{formatCurrency(item.gross_amount)}</p>
                            </div>
                          </div>
                        ))}
                        {(receiptPreview.items || []).length === 0 && (
                          <div className="rounded-2xl border border-white/10 bg-slate-950/30 px-4 py-6 text-center text-sm text-neutral-400">
                            Nenhum item encontrado para este comprovante.
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-5 py-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1">
                        <p className="text-[10px] text-emerald-300 uppercase tracking-widest font-bold">Total do comprovante</p>
                        <p className="text-xs text-emerald-200">Comprovante operacional, sem valor fiscal.</p>
                      </div>
                      <div className="space-y-1 text-right">
                        <p className="text-xs text-emerald-200">Subtotal / bruto: <span className="font-mono text-white">{formatCurrency(receiptPreview.totals?.gross)}</span></p>
                        {Number(receiptPreview.totals?.discount || 0) > 0 && (
                          <p className="text-xs text-emerald-200">Desconto: <span className="font-mono text-white">{formatCurrency(receiptPreview.totals?.discount)}</span></p>
                        )}
                        <p className="text-2xl font-bold text-white font-mono">{formatCurrency(receiptPreview.totals?.net)}</p>
                        <p className="text-[10px] text-emerald-200 uppercase tracking-widest font-bold">Total final</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-3">
                    {hasReceiptReady && (
                      <button
                        type="button"
                        onClick={handlePrintReceipt}
                        className="px-6 py-3 rounded-2xl bg-emerald-500 text-white font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20"
                      >
                        Imprimir
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={closeReceiptModal}
                      className="px-6 py-3 rounded-2xl bg-white/5 text-white font-bold border border-white/10 hover:bg-white/10 transition-all"
                    >
                      Fechar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL ADICIONAR PRODUTO */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
           <div className="bg-[#0A0A0A] w-full max-w-md p-8 rounded-3xl border border-[#262626] shadow-2xl space-y-6 animate-in zoom-in-95 duration-200">
              <div className="flex items-center gap-3">
                 <div className="w-12 h-12 bg-emerald-500/20 rounded-2xl flex items-center justify-center">
                    <ShoppingBag className="w-6 h-6 text-emerald-400" />
                 </div>
                 <div>
                    <h3 className="text-xl font-bold text-white">Adicionar ao Ticket</h3>
                    <p className="text-xs text-neutral-400 uppercase tracking-widest font-bold">Venda casada / Upsell</p>
                 </div>
              </div>

              <form onSubmit={handleAddProduct} className="space-y-4">
                 <div className="space-y-2">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Produto</label>
                    <select
                      autoFocus
                      required
                      value={productForm.name}
                      onChange={(e) => {
                        const selectedProd = products.find(p => p.name === e.target.value);
                        setProductForm({
                          ...productForm,
                          name: e.target.value,
                          price: selectedProd ? selectedProd.price : ''
                        });
                      }}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-emerald-500/50 transition-all appearance-none cursor-pointer"
                    >
                      <option value="" className="bg-secondary text-white">Selecione um produto...</option>
                      {products.map(p => (
                        <option key={p.id} value={p.name} className="bg-secondary text-white">
                          {p.name} (R$ {parseFloat(p.price || 0).toFixed(2)})
                        </option>
                      ))}
                    </select>
                 </div>
                 <div className="space-y-2">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Preço (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="0.00"
                      value={productForm.price}
                      onChange={(e) => setProductForm({...productForm, price: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-emerald-500/50 transition-all font-mono"
                    />
                 </div>

                 <div className="flex gap-3 pt-4">
                    <button
                      type="button"
                      onClick={() => setIsProductModalOpen(false)}
                      className="flex-1 px-6 py-3 bg-white/5 text-white rounded-xl font-bold border border-white/5 hover:bg-white/10 transition-all"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={addingProduct}
                      className="flex-1 px-6 py-3 bg-emerald-500 text-white rounded-xl font-bold shadow-lg shadow-emerald-500/20 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50"
                    >
                      {addingProduct ? 'Adicionando...' : 'Confirmar'}
                    </button>
                 </div>
              </form>
           </div>
        </div>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/60 z-50">
          <form onSubmit={async (e) => {
              e.preventDefault();
              const selectedService = services.find(s => s.id === createForm.service_id);
              const duration = selectedService ? (selectedService.duration_min || selectedService.duracao_min || 30) : 30;
              const priceVal = selectedService ? (selectedService.price || selectedService.valor || 0) : 0;

              const endTime = calculateEndTime(createForm.appointment_time, duration);

              const payload = {
                phone_id: createForm.customer_phone,
                customer_name: createForm.customer_name,
                customer_phone: createForm.customer_phone,
                service_id: createForm.service_id,
                service_name: selectedService?.name || '',
                appointment_date: createForm.appointment_date,
                appointment_time: createForm.appointment_time,
                end_time: endTime,
                duration_min: duration,
                source: 'web',
                items: [],
                price: priceVal,
                total_price: priceVal
              };

              if (createForm.professional_id && createForm.professional_id !== 'any') {
                const prof = professionalsList.find(p => p.id === createForm.professional_id);
                payload.professional_id = prof?.id;
                payload.professional_name = prof?.name;
              } else {
                payload.professional_preference = 'any';
              }

              try {
                const res = await fetchWithAuth(`${API_URL}/api/appointments`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload),
                });
                if (res.ok) {
                  const created = await res.json();
                  setAppointments(prev => [created, ...prev]);
                  setShowCreateModal(false);
                  setCreateForm({ customer_name: '', customer_phone: '', service_id: '', appointment_date: '', appointment_time: '', professional_id: 'any' });
                  fetchAppointments(); // Atualiza a lista completa
                } else {
                  const errorData = await res.json();
                  alert('Erro ao criar agendamento: ' + (errorData.error || 'Erro interno da API'));
                }
              } catch (err) {
                console.error(err);
                alert('Erro de conexão ao criar agendamento.');
              }
          }} className="bg-[#0A0A0A] p-6 rounded-2xl border border-[#262626] w-full max-w-lg">
            <h3 className="text-white text-lg font-bold mb-4">Criar Agendamento</h3>
            <div className="grid grid-cols-1 gap-3">
              <input required value={createForm.customer_name} onChange={e => setCreateForm(f => ({ ...f, customer_name: e.target.value }))} placeholder="Nome do cliente" className="p-3 rounded bg-white/5 text-white" />
              <input required value={createForm.customer_phone} onChange={e => setCreateForm(f => ({ ...f, customer_phone: e.target.value }))} placeholder="Telefone" className="p-3 rounded bg-white/5 text-white" />
              <select required value={createForm.service_id} onChange={e => setCreateForm(f => ({ ...f, service_id: e.target.value }))} className="p-3 rounded bg-white/5 text-white">
                <option value="">Selecione um serviço</option>
                {services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <div className="flex gap-2">
                <input required type="date" value={createForm.appointment_date} onChange={e => setCreateForm(f => ({ ...f, appointment_date: e.target.value }))} className="p-3 rounded bg-white/5 text-white flex-1" />
                <input required type="time" value={createForm.appointment_time} onChange={e => setCreateForm(f => ({ ...f, appointment_time: e.target.value }))} className="p-3 rounded bg-white/5 text-white w-36" />
              </div>
              <select value={createForm.professional_id} onChange={e => setCreateForm(f => ({ ...f, professional_id: e.target.value }))} className="p-3 rounded bg-white/5 text-white">
                <option value="any">Tanto faz</option>
                {professionalsList.filter(p => p.active).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button type="button" onClick={() => setShowCreateModal(false)} className="px-4 py-2 rounded bg-white/5">Cancelar</button>
              <button type="submit" className="px-4 py-2 rounded bg-emerald-500 text-white">Criar</button>
            </div>
          </form>
        </div>
      )}

      {showEditModal && editingAppointment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form onSubmit={handleSaveEdit} className="bg-[#0A0A0A] w-full max-w-lg rounded-2xl border border-[#262626] p-6 space-y-4">
            <div>
              <h3 className="text-white text-lg font-bold">Reagendar Atendimento</h3>
              <p className="text-sm text-neutral-400 mt-1">
                Atualize data, hora, duração e profissional do atendimento de {editingAppointment.customer_name || 'cliente'}.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div className="flex gap-2">
                <input
                  required
                  type="date"
                  value={editForm.appointment_date}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, appointment_date: e.target.value }))}
                  className="p-3 rounded bg-white/5 text-white flex-1 border border-white/10"
                />
                <input
                  required
                  type="time"
                  value={editForm.appointment_time}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, appointment_time: e.target.value }))}
                  className="p-3 rounded bg-white/5 text-white w-36 border border-white/10"
                />
              </div>

              <input
                required
                type="number"
                min="1"
                step="1"
                value={editForm.duration_min}
                onChange={(e) => setEditForm((prev) => ({ ...prev, duration_min: e.target.value }))}
                placeholder="Duração em minutos"
                className="p-3 rounded bg-white/5 text-white border border-white/10"
              />

              <select
                required
                value={editForm.professional_id}
                onChange={(e) => setEditForm((prev) => ({ ...prev, professional_id: e.target.value }))}
                className="p-3 rounded bg-white/5 text-white border border-white/10"
              >
                <option value="">Selecione um profissional</option>
                {professionalsList.filter((professional) => professional.active).map((professional) => (
                  <option key={professional.id} value={professional.id}>
                    {professional.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs text-neutral-300">
              <p>Payload usado no PATCH:</p>
              <code className="block mt-2 text-[11px] text-emerald-300 whitespace-pre-wrap break-all">
                {JSON.stringify({
                  appointment_date: editForm.appointment_date,
                  appointment_time: editForm.appointment_time,
                  end_time: calculateEndTime(editForm.appointment_time, editForm.duration_min),
                  duration_min: Number(editForm.duration_min || 0),
                  professional_id: editForm.professional_id,
                }, null, 2)}
              </code>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={closeEditModal}
                className="px-4 py-2 rounded bg-white/5 text-white border border-white/10"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 rounded bg-emerald-500 text-white font-bold disabled:opacity-50"
              >
                {savingEdit ? 'Salvando...' : 'Salvar reagendamento'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL APLICAR DESCONTO */}
      {isDiscountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
           <div className="bg-[#0A0A0A] w-full max-w-md p-8 rounded-3xl border border-[#262626] shadow-2xl space-y-6 animate-in zoom-in-95 duration-200">
              <div className="flex items-center gap-3">
                 <div className="w-12 h-12 bg-orange-500/20 rounded-2xl flex items-center justify-center">
                    <XCircle className="w-6 h-6 text-orange-400" />
                 </div>
                 <div>
                    <h3 className="text-xl font-bold text-white">Aplicar Desconto</h3>
                    <p className="text-xs text-orange-400 uppercase tracking-widest font-bold">Redução de valor no ticket</p>
                 </div>
              </div>

              <form onSubmit={handleApplyDiscount} className="space-y-4">
                 <div className="space-y-2">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Descrição do Desconto</label>
                    <input
                      autoFocus
                      type="text"
                      required
                      placeholder="Ex: Cliente Especial / Cortesia"
                      value={discountForm.description}
                      onChange={(e) => setDiscountForm({...discountForm, description: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-orange-500/50 transition-all"
                    />
                 </div>
                 <div className="space-y-2">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Valor do Desconto (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="0.00"
                      value={discountForm.value}
                      onChange={(e) => setDiscountForm({...discountForm, value: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-orange-500/50 transition-all font-mono"
                    />
                 </div>

                 {discountError && (
                    <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                      {discountError}
                    </div>
                 )}

                 <div className="flex gap-3 pt-4">
                    <button
                      type="button"
                      onClick={() => { setIsDiscountModalOpen(false); setDiscountError(''); }}
                      className="flex-1 px-6 py-3 bg-white/5 text-white rounded-xl font-bold border border-white/5 hover:bg-white/10 transition-all"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={applyingDiscount}
                      className="flex-1 px-6 py-3 bg-orange-500 text-white rounded-xl font-bold shadow-lg shadow-orange-500/20 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50"
                    >
                      {applyingDiscount ? 'Aplicando...' : 'Aplicar'}
                    </button>
                 </div>
              </form>
           </div>
        </div>
      )}

      {/* MODAL CRIAR ATENDIMENTO AVULSO */}
      {showWalkInModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
           <div className="bg-[#0A0A0A] w-full max-w-md p-8 rounded-3xl border border-[#262626] shadow-2xl space-y-6 animate-in zoom-in-95 duration-200">
              <div className="flex items-center gap-3">
                 <div className="w-12 h-12 bg-cyan-500/20 rounded-2xl flex items-center justify-center">
                    <User className="w-6 h-6 text-cyan-400" />
                 </div>
                 <div>
                    <h3 className="text-xl font-bold text-white">Atendimento Avulso</h3>
                    <p className="text-xs text-cyan-400 uppercase tracking-widest font-bold">Cliente de Balcão</p>
                 </div>
              </div>

              <form onSubmit={handleCreateWalkIn} className="space-y-4">
                 <div className="space-y-2">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Nome do Cliente</label>
                    <input
                      autoFocus
                      type="text"
                      required
                      placeholder="Ex: João da Silva"
                      value={walkInForm.customer_name}
                      onChange={(e) => setWalkInForm({...walkInForm, customer_name: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-500/50 transition-all"
                    />
                 </div>
                 <div className="space-y-2">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Telefone (Opcional)</label>
                    <input
                      type="text"
                      placeholder="Ex: (11) 99999-9999"
                      value={walkInForm.customer_phone}
                      onChange={(e) => setWalkInForm({...walkInForm, customer_phone: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-500/50 transition-all"
                    />
                 </div>
                 <div className="space-y-2">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Serviço</label>
                    <select
                      required
                      value={walkInForm.service_id}
                      onChange={(e) => setWalkInForm({...walkInForm, service_id: e.target.value})}
                      className="w-full bg-white/5 border border-[#262626] rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-500/50 transition-all appearance-none cursor-pointer"
                    >
                      <option value="" className="bg-secondary text-white">Selecione um serviço...</option>
                      {services.map(s => (
                        <option key={s.id} value={s.id} className="bg-[#121212] text-white">
                          {s.name} (R$ {parseFloat(s.price || 0).toFixed(2)})
                        </option>
                      ))}
                    </select>
                 </div>
                 <div className="space-y-2">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Barbeiro</label>
                    <select
                      value={walkInForm.professional_id}
                      onChange={(e) => setWalkInForm({...walkInForm, professional_id: e.target.value})}
                      className="w-full bg-white/5 border border-[#262626] rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-500/50 transition-all appearance-none cursor-pointer"
                    >
                      <option value="any" className="bg-[#121212] text-white">Tanto faz (Fila justa)</option>
                      {professionalsList.filter(p => p.active).map(p => (
                        <option key={p.id} value={p.id} className="bg-[#121212] text-white">
                          {p.name}
                        </option>
                      ))}
                    </select>
                 </div>

                 <div className="flex gap-3 pt-4">
                    <button
                      type="button"
                      onClick={() => setShowWalkInModal(false)}
                      className="flex-1 px-6 py-3 bg-white/5 text-white rounded-xl font-bold border border-white/5 hover:bg-white/10 transition-all"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={creatingWalkIn}
                      className="flex-1 px-6 py-3 bg-cyan-500 text-white rounded-xl font-bold shadow-lg shadow-cyan-500/20 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50"
                    >
                      {creatingWalkIn ? 'Salvando...' : 'Confirmar'}
                    </button>
                 </div>
              </form>
           </div>
        </div>
      )}
    </div>
  );
}
