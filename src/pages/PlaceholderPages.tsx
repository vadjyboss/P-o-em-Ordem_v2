import React from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, ChefHat, FileText, Truck, ArrowRight } from 'lucide-react';

interface PlaceholderConfig {
  title: string;
  subtitle: string;
  stageLabel: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

function PlaceholderView({ config }: { config: PlaceholderConfig }) {
  const Icon = config.icon;
  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">{config.title}</h1>
        <p className="text-sm text-stone-600 mt-1">{config.subtitle}</p>
      </div>

      <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 max-w-2xl">
        <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200/60 text-amber-800 flex items-center justify-center mb-4">
          <Icon className="w-6 h-6" />
        </div>
        <p className="text-xs font-semibold text-amber-800 mb-1">{config.stageLabel}</p>
        <h2 className="text-lg font-semibold text-stone-900 mb-2">Módulo em preparação</h2>
        <p className="text-sm text-stone-600 leading-relaxed mb-6">{config.description}</p>

        <div className="flex flex-wrap gap-3">
          <Link
            to="/mais"
            className="min-h-[44px] px-4 py-2.5 bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2"
          >
            <span>Ir para Mais (Clientes e Produtos)</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

export function OrdersPlaceholderPage() {
  return (
    <PlaceholderView
      config={{
        title: 'Encomendas',
        subtitle: 'Registo diário de pedidos por cliente, data e turno',
        stageLabel: 'Previsto para a Etapa 2',
        description:
          'Aqui será possível criar encomendas, repetir o último pedido ou carregar as quantidades padrão configuradas para cada cliente.',
        icon: ClipboardList,
      }}
    />
  );
}

export function ProductionPlaceholderPage() {
  return (
    <PlaceholderView
      config={{
        title: 'Produção',
        subtitle: 'Consolidação de quantidades por artigo e categoria',
        stageLabel: 'Previsto para a Etapa 3',
        description:
          'Aqui será apresentado o mapa consolidado de fabrico por data, turno e rota, com vista limpa preparada para impressão.',
        icon: ChefHat,
      }}
    />
  );
}

export function GuidesPlaceholderPage() {
  return (
    <PlaceholderView
      config={{
        title: 'Guias de Remessa',
        subtitle: 'Emissão sequencial e impressão A4 de guias internas',
        stageLabel: 'Previsto para a Etapa 4',
        description:
          'Aqui serão emitidas as guias de remessa (GR-AAAA-NNNN) a partir das encomendas confirmadas, com visualização pronta a imprimir.',
        icon: FileText,
      }}
    />
  );
}

export function DeliveriesPlaceholderPage() {
  return (
    <PlaceholderView
      config={{
        title: 'Entregas',
        subtitle: 'Conferência no cliente e registo de assinatura no telemóvel',
        stageLabel: 'Previsto para a Etapa 5',
        description:
          'Aqui o estafeta poderá conferir as quantidades entregues, assinalar divergências, recolher o nome de quem recebe e guardar a assinatura.',
        icon: Truck,
      }}
    />
  );
}
