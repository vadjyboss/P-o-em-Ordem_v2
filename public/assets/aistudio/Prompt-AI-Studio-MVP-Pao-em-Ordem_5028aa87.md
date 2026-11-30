# Prompt para o AI Studio — MVP «Pão em Ordem»

**Como usar**
1. Abre um projeto novo no AI Studio e cola o **PROMPT MESTRE**.
2. Cola depois **um prompt de etapa de cada vez**, pela ordem. Só avanças quando o teste da etapa passar.
3. Na Etapa 1, cola também o **Anexo A** (dados de demonstração).

---

# PROMPT MESTRE (colar primeiro)

## 1. Papel e objetivo
Atua como arquiteto de software full-stack e designer de UI/UX sénior.

Constrói um **MVP de aplicação web responsiva (mobile-first)** para a gestão operacional de uma padaria/distribuidora de pão em Cabo Verde. O MVP cobre um único fluxo, de ponta a ponta:

**Encomenda → Produção → Guia de Remessa → Entrega e conferência no cliente**

É um projeto de formação com dados fictícios. A prioridade é um fluxo completo, simples e fiável, não muitas funcionalidades.

## 2. Como deves trabalhar
1. **Uma etapa de cada vez.** Só avanças para a seguinte quando eu disser que o teste da etapa anterior passou.
2. **Fiabilidade antes de elegância.** Entre uma solução sofisticada e outra simples que funciona, escolhe a simples.
3. **No fim de cada etapa**, diz-me: o que construíste, que ficheiros alteraste e uma checklist de teste manual com 5 a 8 passos.
4. **Não acrescentes funcionalidades** fora do âmbito (secção 8).
5. **Se uma gravação falhar**, mostra-me o erro, a coleção, a operação e o payload (no console, em modo de desenvolvimento) antes de alterares qualquer regra de segurança.

## 3. Stack e localização
- React + Vite + TypeScript + Tailwind.
- Firebase: Authentication (Google) e Firestore.
- Interface em **português de Portugal**. Moeda: **CVE**. Datas: dd/mm/aaaa. Fuso horário: Atlantic/Cape_Verde.
- Modo de acesso: **individual** (cada utilizador vê só os seus dados). Se eu escrever «modo equipa: email1, email2, email3», passa a usar uma lista fixa de e-mails autorizados nas regras, em vez de `ownerId`.

## 4. Regras do Firestore: decisão crítica
A versão anterior desta aplicação ficou bloqueada porque as regras de segurança eram complexas demais: revalidavam o documento inteiro (39 campos) em cada atualização e implementavam a máquina de estados dentro das regras. O Firestore recusou atualizações válidas com «Missing or insufficient permissions» e não foi possível diagnosticar a causa. Nesta versão:

- **Regras simples e por coleção:** utilizador autenticado, com e-mail verificado, e `ownerId == request.auth.uid` para ler, criar, atualizar e apagar os seus documentos.
- **Validação mínima nas regras:** no `create`, `ownerId` correto e os campos-chave com o tipo certo. No `update`, `ownerId` não muda.
- **Proibido nas regras:** `diff().affectedKeys().hasOnly([...])` com listas longas, máquina de estados, `get()` ou `exists()` entre coleções, comparação de históricos, funções que revalidem o documento todo.
- **A lógica de negócio fica no código da app**, em funções puras e testáveis (por exemplo `src/domain/orders.ts`): transições de estado, quantidades, divergências, totais.
- **Documentos pequenos e planos**, com no máximo cerca de 20 campos. Os itens de uma encomenda ficam **embebidos** na própria encomenda (array `items`, máximo 40).
- **Gravações que tocam em vários documentos** usam `writeBatch` ou transação, num só passo atómico. Nunca em passos separados.
- **Consultas só com filtros de igualdade** (por exemplo `ownerId` + `deliveryDate`). O resto filtra-se no cliente, para não precisar de índices compostos.
- **Nunca uses** `allow ... if true`. Qualquer alteração às regras mostra-ma primeiro, e o ficheiro `firestore.rules` do projeto tem de ficar igual ao publicado.

## 5. Modelo de dados
Todos os documentos têm `ownerId`, `createdAt` e `updatedAt`. As categorias são constantes no código: *Pão Tradicional, Pão de Forma, Pão Especial, Pastelaria*.

| Coleção | Campos principais |
|:--|:--|
| `clients` | `code`, `name`, `nif` (opcional), `contact`, `address`, `route`, `type` (fixo \| ocasional), `active` |
| `products` | `code`, `name`, `category`, `unit` (unidade \| kg \| tabuleiro), `unitPrice`, `active`, `erpRef` (opcional) |
| `standard_lines` | `clientId`, `productId`, `qty`, `weekday` (0 a 6, ou `todos`) |
| `orders` | `code`, `clientId`, `clientName`, `route`, `deliveryDate` (aaaa-mm-dd), `shift` (manha \| tarde), `status`, `items[]`, `total`, `notes`, `hasDivergence`, `receivedBy`, `receivedAt`, `signature` (opcional) |
| `delivery_notes` | `code` (GR-AAAA-NNNN), `orderId`, `orderCode`, `clientSnapshot`, `items[]` (cópia), `issuedAt`, `issuedBy`, `motive`, `status` (emitida \| anulada) |
| `counters` | um documento por utilizador, com `guiaSeq` |

Cada elemento de `items[]` tem: `productId`, `productName`, `category`, `unit`, `unitPrice`, `qty`, `deliveredQty` (vazio até à conferência) e `divergenceNote`.

**Estados da encomenda:** `rascunho` → `confirmada` → `em_distribuicao` → `entregue`. A divergência é um indicador (`hasDivergence`), não um estado.

## 6. UX/UI
- Mobile-first. Alvos de toque de pelo menos 44×44 px, alto contraste, leitura fácil sob luz forte.
- Badges de estado por cor. Divergências destacadas a vermelho, com ícone e texto (não só cor).
- Navegação inferior em telemóvel: Encomendas · Produção · Guias · Entregas · Mais (Clientes e Produtos).
- Tolerância a falhas de rede: ativa a persistência offline do Firestore e mostra um indicador «Sem ligação / A sincronizar / Sincronizado».
- Estados de carregamento, de vazio e de erro em todos os ecrãs.

## 7. Dados de demonstração
Usa apenas dados fictícios, do Anexo A. Cria um botão «Carregar dados de demonstração» que seja **idempotente** (não duplica se for clicado duas vezes).

## 8. Fora do âmbito do MVP
Faturação e conformidade fiscal real, stocks, pagamentos, perfis e permissões por papel, impressão em talão térmico, tabelas de preços por cliente, integração com ERP, importação de Excel, landing page, notificações.

---

# PROMPTS DE ETAPA (colar um de cada vez)

## Etapa 1 — Fundação, Clientes e Produtos
```
Etapa 1. Constrói o esqueleto da aplicação:
- Login com Google e proteção das rotas.
- Layout com a navegação da secção 6 do prompt mestre (páginas vazias para as etapas seguintes).
- Regras do Firestore simples, como na secção 4, e ficheiro firestore.rules igual ao publicado.
- CRUD de Clientes e de Produtos (listar, criar, editar, ativar/desativar). Sem apagar.
- Botão «Carregar dados de demonstração» (idempotente) com os dados do Anexo A.
Teste de aceitação: faço login, carrego os dados de demonstração duas vezes (sem duplicados), edito um cliente e um produto, e recarrego a página sem erros de permissão.
No fim, dá-me a checklist de teste.
```

## Etapa 2 — Encomendas
```
Etapa 2. Constrói a gestão de encomendas:
- Criar encomenda: cliente + data de entrega + turno (manhã/tarde) + linhas de artigos com quantidade. Total em CVE calculado.
- Botão «Repetir última encomenda» do cliente e botão «Carregar encomenda padrão» (usa standard_lines; se houver weekday, usa o do dia da data de entrega).
- Estados: rascunho → confirmada. Edição de quantidades permitida em rascunho e em confirmada, desde que ainda não exista guia de remessa.
- Lista de encomendas com filtros por data, turno, estado e cliente (filtro por data na consulta; os outros no cliente).
- A lógica de transição de estados fica em src/domain/orders.ts, não nas regras do Firestore.
Teste de aceitação: crio uma encomenda do Café Brisa do Mar, repito-a para outra data, carrego a padrão de outro cliente, confirmo-as e edito uma quantidade.
No fim, dá-me a checklist de teste.
```

## Etapa 3 — Consolidação de produção
```
Etapa 3. Constrói o painel de produção (apenas leitura, sem gravar nada):
- Escolho data e turno (e, opcionalmente, rota). A app agrega todas as encomendas confirmadas, em distribuição ou entregues desse dia.
- Mostra os totais por artigo, agrupados por categoria, com subtotal por categoria e total global.
- Vista limpa para impressão (CSS de impressão) e botão «Imprimir / Guardar PDF» usando a impressão do browser.
Teste de aceitação: com 3 encomendas confirmadas para a mesma data e turno, os totais por artigo batem certo com a soma das linhas; filtrar por rota muda os totais corretamente.
No fim, dá-me a checklist de teste.
```

## Etapa 4 — Guia de remessa
```
Etapa 4. Constrói a emissão de guias de remessa:
- Botão «Emitir guia» numa encomenda confirmada.
- Numeração sequencial GR-AAAA-NNNN, usando o documento counters numa transação.
- Numa única transação ou writeBatch: atualizar o contador, criar a guia (com cópia dos dados do cliente e dos itens) e passar a encomenda a em_distribuicao.
- Layout A4 para impressão e «Guardar PDF» pela impressão do browser: dados do emitente (padaria fictícia), dados do cliente, data e hora, linhas com quantidades, motivo («Transporte de mercadoria — documento interno de demonstração, sem valor fiscal») e espaço para assinatura manuscrita.
- Não permitir emitir duas guias para a mesma encomenda.
Teste de aceitação: emito a guia de uma encomenda confirmada, confirmo o número sequencial, o estado em_distribuicao e a impressão; tento emitir de novo e a app impede.
No fim, dá-me a checklist de teste.
```

## Etapa 5 — Entrega e conferência no cliente (mobile)
```
Etapa 5. Constrói o ecrã do estafeta:
- Lista das encomendas em_distribuicao da data de hoje (filtro por rota opcional).
- Ecrã de conferência: para cada item, botões + / − e teclado numérico para a quantidade realmente entregue (por defeito igual à encomendada).
- Se a quantidade entregue for diferente da encomendada, destaca a linha a vermelho (ícone + texto) e pede uma nota curta.
- Campo obrigatório «Recebido por» (mínimo 2 caracteres). Assinatura em canvas tátil opcional, guardada como PNG pequeno (máximo 100 KB).
- Botão «Concluir entrega»: UMA única gravação (updateDoc) na encomenda, com items[].deliveredQty, status = entregue, hasDivergence, receivedBy, receivedAt e signature. Nada de passos separados.
- Autosave local do rascunho da conferência (localStorage) e persistência offline do Firestore.
- Encomendas entregues ficam só de leitura.
Teste de aceitação: concluo uma entrega sem divergência e outra com divergência; recarrego e vejo os dados; desligo a rede a meio, volto a ligar e a gravação sincroniza; nenhum erro de permissão.
No fim, dá-me a checklist de teste.
```

## Etapa 6 — Documentação para a demonstração
```
Etapa 6. Gera um README.md com:
1. Arquitetura e modelo de dados (coleções, campos e relações; explica a equivalência com um modelo relacional: Clientes, Categorias, Produtos, Encomendas, ItensEncomenda, GuiasRemessa, ConferenciaEntrega).
2. Estrutura de navegação e wireframes textuais de cada ecrã.
3. Regras de negócio e estados da encomenda.
4. Checklist de testes manuais de ponta a ponta.
5. Limitações conhecidas e próximos passos.
```

---

# ANEXO A — Dados de demonstração (fictícios)

**Produtos** (preços em CVE; as categorias são uma sugestão e podes ajustá-las)

| Código | Produto | Categoria | Preço |
|:--|:--|:--|--:|
| P01 | Carcaça | Pão Tradicional | 15 |
| P02 | Hambúrguer | Pão Especial | 18 |
| P03 | Trança | Pastelaria | 15 |
| P04 | Pão Doce Redondo | Pastelaria | 18 |
| P05 | Brindeira | Pastelaria | 18 |
| P06 | Pãozinha | Pão Tradicional | 15 |
| P07 | Bomba | Pastelaria | 18 |
| P08 | Pão de Canela | Pastelaria | 20 |
| P09 | Pão de Leite | Pão Especial | 20 |
| P10 | Forma Grande | Pão de Forma | 130 |
| P11 | Forma Pequena | Pão de Forma | 100 |
| P12 | Carcaça Fibra | Pão Especial | 15 |
| P13 | Pão de Côco | Pastelaria | 15 |

Todos em unidade.

**Clientes**

| Código | Cliente | Tipo | Rota | Contacto |
|:--|:--|:--|:--|:--|
| C01 | Posto Fragatas | fixo | ROT-002 | 000 000 201 |
| C02 | Meu Super | fixo | ROT-002 | 000 000 202 |
| C03 | Mercearia Salamansa Norte | fixo | ROT-001 | 000 000 205 |
| C04 | Mini-Mercado Salamansa Sul | fixo | ROT-001 | 000 000 206 |
| C05 | Bar e Snack Horizonte | fixo | ROT-001 | 000 000 207 |
| C06 | Cantina Escola Amizade | fixo | ROT-003 | 000 000 208 |
| C07 | Café Brisa do Mar | fixo | ROT-004 | 000 000 212 |
| C08 | Mercearia Central | ocasional | — | 000 000 301 |
| C09 | Café Sol Nascente | ocasional | — | 000 000 302 |
| C10 | Mini-Mercado Horizonte | ocasional | — | 000 000 303 |

Morada de entrega: gera moradas fictícias e curtas para todos.

**Quantidades habituais** (`standard_lines`, `weekday = todos`)

| Cliente | Artigo e quantidade |
|:--|:--|
| C01 | Carcaça 120 · Hambúrguer 40 |
| C02 | Carcaça 100 · Forma Grande 8 |
| C03 | Carcaça 60 · Pãozinha 30 |
| C04 | Carcaça 45 |
| C05 | Carcaça 25 |
| C06 | Carcaça 50 |
| C07 | Pão de Leite 20 |
