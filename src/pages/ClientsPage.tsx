import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Search,
  Pencil,
  CheckCircle2,
  PauseCircle,
  Loader2,
  AlertCircle,
  X,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  createClient,
  subscribeClients,
  toggleClientActive,
  updateClient,
  type ClientFormInput,
} from '../services/clientsService';
import { CLIENT_TYPES, type Client, type ClientType } from '../types/domain';

type StatusFilter = 'todos' | 'ativos' | 'inativos';
type TypeFilter = 'todos' | ClientType;

const EMPTY_FORM: ClientFormInput = {
  code: '',
  name: '',
  nif: '',
  contact: '',
  address: '',
  route: 'ROT-001',
  type: 'fixo',
  active: true,
};

export function ClientsPage() {
  const { user } = useAuth();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('todos');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [form, setForm] = useState<ClientFormInput>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeClients(
      user.uid,
      (list) => {
        setClients(list);
        setLoading(false);
      },
      (err) => {
        setLoadError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [user]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter === 'ativos' && !c.active) return false;
      if (statusFilter === 'inativos' && c.active) return false;
      if (typeFilter !== 'todos' && c.type !== typeFilter) return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.route.toLowerCase().includes(q) ||
        c.contact.toLowerCase().includes(q)
      );
    });
  }, [clients, search, statusFilter, typeFilter]);

  const openCreateModal = () => {
    setEditingClient(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (client: Client) => {
    setEditingClient(client);
    setForm({
      code: client.code,
      name: client.name,
      nif: client.nif ?? '',
      contact: client.contact,
      address: client.address,
      route: client.route,
      type: client.type,
      active: client.active,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || saving) return;

    const code = form.code.trim().toUpperCase();
    const name = form.name.trim();
    const contact = form.contact.trim();
    const address = form.address.trim();

    if (code.length < 2) {
      setFormError('O código do cliente deve ter pelo menos 2 caracteres.');
      return;
    }
    if (name.length < 2) {
      setFormError('O nome do cliente deve ter pelo menos 2 caracteres.');
      return;
    }
    if (contact.length < 3) {
      setFormError('Indique um contacto válido.');
      return;
    }
    if (address.length < 2) {
      setFormError('Indique a morada de entrega.');
      return;
    }

    const duplicateCode = clients.some(
      (c) => c.code.toUpperCase() === code && c.id !== editingClient?.id
    );
    if (duplicateCode) {
      setFormError(`Já existe outro cliente com o código "${code}".`);
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (editingClient) {
        await updateClient(editingClient.id, { ...form, code, name, contact, address });
      } else {
        await createClient(user.uid, { ...form, code, name, contact, address });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Não foi possível guardar o cliente.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (client: Client) => {
    if (togglingId) return;
    setTogglingId(client.id);
    try {
      await toggleClientActive(client.id, !client.active);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao alterar estado do cliente.');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <Link
            to="/mais"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-stone-900 mb-1.5 min-h-[36px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar a Mais</span>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Clientes</h1>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[44px] px-4 py-2.5 bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Novo cliente</span>
        </button>
      </div>

      {/* Pesquisa e Filtros */}
      <div className="bg-white border border-stone-200 rounded-2xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por código, nome, rota ou contacto..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-stone-50 border border-stone-200 rounded-xl text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-xl" role="group" aria-label="Filtrar por estado">
            {(
              [
                { value: 'todos', label: 'Todos' },
                { value: 'ativos', label: 'Ativos' },
                { value: 'inativos', label: 'Inativos' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === opt.value
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-xl" role="group" aria-label="Filtrar por tipo">
            {(
              [
                { value: 'todos', label: 'Todos os tipos' },
                { value: 'fixo', label: 'Fixo' },
                { value: 'ocasional', label: 'Ocasional' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTypeFilter(opt.value)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  typeFilter === opt.value
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Erro */}
      {loadError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="break-words">{loadError}</div>
        </div>
      )}

      {/* Carregamento / Vazio / Lista */}
      {loading ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-10 flex flex-col items-center justify-center text-stone-600">
          <Loader2 className="w-6 h-6 animate-spin text-amber-700 mb-2" />
          <p className="text-sm">A carregar clientes...</p>
        </div>
      ) : filteredClients.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto">
            <Users className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-stone-900">Sem clientes para mostrar</h2>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            {clients.length === 0
              ? 'Ainda não existem clientes registados. Pode criar um novo cliente ou carregar os dados de demonstração em "Mais".'
              : 'Nenhum cliente corresponde aos filtros selecionados.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredClients.map((client) => (
            <article
              key={client.id}
              className={`bg-white border rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                client.active ? 'border-stone-200' : 'border-stone-200 bg-stone-50/70 opacity-85'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-stone-500 font-mono-tabular">
                      <span className="font-semibold text-stone-700">{client.code}</span>
                      <span aria-hidden="true">·</span>
                      <span>{client.type === 'fixo' ? 'Fixo' : 'Ocasional'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{client.route || '—'}</span>
                    </div>
                    <h2 className="text-base font-semibold text-stone-900 mt-1">
                      {client.name}
                    </h2>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                      client.active ? 'text-emerald-700' : 'text-stone-500'
                    }`}
                  >
                    {client.active ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Ativo</span>
                      </>
                    ) : (
                      <>
                        <PauseCircle className="w-3.5 h-3.5" />
                        <span>Inativo</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="text-sm text-stone-600 space-y-0.5">
                  <p>{client.address}</p>
                  <p className="font-mono-tabular text-xs text-stone-500">
                    Tel: {client.contact}
                    {client.nif ? ` · NIF: ${client.nif}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => openEditModal(client)}
                  className="flex-1 min-h-[44px] px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Editar</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleActive(client)}
                  disabled={togglingId === client.id}
                  className={`flex-1 min-h-[44px] px-3 py-2 text-xs font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer border ${
                    client.active
                      ? 'border-stone-300 bg-white hover:bg-stone-50 text-stone-700'
                      : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {togglingId === client.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : client.active ? (
                    <>
                      <PauseCircle className="w-3.5 h-3.5" />
                      <span>Desativar</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Ativar</span>
                    </>
                  )}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Modal Criar / Editar Cliente */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="client-modal-title"
        >
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-stone-200 max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <h2 id="client-modal-title" className="text-lg font-bold text-stone-900">
                {editingClient ? 'Editar cliente' : 'Novo cliente'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-500 hover:text-stone-900 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="client-code" className="block text-xs font-semibold text-stone-700 mb-1">
                    Código *
                  </label>
                  <input
                    id="client-code"
                    type="text"
                    required
                    maxLength={20}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="Ex: C11"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm font-mono-tabular uppercase focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                  />
                </div>

                <div>
                  <label htmlFor="client-type" className="block text-xs font-semibold text-stone-700 mb-1">
                    Tipo *
                  </label>
                  <select
                    id="client-type"
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value as ClientType })}
                    className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                  >
                    {CLIENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t === 'fixo' ? 'Fixo' : 'Ocasional'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="client-name" className="block text-xs font-semibold text-stone-700 mb-1">
                  Nome *
                </label>
                <input
                  id="client-name"
                  type="text"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Nome do estabelecimento ou cliente"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="client-route" className="block text-xs font-semibold text-stone-700 mb-1">
                    Rota
                  </label>
                  <input
                    id="client-route"
                    type="text"
                    maxLength={40}
                    value={form.route}
                    onChange={(e) => setForm({ ...form, route: e.target.value })}
                    placeholder="Ex: ROT-001 ou —"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                  />
                </div>

                <div>
                  <label htmlFor="client-contact" className="block text-xs font-semibold text-stone-700 mb-1">
                    Contacto *
                  </label>
                  <input
                    id="client-contact"
                    type="text"
                    required
                    maxLength={60}
                    value={form.contact}
                    onChange={(e) => setForm({ ...form, contact: e.target.value })}
                    placeholder="Ex: 000 000 201"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="client-address" className="block text-xs font-semibold text-stone-700 mb-1">
                  Morada de entrega *
                </label>
                <input
                  id="client-address"
                  type="text"
                  required
                  maxLength={200}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Ex: Av. Marginal, nº 30"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                />
              </div>

              <div>
                <label htmlFor="client-nif" className="block text-xs font-semibold text-stone-700 mb-1">
                  NIF (opcional)
                </label>
                <input
                  id="client-nif"
                  type="text"
                  maxLength={20}
                  value={form.nif}
                  onChange={(e) => setForm({ ...form, nif: e.target.value })}
                  placeholder="9 dígitos (opcional)"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                />
              </div>

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 min-h-[44px] px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-h-[44px] px-4 py-2.5 bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>A guardar...</span>
                    </>
                  ) : (
                    <span>Guardar cliente</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
