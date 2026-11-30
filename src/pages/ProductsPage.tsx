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
  Package,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  createProduct,
  subscribeProducts,
  toggleProductActive,
  updateProduct,
  type ProductFormInput,
} from '../services/productsService';
import {
  formatCVE,
  PRODUCT_CATEGORIES,
  PRODUCT_UNITS,
  type Product,
  type ProductCategory,
  type ProductUnit,
} from '../types/domain';

type StatusFilter = 'todos' | 'ativos' | 'inativos';
type CategoryFilter = 'todas' | ProductCategory;

const EMPTY_FORM: ProductFormInput = {
  code: '',
  name: '',
  category: 'Pão Tradicional',
  unit: 'unidade',
  unitPrice: 15,
  erpRef: '',
  active: true,
};

export function ProductsPage() {
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('todas');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormInput>(EMPTY_FORM);
  const [priceInput, setPriceInput] = useState('15');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeProducts(
      user.uid,
      (list) => {
        setProducts(list);
        setLoading(false);
      },
      (err) => {
        setLoadError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [user]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter === 'ativos' && !p.active) return false;
      if (statusFilter === 'inativos' && p.active) return false;
      if (categoryFilter !== 'todas' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search, statusFilter, categoryFilter]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setPriceInput(String(EMPTY_FORM.unitPrice));
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setForm({
      code: product.code,
      name: product.name,
      category: product.category,
      unit: product.unit,
      unitPrice: product.unitPrice,
      erpRef: product.erpRef ?? '',
      active: product.active,
    });
    setPriceInput(String(product.unitPrice));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || saving) return;

    const code = form.code.trim().toUpperCase();
    const name = form.name.trim();
    const parsedPrice = Number(priceInput.replace(',', '.'));

    if (code.length < 2) {
      setFormError('O código do produto deve ter pelo menos 2 caracteres.');
      return;
    }
    if (name.length < 2) {
      setFormError('O nome do produto deve ter pelo menos 2 caracteres.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError('O preço unitário em CVE deve ser maior que zero.');
      return;
    }

    const duplicateCode = products.some(
      (p) => p.code.toUpperCase() === code && p.id !== editingProduct?.id
    );
    if (duplicateCode) {
      setFormError(`Já existe outro produto com o código "${code}".`);
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload: ProductFormInput = {
        ...form,
        code,
        name,
        unitPrice: parsedPrice,
      };
      if (editingProduct) {
        await updateProduct(editingProduct.id, payload);
      } else {
        await createProduct(user.uid, payload);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Não foi possível guardar o produto.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (product: Product) => {
    if (togglingId) return;
    setTogglingId(product.id);
    try {
      await toggleProductActive(product.id, !product.active);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao alterar estado do produto.');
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
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Produtos</h1>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[44px] px-4 py-2.5 bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Novo produto</span>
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
            placeholder="Pesquisar por código, nome ou categoria..."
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

          <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 rounded-xl" role="group" aria-label="Filtrar por categoria">
            <button
              type="button"
              onClick={() => setCategoryFilter('todas')}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                categoryFilter === 'todas'
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Todas
            </button>
            {PRODUCT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {cat}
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
          <p className="text-sm">A carregar produtos...</p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto">
            <Package className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-stone-900">Sem produtos para mostrar</h2>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            {products.length === 0
              ? 'Ainda não existem produtos registados. Pode criar um produto ou carregar os dados de demonstração em "Mais".'
              : 'Nenhum produto corresponde aos filtros selecionados.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProducts.map((product) => (
            <article
              key={product.id}
              className={`bg-white border rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                product.active ? 'border-stone-200' : 'border-stone-200 bg-stone-50/70 opacity-85'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-stone-500">
                      <span className="font-mono-tabular font-semibold text-stone-700">
                        {product.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{product.category}</span>
                    </div>
                    <h2 className="text-base font-semibold text-stone-900 mt-1">
                      {product.name}
                    </h2>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                      product.active ? 'text-emerald-700' : 'text-stone-500'
                    }`}
                  >
                    {product.active ? (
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

                <div className="flex items-baseline justify-between pt-1">
                  <span className="text-lg font-bold text-stone-900 font-mono-tabular">
                    {formatCVE(product.unitPrice)}
                  </span>
                  <span className="text-xs text-stone-500">
                    por {product.unit}
                    {product.erpRef ? ` · Ref: ${product.erpRef}` : ''}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => openEditModal(product)}
                  className="flex-1 min-h-[44px] px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Editar</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleActive(product)}
                  disabled={togglingId === product.id}
                  className={`flex-1 min-h-[44px] px-3 py-2 text-xs font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer border ${
                    product.active
                      ? 'border-stone-300 bg-white hover:bg-stone-50 text-stone-700'
                      : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {togglingId === product.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : product.active ? (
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

      {/* Modal Criar / Editar Produto */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
        >
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-stone-200 max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <h2 id="product-modal-title" className="text-lg font-bold text-stone-900">
                {editingProduct ? 'Editar produto' : 'Novo produto'}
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
                  <label htmlFor="product-code" className="block text-xs font-semibold text-stone-700 mb-1">
                    Código *
                  </label>
                  <input
                    id="product-code"
                    type="text"
                    required
                    maxLength={20}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="Ex: P14"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm font-mono-tabular uppercase focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                  />
                </div>

                <div>
                  <label htmlFor="product-category" className="block text-xs font-semibold text-stone-700 mb-1">
                    Categoria *
                  </label>
                  <select
                    id="product-category"
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as ProductCategory })
                    }
                    className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="product-name" className="block text-xs font-semibold text-stone-700 mb-1">
                  Nome do artigo *
                </label>
                <input
                  id="product-name"
                  type="text"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex: Papo-seco"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="product-unit" className="block text-xs font-semibold text-stone-700 mb-1">
                    Unidade *
                  </label>
                  <select
                    id="product-unit"
                    value={form.unit}
                    onChange={(e) =>
                      setForm({ ...form, unit: e.target.value as ProductUnit })
                    }
                    className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                  >
                    {PRODUCT_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="product-price" className="block text-xs font-semibold text-stone-700 mb-1">
                    Preço unitário (CVE) *
                  </label>
                  <input
                    id="product-price"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    required
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="product-erp" className="block text-xs font-semibold text-stone-700 mb-1">
                  Referência ERP (opcional)
                </label>
                <input
                  id="product-erp"
                  type="text"
                  maxLength={40}
                  value={form.erpRef}
                  onChange={(e) => setForm({ ...form, erpRef: e.target.value })}
                  placeholder="Ex: ART-001 (opcional)"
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
                    <span>Guardar produto</span>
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
