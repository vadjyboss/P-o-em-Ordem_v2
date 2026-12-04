# Pão em Ordem — MVP de Gestão Operacional de Padaria e Distribuição

Aplicação web responsiva (*mobile-first*) construída para a gestão operacional de uma padaria/distribuidora de pão em Cabo Verde (projeto de formação com dados fictícios).

- **Fluxo operacional coberto**: `Encomenda → Produção → Guia de Remessa → Entrega e Conferência no Cliente`
- **Localização**: Português de Portugal (`pt-PT`) · Moeda `CVE` · Datas `dd/mm/aaaa` · Fuso horário `Atlantic/Cape_Verde`
- **Stack**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Firebase Authentication (Google) e Cloud Firestore (com cache persistente offline).

---

## 1. Arquitetura e Modelo de Dados

### 1.1 Arquitetura da Aplicação

A aplicação segue uma separação clara entre domínio puro, acesso a dados, interface e regras de segurança:

```text
src/
├── types/domain.ts               # Contratos TypeScript e formatadores (CVE, dd/mm/aaaa)
├── domain/                       # Lógica de negócio pura (sem dependências Firebase/UI)
│   ├── orders.ts                 # Máquina de estados, totais, atalhos padrão/última, filtros
│   ├── production.ts             # Agregação por categoria/artigo e subtotais
│   ├── deliveryNotes.ts          # Regras de emissão, código GR-AAAA-NNNN e dados do emitente
│   └── deliveries.ts             # Validação de conferência, divergências e limite 100 KB PNG
├── services/                     # Acesso ao Firestore (queries simples + transações)
│   ├── clientsService.ts
│   ├── productsService.ts
│   ├── ordersService.ts          # Inclui completeOrderDelivery (1 único updateDoc)
│   └── deliveryNotesService.ts   # Emissão atómica via runTransaction
├── lib/firebase.ts               # Auth, Firestore com persistentLocalCache e log de erros
├── data/seedData.ts              # Dados de demonstração (Anexo A) com carga idempotente
├── hooks/useNetworkSync.ts       # Estado de ligação: Sem ligação / A sincronizar / Sincronizado
├── contexts/AuthContext.tsx      # Sessão Google e proteção de rotas
├── components/                   # Layout, modais, impressão A4 e canvas de assinatura
└── pages/                        # Ecrãs principais (Encomendas, Produção, Guias, Entregas, Mais)
```

**Princípios arquiteturais**:
- **Modo individual (`ownerId`)**: cada utilizador autenticado com e-mail verificado (`GoogleAuthProvider`) gere os seus próprios registos (`ownerId == request.auth.uid`).
- **Regras Firestore minimalistas (`firestore.rules`)**: validam apenas autenticação, posse (`ownerId`), tipos básicos e limite de 40 itens por encomenda. Toda a lógica de transição de estados e validação reside em `src/domain/*.ts`.
- **Consultas sem índices compostos complexos**: as listas no Firestore filtram por `ownerId` (e `deliveryDate` ou `clientId` quando aplicável) e efetuam ordenação/filtragem adicional no cliente.
- **Resiliência offline**: `initializeFirestore` usa `persistentLocalCache` com `persistentMultipleTabManager` e a conferência do estafeta mantém rascunhos locais no `localStorage`.

---

### 1.2 Coleções e Campos no Cloud Firestore

Todos os documentos incluem `ownerId` (`string`), `createdAt` (`Timestamp`) e `updatedAt` (`Timestamp`).

#### 1) `clients`
| Campo | Tipo | Descrição |
| --- | --- | --- |
| `id` | `string` | ID do documento (ou `${uid}_C01` no seed) |
| `ownerId` | `string` | UID do utilizador proprietário |
| `code` | `string` | Código do cliente (ex: `C01`) |
| `name` | `string` | Nome comercial do cliente |
| `nif` | `string?` | NIF opcional (fictício) |
| `contact` | `string` | Telefone de contacto |
| `address` | `string` | Morada curta de entrega |
| `route` | `string` | Rota de distribuição (ex: `ROT-001`, `—`) |
| `type` | `'fixo' \| 'ocasional'` | Tipo de cliente |
| `active` | `boolean` | Estado ativo/inativo (sem eliminação física) |

#### 2) `products`
| Campo | Tipo | Descrição |
| --- | --- | --- |
| `id` | `string` | ID do documento |
| `ownerId` | `string` | UID do utilizador proprietário |
| `code` | `string` | Código do artigo (ex: `P01`) |
| `name` | `string` | Designação do produto |
| `category` | `ProductCategory` | `Pão Tradicional`, `Pão de Forma`, `Pão Especial` ou `Pastelaria` |
| `unit` | `'unidade' \| 'kg' \| 'tabuleiro'` | Unidade de venda |
| `unitPrice` | `number` | Preço unitário em `CVE` |
| `active` | `boolean` | Estado ativo/inativo (sem eliminação física) |
| `erpRef` | `string?` | Referência externa opcional |

#### 3) `standard_lines`
| Campo | Tipo | Descrição |
| --- | --- | --- |
| `id` | `string` | ID do documento |
| `ownerId` | `string` | UID do utilizador proprietário |
| `clientId` | `string` | Referência lógica a `clients.id` |
| `productId` | `string` | Referência lógica a `products.id` |
| `qty` | `number` | Quantidade habitual |
| `weekday` | `string` | `'0'` (domingo) a `'6'` (sábado) ou `'todos'` |

#### 4) `orders`
| Campo | Tipo | Descrição |
| --- | --- | --- |
| `id` | `string` | ID do documento |
| `ownerId` | `string` | UID do utilizador proprietário |
| `code` | `string` | Código diário sequencial `ENC-AAMMDD-NN` |
| `clientId` | `string` | Referência a `clients.id` |
| `clientName` | `string` | Cópia do nome do cliente para listagem rápida |
| `route` | `string` | Rota do cliente no momento da encomenda |
| `deliveryDate` | `string` | Data de entrega no formato ISO `aaaa-mm-dd` |
| `shift` | `'manha' \| 'tarde'` | Turno de produção/entrega |
| `status` | `OrderStatus` | `rascunho \| confirmada \| em_distribuicao \| entregue` |
| `items` | `OrderItem[]` | Array embebido (máx. 40 linhas) |
| `total` | `number` | Soma de `qty * unitPrice` em `CVE` |
| `notes` | `string` | Observações internas opcionais |
| `hasDivergence` | `boolean` | `true` se algum item tiver `deliveredQty != qty` |
| `receivedBy` | `string` | Nome de quem recebeu a entrega |
| `receivedAt` | `string` | Data/hora ISO da conclusão da entrega |
| `signature` | `string?` | Assinatura opcional em PNG Base64 (máx. 100 KB) |

Estrutura de cada elemento em `orders.items[]` e `delivery_notes.items[]`:
- `productId`, `productName`, `category`, `unit`, `unitPrice`, `qty`, `deliveredQty` (`number | null`), `divergenceNote` (`string`).

#### 5) `delivery_notes`
Documento criado com ID determinístico `${uid}_${orderId}` para impedir duplicação concorrente.

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `id` | `string` | `${uid}_${orderId}` |
| `ownerId` | `string` | UID do utilizador proprietário |
| `code` | `string` | Código sequencial `GR-AAAA-NNNN` |
| `orderId` | `string` | Referência a `orders.id` |
| `orderCode` | `string` | Código da encomenda associada |
| `clientSnapshot` | `object` | Cópia imutável (`id`, `code`, `name`, `nif`, `contact`, `address`, `route`) |
| `items` | `OrderItem[]` | Cópia das linhas no momento da emissão |
| `issuedAt` | `string` | Data/hora ISO de emissão |
| `issuedBy` | `string` | Nome/e-mail do operador |
| `motive` | `string` | `"Transporte de mercadoria — documento interno de demonstração, sem valor fiscal"` |
| `status` | `'emitida' \| 'anulada'` | Estado da guia |

#### 6) `counters`
Documento por utilizador (`counters/${uid}`) usado dentro de `runTransaction` para garantir numeração contínua e atómica:
- `ownerId` (`string`), `guiaSeq` (`number`).

---

### 1.3 Equivalência com o Modelo Relacional

Embora o Firestore seja orientado a documentos, o modelo implementado mapeia diretamente para as entidades relacionais clássicas do domínio:

| Entidade Relacional | Representação no Firestore | Justificação Arquitetural |
| --- | --- | --- |
| **Clientes** | Coleção `clients` | Entidade mestre independente com ciclo de vida próprio (ativar/desativar). |
| **Categorias** | Enum/constante `PRODUCT_CATEGORIES` + campo `category` em `products` e `OrderItem` | Lista fixa de 4 categorias de padaria; evita joins extra em produção e listagens. |
| **Produtos** | Coleção `products` | Catálogo mestre com preço em `CVE` e referência para `standard_lines` e `orders`. |
| **Encomendas** | Coleção `orders` (+ `standard_lines` para pedidos habituais) | Cabeçalho da encomenda (`clientId`, `deliveryDate`, `shift`, `status`, `total`). |
| **ItensEncomenda** | Array embebido `orders.items[]` (máx. 40 linhas) | Relação `1:N` forte. Embeber no documento da encomenda permite leitura em 1 pedido, atualizações atómicas e agregação rápida em Produção sem subcoleções. Inclui *snapshot* de preço/nome para preservar o histórico se o catálogo mudar. |
| **GuiasRemessa** | Coleção `delivery_notes` + `counters` | Relação `1:1` com a encomenda (`orderId`). Armazena `clientSnapshot` e cópia de `items` para imutabilidade do documento impresso. `counters` substitui uma `SEQUENCE` SQL. |
| **ConferenciaEntrega** | Campos integrados em `orders` (`receivedBy`, `receivedAt`, `hasDivergence`, `signature`) e nos elementos de `orders.items[]` (`deliveredQty`, `divergenceNote`) | Relação `1:1` com a entrega da encomenda. Integrar na própria encomenda permite concluir a entrega offline/online com **um único `updateDoc` atómico**, evitando inconsistências entre documentos. |

---

## 2. Estrutura de Navegação e Wireframes Textuais

### 2.1 Mapa de Rotas e Navegação Global

- `/login` — Autenticação com Google (pública; redireciona para `/encomendas` após login).
- `/encomendas` — Gestão de encomendas (**Separador 1**).
- `/producao` — Mapa consolidado de produção (**Separador 2**).
- `/guias` — Lista e reimpressão A4 de guias de remessa (**Separador 3**).
- `/entregas` — Ecrã do estafeta e conferência no cliente (**Separador 4**).
- `/mais` — Catálogos e dados de demonstração (**Separador 5**).
  - `/mais/clientes` — CRUD de Clientes (sem apagar).
  - `/mais/produtos` — CRUD de Produtos (sem apagar).

**Layout base (`AppLayout`)**:
- **Mobile (`< md`)**: barra superior compacta (marca + indicador de sincronização + botão `Sair`) e navegação fixa inferior com 5 separadores (`Encomendas`, `Produção`, `Guias`, `Entregas`, `Mais`).
- **Desktop (`>= md`)**: barra superior horizontal com os 5 separadores, indicador de sincronização (`Sem ligação` / `A sincronizar` / `Sincronizado`), e-mail do utilizador e `Sair`.
- **Impressão (`@media print`)**: barras de navegação e filtros ocultam-se automaticamente (`print:hidden`).

---

### 2.2 Wireframes Textuais por Ecrã

#### Ecrã 1 — Login (`/login`)
```text
+--------------------------------------------------+
|                  Pão em Ordem                    |
|     Gestão operacional de padaria e entregas     |
|                                                  |
|   Fluxo completo: Encomendas -> Produção ->      |
|   Guias de Remessa -> Conferência no Cliente     |
|                                                  |
|        [   Entrar com conta Google   ]           |
|                                                  |
|   Dados guardados por conta (Cabo Verde · CVE)   |
+--------------------------------------------------+
```

#### Ecrã 2 — Encomendas (`/encomendas` + Modal de Formulário)
```text
+---------------------------------------------------------------+
| Pão em Ordem   [Encomendas] Produção Guias Entregas Mais  Sair|
+---------------------------------------------------------------+
| Encomendas                               [ + Nova encomenda ] |
| Pedidos para 30/11/2026                                       |
|                                                               |
| [Data: 2026-11-30] [Hoje] [Amanhã]   [Cliente: Todos v]       |
| Turno: [Todos | Manhã | Tarde]   Estado: [Todos | Rasc. | ...]|
+---------------------------------------------------------------+
| +--------------------------+   +----------------------------+ |
| | ENC-261130-01 · Manhã    |   | ENC-261130-02 · Manhã      | |
| | Posto Fragatas (Confirm.)|   | Café Brisa do Mar (Em dist)| |
| | 120× Carcaça · 40× Hamb. |   | 20× Pão de Leite           | |
| |               2.520 CVE  |   | Guia GR-2026-0001  400 CVE | |
| | [Emitir guia]  [Editar]  |   | [Ver guia]  [Ver detalhes] | |
| +--------------------------+   +----------------------------+ |
+---------------------------------------------------------------+

Modal Nova/Editar Encomenda:
+---------------------------------------------------------------+
| Nova encomenda                                           [X]  |
| Cliente: [C01 — Posto Fragatas v]                             |
| Data: [2026-11-30]      Turno: [ Manhã | Tarde ]              |
| [ Repetir última encomenda ]  [ Carregar encomenda padrão ]   |
| Adicionar artigo: [P01 — Carcaça v]  Qtd: [ 1 ] [+ Adicionar] |
| ------------------------------------------------------------- |
| Carcaça          [-] [120] [+]   1.800 CVE            [Lixo]  |
| Hambúrguer       [-] [ 40] [+]     720 CVE            [Lixo]  |
| ------------------------------------------------------------- |
| Total: 2.520 CVE                                              |
| [ Cancelar ]   [ Guardar rascunho ]   [ Confirmar encomenda ] |
+---------------------------------------------------------------+
```

#### Ecrã 3 — Produção (`/producao`)
```text
+---------------------------------------------------------------+
| Produção                         [ Imprimir / Guardar PDF ]   |
| Data*: [30/11/2026] [Hoje][Amanhã] Turno*: [Manhã|Tarde] Rota:|
+---------------------------------------------------------------+
| [Encomendas: 3] [Artigos: 5] [Qtd. Global: 320] [5.100 CVE]   |
+---------------------------------------------------------------+
| Pão Tradicional                                   2 artigo(s) |
| Artigo                    | Encom. | Qtd. Total |       Valor |
| Carcaça (unidade)         |      3 |        220 |   3.300 CVE |
| Pãozinha (unidade)        |      1 |         30 |     450 CVE |
| Subtotal Pão Tradicional  |        |        250 |   3.750 CVE |
+---------------------------------------------------------------+
| Total Global de Produção: 320 un. · 5.100 CVE                 |
+---------------------------------------------------------------+
```

#### Ecrã 4 — Guias de Remessa (`/guias` + Modal de Impressão A4)
```text
+---------------------------------------------------------------+
| Guias de Remessa                                              |
| [ Pesquisar por número (GR-...), encomenda ou cliente... ]    |
+---------------------------------------------------------------+
| GR-2026-0001 · ENC-261130-01 · ROT-002            [Emitida]   |
| Posto Fragatas                                                |
| Emitida em 30/11/2026 07:15 · por Operador                    |
| 2 artigo(s) · 160 un.                               2.520 CVE |
| [                   Ver / Imprimir A4                       ] |
+---------------------------------------------------------------+

Folha A4 (DeliveryNotePrintModal):
+---------------------------------------------------------------+
| Padaria Pão em Ordem, Lda.         GUIA DE REMESSA            |
| NIF: 000 000 100                   Nº GR-2026-0001            |
|                                    Encomenda: ENC-261130-01   |
| Cliente: Posto Fragatas (C01) · Rota ROT-002                  |
| Motivo: Transporte de mercadoria — doc. interno s/ valor fisc.|
| Tabela de artigos (Qtd., Unidade, Preço, Subtotal, Conferência)|
| Assinatura Emitente: __________  Recebido por: ______________ |
+---------------------------------------------------------------+
```

#### Ecrã 5 — Entregas / Estafeta (`/entregas` + Modal de Conferência)
```text
+---------------------------------------------------------------+
| Entregas · Conferência no cliente · Hoje, 30/11/2026          |
| Rota (opcional): [Todas as rotas v]   [Por entregar(2)|Entr.] |
+---------------------------------------------------------------+
| ENC-261130-01 · Manhã · ROT-002             [Em distribuição] |
| Posto Fragatas · 2 artigo(s) · 160 un. · 2.520 CVE            |
| [                    Conferir entrega                       ] |
+---------------------------------------------------------------+

Modal Conferência no Cliente:
+---------------------------------------------------------------+
| ENC-261130-01 · Posto Fragatas                           [X]  |
| Carcaça (Encomendado: 120)            [-] [120] [+]           |
| Hambúrguer (Encomendado: 40)          [-] [ 35] [+]  (VERMELHO|
|   ! Divergência detetada: pedido 40, entregue 35              |
|   Motivo*: [ Quebra no transporte                          ]  |
| Recebido por* (mín. 2 car.): [ João Silva                  ]  |
| Assinatura do cliente (opcional): [ Canvas touch/rato ] [Limp]|
| [ Voltar ]   [       Concluir entrega com divergência       ] |
+---------------------------------------------------------------+
```

#### Ecrã 6 — Mais, Clientes e Produtos (`/mais`, `/mais/clientes`, `/mais/produtos`)
```text
+---------------------------------------------------------------+
| Mais                                                          |
| [ Clientes -> Gerir fixos, ocasionais, rotas e contactos ]    |
| [ Produtos -> Gerir catálogo de pão, pastelaria e preços ]    |
|                                                               |
| Dados de demonstração                                         |
| [ Carregar dados de demonstração ] (idempotente por C01)      |
+---------------------------------------------------------------+
```
- **`/mais/clientes`**: pesquisa por nome/código/rota, filtro `Todos/Fixos/Ocasionais`, formulário de criação/edição e botão `Ativar/Desativar` (sem apagar).
- **`/mais/produtos`**: pesquisa por nome/código, filtro por categoria, formulário de criação/edição com preço em `CVE` e botão `Ativar/Desativar` (sem apagar).

---

## 3. Regras de Negócio e Máquina de Estados da Encomenda

### 3.1 Máquina de Estados (`OrderStatus`)

```text
  [rascunho] ──(Confirmar / >=1 item)──> [confirmada]
                                               │
                         (Emitir guia: runTransaction atómica)
                                               ▼
                                       [em_distribuicao]
                                               │
                         (Concluir entrega: 1 updateDoc atómico)
                                               ▼
                                          [entregue]
```

| Estado Atual | Próximo Estado Permitido | Ação / Gatilho | Edição de Quantidades |
| --- | --- | --- | --- |
| `rascunho` | `confirmada` | Botão **Confirmar** (exige >= 1 artigo com `qty > 0`) | Totalmente editável (cliente, data, turno, itens, notas) |
| `confirmada` | `em_distribuicao` | Botão **Emitir guia** (cria documento em `delivery_notes`) | Apenas quantidades/itens/notas, **desde que não exista guia associada** |
| `em_distribuicao` | `entregue` | Botão **Concluir entrega** no ecrã do estafeta | Bloqueada em Encomendas; conferência no ecrã **Entregas** |
| `entregue` | *(estado terminal)* | — | Bloqueada (só leitura em todos os ecrãs) |

### 3.2 Regras de Negócio Principais

1. **Encomendas (`src/domain/orders.ts`)**:
   - Cada encomenda tem entre **1 e 40 linhas**, com quantidades estritamente maiores que zero (`qty > 0`).
   - Cálculo financeiro: `subtotal = round2(qty * unitPrice)` e `total = round2(sum(subtotals))` em `CVE`.
   - **Carregar encomenda padrão**: lê `standard_lines` do cliente e aplica regras cujo `weekday` corresponda ao dia da semana da `deliveryDate` (`0..6`), com precedência sobre regras genéricas `'todos'`; ignora produtos inativos.
   - **Repetir última encomenda**: procura a encomenda mais recente do cliente (excluindo a atual em edição) e atualiza preços/nomes a partir dos produtos ativos.
2. **Produção (`src/domain/production.ts`)**:
   - Vista apenas de leitura.
   - Filtros obrigatórios: **Data** e **Turno** (`manha` ou `tarde`). Filtro opcional: **Rota**.
   - Soma apenas encomendas nos estados `confirmada`, `em_distribuicao` e `entregue` (encomendas em `rascunho` são excluídas).
   - Agrupa por categoria (`PRODUCT_CATEGORIES`), ordena alfabeticamente e apresenta subtotais por categoria e total global.
3. **Guias de Remessa (`src/domain/deliveryNotes.ts`, `src/services/deliveryNotesService.ts`)**:
   - Ação **Emitir guia** disponível apenas para encomendas `confirmada` sem guia ativa.
   - Executa `runTransaction` atómica que: (a) lê/incrementa `counters/${uid}.guiaSeq`, (b) cria `delivery_notes/${uid}_${orderId}` com código `GR-AAAA-NNNN`, `clientSnapshot` e cópia de `items`, e (c) atualiza `orders/${orderId}.status = 'em_distribuicao'`.
   - Impressão em layout A4 limpo com aviso legal de documento interno sem valor fiscal.
4. **Entrega e Conferência (`src/domain/deliveries.ts`, `src/services/ordersService.ts`)**:
   - Lista apenas encomendas `em_distribuicao` da data atual (`Atlantic/Cape_Verde`), com separador adicional de só leitura para `entregue`.
   - `deliveredQty` inicia igual a `qty`. Se `deliveredQty !== qty`, a linha é destacada a vermelho (ícone + texto) e `divergenceNote` torna-se obrigatória (mín. 2 caracteres).
   - **Recebido por** é obrigatório (mín. 2 caracteres). A assinatura em canvas é opcional, exportada em PNG Base64 e reescalada automaticamente para respeitar o limite máximo de **100 KB**.
   - **Gravação atómica**: um único `updateDoc` atualiza `items`, `status: 'entregue'`, `hasDivergence`, `receivedBy`, `receivedAt`, `signature` e `updatedAt`.
   - Rascunhos da conferência em curso são guardados no `localStorage` e removidos após conclusão.
5. **Segurança Firestore (`firestore.rules`)**:
   - Acesso permitido apenas com `request.auth != null && request.auth.token.email_verified == true && ownerId == request.auth.uid`.
   - Sem `get()`/`exists()` entre coleções nem `diff().affectedKeys().hasOnly()` nas regras.

---

## 4. Checklist de Testes Manuais de Ponta a Ponta (E2E)

1. **Autenticação e Dados Base (Etapa 1)**:
   - Aceder à aplicação, fazer login com Google e confirmar redirecionamento para `/encomendas`.
   - Abrir **Mais**, clicar em **Carregar dados de demonstração** e confirmar a criação de 10 clientes (`C01`–`C10`), 13 produtos (`P01`–`P13`) e 10 linhas padrão. Clicar novamente e confirmar que não duplica registos.
   - Em **Mais → Clientes** e **Mais → Produtos**, editar um registo e alternar o estado Ativo/Inativo, verificando que não existe botão de apagar.
2. **Gestão de Encomendas (Etapa 2)**:
   - Criar uma encomenda para `Café Brisa do Mar` para a data de hoje (`Manhã`), guardar como rascunho e depois confirmar (`Confirmar`).
   - Criar nova encomenda para o mesmo cliente e testar **Repetir última encomenda**.
   - Criar encomenda para `Posto Fragatas` (`C01`) e `Meu Super` (`C02`) usando **Carregar encomenda padrão** e confirmá-las.
   - Numa encomenda `Confirmada` (ainda sem guia), abrir **Editar quantidades**, alterar uma quantidade e verificar a atualização do total em `CVE`.
3. **Mapa de Produção (Etapa 3)**:
   - Abrir **Produção** para a mesma data e turno (`Manhã`) das 3 encomendas confirmadas e verificar que a soma por artigo e o total global coincidem exatamente com as encomendas.
   - Filtrar por uma rota específica (ex: `ROT-002`) e confirmar o recálculo imediato dos totais.
   - Clicar em **Imprimir / Guardar PDF** e confirmar na pré-visualização que menus, botões e filtros ficam ocultos.
4. **Emissão de Guias de Remessa (Etapa 4)**:
   - Em **Encomendas**, clicar em **Emitir guia** numa encomenda `Confirmada`.
   - Verificar que abre a guia `GR-AAAA-0001` em layout A4 (com emitente, cliente, artigos, motivo interno e espaços de assinatura) e que a encomenda passou a `Em distribuição`.
   - Emitir guia para uma segunda encomenda e confirmar a numeração sequencial `GR-AAAA-0002`.
   - Tentar editar quantidades ou emitir uma segunda guia para a mesma encomenda e confirmar que a interface impede ambas as ações.
   - Abrir o separador **Guias**, pesquisar pelo número da guia ou cliente e reabrir a vista de impressão A4.
5. **Ecrã do Estafeta e Conferência Sem/Com Divergência (Etapa 5)**:
   - Abrir **Entregas**, confirmar que as encomendas `Em distribuição` de hoje aparecem em `Por entregar` e testar o filtro por **Rota**.
   - Concluir a primeira entrega mantendo as quantidades originais, preenchendo **Recebido por** e desenhando uma assinatura no canvas; confirmar que passa para `Entregues`.
   - Na segunda entrega, alterar `deliveredQty` de um artigo (botões `+`/`−` ou teclado numérico), verificar o destaque a vermelho e tentar concluir sem preencher o motivo (deve bloquear). Preencher o motivo da divergência e **Recebido por** e concluir.
   - Recarregar a página (`F5`) e verificar que ambas as entregas permanecem em `Entregues` (em **Entregas**) e em **Encomendas** com estado `Entregue` / `Entregue c/ divergência`, em modo só leitura com todos os dados e assinatura preservados.
6. **Recuperação Local e Resiliência Offline (Etapa 5)**:
   - Emitir guia para uma nova encomenda de hoje, abrir **Conferir entrega**, alterar uma quantidade e fechar a modal sem concluir; reabrir e confirmar a recuperação do rascunho local (`localStorage`).
   - Com a modal aberta, ativar o modo `Offline` nas DevTools do navegador (verificar `Sem ligação` no cabeçalho), concluir a entrega e confirmar a mensagem de gravação local.
    - Voltar a ligar a rede (`Online`), aguardar o estado `Sincronizado`, recarregar a página e confirmar a gravação no Firestore sem erros de permissão na consola.

### 4.1 Testes Automatizados da Lógica de Domínio (Vitest)

Parte crítica da checklist E2E acima está coberta por testes unitários automatizados sobre as regras de negócio puras (`src/domain/__tests__/*.test.ts`), executáveis sem necessidade de emulador ou ligação à rede:

```bash
npm test          # Executa toda a suite uma vez (vitest run)
npm run test:watch # Modo contínuo durante o desenvolvimento
```

| Ficheiro de Teste | Cenários E2E Cobertos |
| --- | --- |
| `src/domain/__tests__/orders.test.ts` | Cálculo de subtotais/totais em `CVE`, validação de 1–40 linhas, máquina de estados (`rascunho → confirmada → em_distribuicao → entregue`), bloqueio de edição após guia, atalhos *Repetir última encomenda* e *Carregar encomenda padrão* (precedência por dia da semana), filtros e geração de código `ENC-AAMMDD-NN`. |
| `src/domain/__tests__/production.test.ts` | Agregação de múltiplas encomendas confirmadas por categoria e produto, exclusão automática de `rascunho`, separação por turno e recálculo ao filtrar por rota. |
| `src/domain/__tests__/deliveryNotes.test.ts` | Numeração sequencial `GR-AAAA-NNNN`, bloqueio de emissão duplicada e validação do estado `confirmada` + aviso legal interno. |
| `src/domain/__tests__/deliveries.test.ts` | Inicialização de `deliveredQty`, deteção de divergências, obrigatoriedade de `divergenceNote` e `receivedBy`, validação de quantidades negativas e limite de **100 KB** na assinatura PNG. |

---

## 5. Limitações Conhecidas e Próximos Passos (Fora do Âmbito do MVP)

### Limitações Conhecidas do MVP
- **Dados fictícios de demonstração**: catálogo, clientes, NIFs e moradas servem apenas para formação e validação operacional.
- **Modo individual (`ownerId`)**: os dados pertencem exclusivamente à conta Google autenticada, sem partilha em tempo real entre vários utilizadores (ex: padeiro, escritório e estafeta com contas distintas).
- **Documentos sem valor fiscal**: as guias de remessa são documentos internos de demonstração e não substituem guias de transporte certificadas nem faturas eletrónicas.
- **Sem gestão de anulação de guias na UI**: embora o tipo `anulada` exista no modelo de dados, o MVP não expõe fluxos de anulação/reemissão.
- **Capacidade offline condicionada ao carregamento prévio**: o trabalho offline requer que os dados do dia tenham sido carregados previamente na sessão com ligação ativa e está sujeito aos limites de armazenamento local do navegador.

### Próximos Passos Sugeridos (Pós-MVP)
1. **Multi-utilizador e controlo de acessos (RBAC)**: organização por empresa (`tenantId`) com perfis dedicados (*Atendimento/Escritório*, *Produção*, *Estafeta*, *Administrador*).
2. **Faturação e integração fiscal/ERP**: emissão de faturas/recibos a partir das quantidades efetivamente entregues (com tratamento de divergências/devoluções) e exportação para ERP ou Excel/CSV.
3. **Gestão de stock e matérias-primas**: cálculo automático de farinha/ingredientes a partir do mapa de produção e controlo de lotes.
4. **Controlo financeiro e conta corrente**: registo de pagamentos na entrega, créditos por devolução e fecho de caixa por rota/estafeta.
5. **Impressão térmica portátil (ESC/POS / Bluetooth)** e suporte PWA completo para instalação nos telemóveis dos estafetas.

---

## 6. Equipa e Licença

### Licença
Este projeto é distribuído sob a licença **MIT** (ver ficheiro [`LICENSE`](./LICENSE) na raiz do repositório).

### Equipa
> **Nota sobre o histórico de commits**: todos os commits deste repositório foram submetidos através de uma única conta de integração/submissão (`fradersonhenriqueslima@gmail.com`). O desenvolvimento foi, contudo, organizado com divisão clara de responsabilidades entre os membros da equipa:

| Membro | Papel Principal | Contributos Concretos no Projeto |
| --- | --- | --- |
| **Fraderson Henriques Lima** | Arquitetura Full-Stack, Firebase & Domínio | Estrutura base React/TypeScript, modelo de dados Firestore, transações atómicas (`runTransaction` / `updateDoc`), regras de segurança (`firestore.rules`) e suíte de lógica de domínio (`src/domain/`). |
| **[Nome do Membro 2]** | Gestão de Encomendas & Catálogos | Ecrãs e fluxos de Encomendas, Clientes e Produtos, atalhos de encomenda padrão/repetição e dados de demonstração (`seedData.ts`). |
| **[Nome do Membro 3]** | Produção, Impressão A4 & Entregas Offline | Painel de Produção, layout de impressão A4 das Guias de Remessa, ecrã do estafeta com canvas de assinatura e persistência local offline (`localStorage` + cache Firestore). |
| **[Nome do Membro 4]** | QA, Testes, Modelo de Negócio & Pitch | Validação E2E de ponta a ponta, testes automatizados com Vitest, estruturação do Business Model Canvas para o mercado cabo-verdiano e preparação do pitch. |

*(Atualizar os nomes entre parênteses retos com os nomes completos dos colegas antes da entrega final ao júri.)*

---

## 7. Configuração e Segurança Firebase (`firebase-applet-config.json`)

O ficheiro `firebase-applet-config.json` encontra-se versionado no repositório porque a `apiKey` do Firebase Web SDK **não é uma credencial secreta privada** — é um identificador público do projeto usado pelo navegador para comunicar com os serviços Firebase. A proteção efetiva dos dados é garantida pela autenticação Google (`email_verified == true`) e pelas regras de segurança em `firestore.rules`.

Para endurecer o projeto antes de avançar para ambiente com clientes reais, devem ser aplicadas **duas camadas adicionais** na consola Google Cloud / Firebase:

1. **Restrição da Chave API Web (Google Cloud Console → APIs & Services → Credentials)**:
   - **Restrições de aplicação (HTTP referrers)**: limitar a `apiKey` exclusivamente aos domínios autorizados da aplicação:
     - `https://ais-dev-gyjswe4dy2yt44qadh2cbt-683289732667.europe-west3.run.app/*`
     - `https://ais-pre-gyjswe4dy2yt44qadh2cbt-683289732667.europe-west3.run.app/*`
     - `http://localhost:3000/*` *(apenas durante desenvolvimento local)*
     - Domínio final de produção (ex.: `https://app.paoemordem.cv/*`)
   - **Restrições de API**: restringir a chave apenas às APIs estritamente usadas (`Identity Toolkit API`, `Token Service API`, `Cloud Firestore API` e `Firebase App Check API`).

2. **Ativação do Firebase App Check (Firebase Console → App Check)**:
   - Registar a aplicação web com **reCAPTCHA v3** (ou reCAPTCHA Enterprise) e ativar a imposição (*Enforce*) para **Cloud Firestore** e **Firebase Authentication**.
   - Configurar a chave pública do site na variável de ambiente `VITE_FIREBASE_APPCHECK_SITE_KEY` (documentada em `.env.example`) ou no campo `recaptchaSiteKey` de `firebase-applet-config.json`.
   - O ficheiro `src/lib/firebase.ts` já está preparado para inicializar `initializeAppCheck` automaticamente assim que a chave estiver definida, sem interromper o funcionamento em pré-visualização enquanto não for configurada.

---

## 8. Modelo de Negócio (Business Model Canvas)

### Quem Paga, Preços, Custos e Alternativas

- **Quem paga (Clientes B2B)**:
  1. **Padarias artesanais e semi-industriais** em Cabo Verde (centros urbanos e ilhas como São Vicente, Santiago, Sal e Santo Antão) que fornecem diariamente mercearias, cafés, minimercados, hotéis e cantinas.
  2. **Distribuidoras independentes de pão e pastelaria** que recolhem produção de terceiros e gerem múltiplas rotas e estafetas.
- **Estrutura de Preços (Subscrição SaaS mensal em CVE)**:
  - **Piloto / Arranque (30 dias)**: **0 CVE** (validação assistida com catálogo e rotas reais).
  - **Plano Padaria Base**: **3.500 CVE / mês** — até 2 utilizadores e 2 rotas diárias (encomendas, mapa de produção, guias e conferência no cliente).
  - **Plano Distribuição / Multi-Rota**: **7.500 CVE / mês** — até 8 utilizadores (escritório, padeiro, estafetas), rotas ilimitadas, histórico de divergências e exportação para contabilidade.
  - **Plano Rede / Multi-Padaria**: **15.000+ CVE / mês** (sob consulta) — várias unidades produtivas, integração ERP/faturação certificada e suporte prioritário.
  - **Taxa opcional de implementação/formação presencial**: **5.000 CVE** (pagamento único para carregamento de catálogo, rotas e formação da equipa na madrugada/entrega).
- **Estrutura de Custos (Estimativa para operação inicial)**:
  - **Infraestrutura Cloud (Firebase Blaze)**: ~0 a 2.500 CVE/mês para os primeiros 10–15 clientes (custo marginal muito baixo por padaria graças ao modelo *serverless* e cache local).
  - **Suporte e Onboarding no Terreno**: deslocações locais, formação de padeiros/estafetas e acompanhamento via WhatsApp/telefone.
  - **Desenvolvimento e Manutenção**: evolução para multi-utilizador (RBAC), faturação certificada e impressoras térmicas Bluetooth.
  - **Comercial e Administrativo**: demonstrações presenciais, material impresso e encargos fiscais/legais.
- **Alternativas Atuais (Concorrência) e Vantagem Competitiva**:
  - **Cadernos de papel + WhatsApp**: baratos, mas geram erros de soma na produção da madrugada, perda de histórico de pedidos habituais e zero prova fiável de divergências na entrega.
  - **Folhas de cálculo (Excel / Google Sheets)**: funcionam no escritório, mas são difíceis de usar no telemóvel do estafeta em rota e falham sem rede.
  - **ERPs comerciais genéricos**: exigem licenças caras (20.000–60.000+ CVE/mês ou investimento inicial elevado), PC fixo e formação complexa, sem foco no fluxo rápido *Encomenda padrão → Mapa de Produção por turno → Conferência em rota offline*.
  - **Diferencial do Pão em Ordem**: desenhado especificamente para a realidade cabo-verdiana (`CVE`, `dd/mm/aaaa`, rotas locais, funcionamento offline em zonas com cobertura fraca e curva de aprendizagem de minutos).

### Business Model Canvas

| Bloco | Descrição |
| --- | --- |
| **1. Segmentos de Clientes** | Padarias de média/pequena dimensão com vendas B2B a retalhistas; distribuidoras de pão por rota fixa/ocasional; cooperativas de panificação em Cabo Verde. |
| **2. Proposta de Valor** | Controlo total do ciclo diário (*Encomenda → Produção → Guia → Entrega*) num único ecrã simples, reduzindo sobras/faltas na fornada da madrugada, eliminando papéis perdidos na rota e registando divergências com assinatura mesmo offline. |
| **3. Canais** | Visitas diretas às padarias (Mindelo e Praia), demonstrações ao vivo em telemóvel, parcerias com associações empresariais/incubadoras e recomendação boca-a-boca entre clientes retalhistas. |
| **4. Relação com Clientes** | Arranque assistido (*onboarding* presencial de 1 dia), suporte próximo via WhatsApp, evoluções guiadas pelo feedback real da padaria-piloto. |
| **5. Fontes de Receita** | Subscrição mensal recorrente (3.500 a 15.000+ CVE/mês por padaria/distribuidora) + pacote opcional de implementação/formação inicial (5.000 CVE). |
| **6. Recursos-Chave** | Plataforma web *mobile-first* com suporte offline (React + Firebase), domínio de regras de negócio testado, equipa técnica local e dados reais de operação em padaria. |
| **7. Atividades-Chave** | Desenvolvimento de produto (RBAC e faturação pós-MVP), execução de pilotos no terreno, suporte operacional e melhoria contínua de usabilidade para estafetas. |
| **8. Parcerias-Chave** | Padaria-piloto fundadora, fornecedores de farinha/equipamentos de panificação, câmaras de comércio/programas de empreendedorismo e contabilistas/fornecedores de software fiscal certificado em Cabo Verde. |
| **9. Estrutura de Custos** | Alojamento cloud Firebase (custo variável reduzido), tempo de engenharia/suporte, deslocações comerciais locais e custos legais/fiscais de operação. |

---

## 9. Pitch e Pedido ao Júri

### Pitch Executivo
Todos os dias antes do amanhecer, dezenas de padarias em Cabo Verde calculam à mão, em cadernos e mensagens soltas, quantas carcaças, pães de forma e pastelaria têm de produzir e entregar em dezenas de pontos de venda. Um erro na soma significa pão a menos para o cliente ou desperdício no fim do dia — e na rua, sem internet estável, o estafeta não tem forma simples de registar devoluções ou faltas com prova assinada.

O **Pão em Ordem** resolve este ciclo completo em 4 passos simples no telemóvel ou computador: o cliente habitual carrega a encomenda em dois cliques, a produção recebe o mapa exato por turno e categoria, a expedição emite a guia de remessa em A4 com numeração sequencial e o estafeta confere a entrega no cliente — mesmo sem ligação à internet — registando divergências e assinatura.

### Pedido Concreto ao Júri
Para validar o impacto real fora da sala de formação e evoluir o MVP para produto comercial, pedimos ao júri **um único apoio concreto**:

> **Facilitar a ligação a 1 padaria-piloto (ou distribuidora de pão) em Cabo Verde** — idealmente com **5 a 20 clientes B2B fixos** e **1 a 3 rotas diárias** — disponível para testar o **Pão em Ordem gratuitamente durante 4 semanas**.

**O que entregamos em troca durante as 4 semanas de piloto**:
1. Configuração completa do catálogo real, clientes fixos/ocasionais e rotas da padaria em menos de 48 horas.
2. Acompanhamento semanal junto do responsável de produção e dos estafetas para recolha de métricas objetivas:
   - Tempo poupado na consolidação da produção diária (meta: **< 5 minutos/turno**);
   - Redução de erros de contagem/divergências não justificadas (meta: **100% das divergências registadas com motivo**);
   - Taxa de utilização diária pelos estafetas em rota (meta: **>= 85% das entregas conferidas na app**).
3. Relatório final de resultados para o júri e priorização das funcionalidades pós-MVP (multi-utilizador RBAC e integração com faturação certificada) a partir de necessidades reais do terreno.

