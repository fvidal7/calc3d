# Calc3D — Plataforma pessoal de controle de impressões 3D

Sistema local (single-user) para registrar impressões, filamentos e peças compradas,
com cálculo automático de custo por peça, por projeto e consolidado.

---

## 1. Escopo

| Área | O que faz |
|---|---|
| Filamentos | Cadastro de rolos comprados, custo/grama, estoque restante em gramas |
| Peças compradas | Inventário de insumos (parafusos, ímãs, rolamentos, eletrônica) com custo unitário |
| Impressoras | Potência média, valor de compra, vida útil (para depreciação opcional) |
| Impressões | Registro de cada job: tempo, gramas, impressora, sucesso/falha, nº de peças |
| Projetos | Agrupa várias impressões + peças compradas em um objeto final |
| Vendas | Pedidos com uma ou mais linhas: quantas unidades de qual projeto, por quanto, em que canal, com taxas e frete congelados |
| Calculadora | Simulação de custo antes de imprimir (sem salvar nada) |
| Dashboard | Gasto total, gasto no mês, kg consumidos, taxa de falha, estoque baixo |
| Configurações | R$/kWh, moeda, mão de obra, margem padrão, ligar/desligar depreciação |

---

## 2. Modelo de dados

```
Configuracao (registro único)
  custo_kwh              R$ por kWh definido pelo usuário
  moeda                  "BRL"
  custo_mao_obra_hora    opcional, para projetos
  margem_padrao_pct      markup padrão do painel de preço (custo + X%)
  usar_depreciacao       bool
  alerta_estoque_g       limite do aviso de rolo acabando
  backup_automatico      bool, cópia diária do .db ao abrir o painel
  -- padrões de venda --
  taxa_plataforma_pct    % que o marketplace/maquininha retém do preço
  taxa_fixa_venda        tarifa fixa por venda
  custo_embalagem        embalagem e envio que saem do seu bolso
  arredondar_preco       nenhum | real | noventa | dez
  imposto_pct            imposto sobre a receita (MEI/Simples); 0 = não incide
  prazo_entrega_dias     prazo sugerido de uma encomenda; 0 = não sugerir
  prazo_recebimento_dias em quantos dias o dinheiro cai (D+30); 0 = sem previsão

Impressora
  id, nome, modelo
  potencia_media_w       consumo médio real em W (medido na tomada, não o nominal)
  valor_compra           opcional
  vida_util_horas        opcional (ex.: 5000h) -> depreciação
  custo_manutencao_hora  opcional (bicos, correias, PEI)
  ativa                  bool

Filamento                (um registro = um rolo físico comprado)
  id, marca, material, cor
  densidade_g_cm3        opcional, converte volume -> gramas
  peso_liquido_g         normalmente 1000
  peso_restante_g        decrementado automaticamente pelas impressões
  preco_pago             valor do rolo
  frete_rateado          opcional, entra no custo/grama
  data_compra, fornecedor, url
  status                 ativo | acabado | arquivado
  DERIVADO custo_por_grama = (preco_pago + frete_rateado) / peso_liquido_g

PecaComprada             (um registro = um lote comprado)
  id, nome, categoria     parafuso | ima | rolamento | eletronica | outro
  qtd_comprada, qtd_restante
  preco_total, frete_rateado
  data_compra, fornecedor, url
  arquivada              bool, para sumir do inventário sem perder o histórico
  DERIVADO custo_unitario = (preco_total + frete_rateado) / qtd_comprada

Impressao
  id, nome, data
  impressora_id, projeto_id (opcional)
  tempo_horas            do slicer ou real
  qtd_pecas              quantas peças saíram nesse job
  status                 sucesso | falha | parcial
  custo_extra            avulsos (cola, lixa, tinta)
  observacoes
  foto                   caminho em /uploads (o arquivo vive fora do banco)
  -- snapshots congelados no momento do registro --
  custo_kwh_snap, potencia_w_snap, custo_total_calculado

ImpressaoFilamento       (N:N — suporta multimaterial / troca de cor)
  impressao_id, filamento_id
  gramas_usadas
  custo_grama_snap       congelado

Produto                  (o CATÁLOGO: o que se vende)
  id, nome, descricao
  preco_tabela           opcional, por UNIDADE — vale para todas as ordens
  ativo                  descontinuado sai das listas, fica no histórico
  foto                   caminho em /uploads (a foto de anúncio)
  DERIVADO custo_por_peca = Σ custo das ordens / Σ peças das ordens  (ponderada)
  DERIVADO estoque       = Σ produzidas nas ordens − ocupadas por vendas

Projeto                  (também a ORDEM DE PRODUÇÃO de um produto)
  id, nome, descricao, status (em_andamento | concluido)
  produto_id             opcional; null = projeto solto, dono do próprio preço
  data_inicio, data_fim
  horas_mao_obra         opcional
  preco_tabela           opcional, por UNIDADE — só vale sem produto
  foto                   caminho em /uploads (o objeto final pronto)

ProjetoPeca
  projeto_id, peca_comprada_id, quantidade_usada
  custo_unitario_snap    congelado (mesma regra dos snapshots da impressão)

Venda                    (um registro = um pedido)
  id, data
  status                 reservado | pago | enviado | entregue | cancelado | devolvido
  canal                  texto livre ("Mercado Livre", "mão"); sem cadastro
  comprador, observacoes
  desconto               desconto dado no pedido inteiro
  frete_cobrado          o cliente pagou   -> RECEITA
  frete_embalagem        você pagou        -> CUSTO
  data_recebimento       opcional; null = vendido, dinheiro ainda não caiu
  previsao_recebimento   quando o dinheiro DEVE cair; sem ela não há vencimento
  prazo_entrega          encomenda: o dia prometido; null = pronta-entrega
  -- devolução (só valem com status = devolvido) --
  peca_voltou_estoque    a peça voltou vendável? não = sumiu e o custo é perda
  taxa_estornada         a plataforma devolveu a taxa? o normal é não
  custo_devolucao        frete de volta, retrabalho
  -- snapshots congelados no momento da venda --
  taxa_plataforma_pct_snap, taxa_fixa, imposto_pct_snap

VendaItem                (uma linha do pedido)
  venda_id
  projeto_id             opcional; null = item sem projeto — DE QUAL LOTE saiu
  produto_id             opcional; O QUE saiu. Null nas vendas anteriores à
                         fase 6, que chegam ao produto pelo projeto
  avulso                 nasceu sem projeto (≠ perdeu o projeto depois)
  descricao              nome congelado, sobrevive ao projeto ser apagado
  quantidade, preco_unitario
  custo_unitario_snap    R$/un na hora da venda, congelado — do produto quando
                         há um (média dos lotes), senão do projeto
                         (no avulso é o digitado: não há de onde relê-lo)
  custo                  quantidade × custo_unitario_snap
```

### Decisão importante: cabeçalho e linhas

Um pedido leva itens de projetos diferentes num frete só — "um vaso e dois
chaveiros para o mesmo cliente, R$ 22 de postagem". Numa tabela achatada
(uma venda = um projeto) esse frete teria de ser rateado à mão ou contado três
vezes. Por isso o que é do **envio** (data, canal, comprador, frete, taxas,
desconto) fica no cabeçalho e o que é da **peça** (projeto, quantidade, preço,
custo congelado) fica na linha.

O outro motivo era o caminho adiante, e ele se confirmou na fase 6: a `Venda` já
era o pedido e o `VendaItem` já era a linha, então bastou a linha ganhar um
`produto_id` opcional ao lado do `projeto_id`. Nenhuma venda histórica precisou
ser reescrita — a migration só acrescentou colunas nulas —, e migração de
registro financeiro é o tipo de coisa que não se quer fazer duas vezes.

### Decisão importante: preço de tabela ≠ preço da venda

O campo antigo `preco_venda` do projeto misturava duas coisas:

```
preco_tabela (Projeto)         por quanto EU VENDO     intenção, catálogo
preco_unitario (VendaItem)     por quanto SAIU         fato, com data e canal
```

Separar resolve o que o campo único não dava conta: vender a mesma peça duas
vezes, por preços diferentes, em canais diferentes. E o preço de tabela é o
embrião do catálogo de produtos, então o campo não foi jogado fora — mudou de
significado, com a migração convertendo cada valor antigo numa venda de uma
unidade.

Na fase 6 ele subiu mais um andar: tendo produto, quem manda é o
`Produto.preco_tabela` — dois lotes do mesmo vaso não podem valer coisas
diferentes na hora de anunciar. O campo do projeto continua valendo para o
projeto solto, que é o caso do atalho "Vender" da lista de impressões.

### Decisão importante: o custo do produto é média ponderada

Um produto com três lotes tem três custos. O que a venda congela é a **média
ponderada**: custo de todos os lotes ÷ peças de todos os lotes. Não é a média
das médias — três peças a R$10 e uma a R$20 dão R$12,50, não R$15 — e as duas
contas só coincidem quando os lotes têm o mesmo tamanho, que é justamente o caso
que não acontece.

As alternativas foram descartadas por peso, não por precisão:

- **FIFO por lote** seria mais fiel ao caixa, mas exigiria saldo por ordem de
  produção. O estoque de acabados deixaria de ser derivado (produzidas −
  vendidas) e viraria tabela para manter em dia — exatamente o que a fase 5
  evitou de propósito.
- **Último lote** é barato de implementar e mistura o que não deve: uma venda de
  peça antiga sairia com o custo do filamento comprado ontem.

Com a média, tanto faz de qual lote a peça saiu — e é isso que permite vender
sem escolher lote nenhum. Um lote que falhou inteiro entra no numerador e não no
denominador, então perder um lote encarece a peça, que é o que de fato
aconteceu. A tela mostra a faixa (o lote mais barato e o mais caro) ao lado da
média, para ela não esconder lotes muito diferentes entre si.

### Decisão importante: snapshots de custo

Preço de filamento e R$/kWh mudam com o tempo. Se o custo da impressão for sempre
recalculado a partir do cadastro atual, editar o preço de um rolo antigo **reescreveria
todo o histórico financeiro**. Por isso `custo_grama_snap`, `custo_kwh_snap`,
`potencia_w_snap` e `custo_total_calculado` são gravados na impressão e nunca mudam.
O histórico fica auditável; o cadastro serve apenas para preencher os defaults do
próximo registro.

O mesmo vale para as peças: `ProjetoPeca.custo_unitario_snap` congela o R$/un no
momento do lançamento, então corrigir o preço de um lote de parafusos não muda o
custo de um projeto já fechado.

E vale para a venda, pelo mesmo motivo levado um passo adiante:
`VendaItem.custo_unitario_snap` congela o custo por peça na hora em que a peça
sai. Sem isso, vincular uma impressão nova a um projeto já vendido mudaria o
custo do projeto e, com ele, **o lucro de uma venda fechada meses antes**. As
taxas seguem a mesma regra: baixar a taxa da plataforma nas configurações hoje
não pode melhorar retroativamente a margem de março.

---

## 3. Fórmulas de cálculo

**Custo de uma impressão**

```
custo_filamento   = Σ (gramas_usadas_i × custo_grama_snap_i)
custo_energia     = (potencia_w_snap / 1000) × tempo_horas × custo_kwh_snap
custo_depreciacao = (valor_compra / vida_util_horas) × tempo_horas      [se habilitado]
custo_manutencao  = custo_manutencao_hora × tempo_horas                 [se preenchido]

custo_total = custo_filamento + custo_energia + custo_depreciacao
            + custo_manutencao + custo_extra

custo_por_peca = custo_total / qtd_pecas          (status = sucesso)
```

**Custo de um projeto**

```
custo_projeto = Σ custo_total das impressões vinculadas   ← inclui as que FALHARAM
              + Σ (quantidade_usada × custo_unitario) das peças compradas
              + horas_mao_obra × custo_mao_obra_hora      [opcional]

custo_por_peca = custo_projeto / pecas_produzidas
```

O projeto calcula **só custo**. Receita e lucro não moram nele: a mesma peça
pode sair várias vezes, por canais com taxas diferentes, e cada venda congela
os próprios números.

**Preço sugerido** (`preco.ts` — simulação, por unidade)

```
custo_base    = custo_por_peca + embalagem
retido        = taxa_pct + imposto_pct      ← os dois saem do PREÇO

por markup    = custo_base × (1 + markup)
por margem    = (custo_base + taxa_fixa) / (1 - margem - retido)

taxas         = preco × taxa_pct + taxa_fixa
imposto       = preco × imposto_pct
recebe        = preco - taxas - imposto
lucro         = recebe - custo_base
margem_real   = lucro / preco
preco_minimo  = (custo_base + taxa_fixa) / (1 - retido)       ← lucro zero
```

**Resultado da venda** (`venda.ts` — realizado, a partir dos snapshots)

```
produtos   = Σ (preco_unitario × quantidade) das linhas
receita    = produtos - desconto + frete_cobrado
taxas      = receita × taxa_pct_snap + taxa_fixa
imposto    = receita × imposto_pct_snap
recebe     = receita - taxas - imposto
custo      = Σ custo das linhas + frete_embalagem
lucro      = recebe - custo
margem     = lucro / receita
```

Imposto entra na conta do preço somado à taxa, e não como custo: os dois são
uma fatia do que o comprador paga que nunca foi sua. Só na exibição vale
separar, porque um é da plataforma e o outro é do governo.

**Prejuízo de uma devolução** (`venda.ts`, só com `status = devolvido`)

```
prejuizo = custo das peças   [se não voltaram vendáveis]
         + frete_embalagem   [a postagem de ida foi paga e não volta]
         + taxas             [se a plataforma não estornou]
         + custo_devolucao   [frete de volta, retrabalho]
```

O imposto fica de fora: receita estornada não é receita tributável, então essa
fatia volta. A taxa não, porque paga um serviço que a plataforma já prestou.

O prejuízo **não** é somado ao lucro. Devolução não é venda com lucro negativo,
é venda desfeita com gasto que ficou: entrar no lucro quebraria a identidade
`receita = custo + taxas + imposto + lucro` que o gráfico do painel empilha.
Ele aparece à parte, e quem quer os dois juntos olha o `resultado`:

```
resultado = lucro do que faturou − prejuízo das devoluções
```

Cada parcela é rateada entre as linhas com a mesma régua do frete, então a soma
do prejuízo por projeto fecha com o prejuízo do pedido.

**Rateio entre as linhas do pedido**

Desconto, frete e taxas são do pedido, mas o lucro se quer ver por projeto.
Cada valor do cabeçalho é distribuído entre as linhas proporcionalmente ao
valor de cada uma, e o centavo que sobra da divisão vai para as maiores frações
perdidas. Assim a soma das partes é **exatamente** o total do pedido: sem isso,
o relatório por projeto discordaria do relatório por venda em um ou dois
centavos, que é a pior forma de erro — pequena o bastante para não se notar e
grande o bastante para não fechar.

**Estoque de peças prontas** — derivado, sem tabela de inventário

```
vendidas   = Σ quantidade das linhas em vendas que OCUPAM estoque
disponivel = pecas_produzidas - vendidas
```

Qual status ocupa estoque e qual conta receita é decidido num só lugar
(`STATUS_VENDA`):

| Status | Ocupa estoque | Conta receita | Aguarda entrega |
|---|---|---|---|
| reservado | sim | **não** — a peça está separada, o dinheiro não entrou | sim |
| pago, enviado | sim | sim | sim |
| entregue | sim | sim | não — já chegou |
| cancelado, devolvido | não — volta à prateleira | não | não |

Cancelar não precisa "estornar" nada: como o saldo é derivado, o status deixar
de ocupar já devolve a unidade. Vender mais do que se imprimiu **avisa e não
bloqueia**, a mesma regra do estoque de filamento e de peças.

A exceção é a devolução em que a peça **não voltou vendável**: ela continua
ocupando, porque sumiu do estoque do mesmo jeito que se tivesse sido vendida.
Como o saldo é derivado, deixar de ocupar a faria reaparecer na prateleira.

`aguarda entrega` é o que faz o prazo da encomenda correr: pedido entregue,
cancelado ou devolvido não deve mais nada, e um prazo vencido em cima deles só
encheria a lista de vermelho.

**Recebimento** — vendido ≠ recebido

```
a receber          = Σ recebe dos pedidos que faturam e não têm data_recebimento
a receber vencido  = os mesmos, com previsao_recebimento anterior a hoje
```

Vencer é virar o dia, não passar da hora: um repasse previsto para hoje só
atrasa amanhã. Pedido sem previsão fica em "a receber" e nunca em "vencido" —
não dá para atrasar sem uma data combinada.

**Painel financeiro** — agregações de um recorte de pedidos

```
ticket_medio     = receita / pedidos_que_faturam
preco_medio      = receita / unidades_faturadas
margem_realizada = lucro / receita
por_canal        = os mesmos totais, agrupados pelo texto do canal
valor_parado     = Σ (disponivel × custo_por_peca) dos projetos com estoque
```

As médias dividem pelo que **fatura**, não pelo que está na lista: um orçamento
reservado e um pedido cancelado derrubariam o ticket médio sem nunca ter
entrado um centavo. É a mesma régua do rodapé da tela de vendas, e por isso o
ranking por canal e o filtro `?canal=` mostram exatamente os mesmos números.

Receita e gasto de produção **não se subtraem**. São duas séries lado a lado no
painel porque respondem a perguntas diferentes e nem sequer cobrem o mesmo
período: o rolo comprado em março ainda está na prateleira em maio, e a peça
vendida em maio pode ter sido impressa em janeiro. O custo que aparece junto da
receita é o custo congelado **do que saiu**, mais taxas, imposto e embalagem —
não o que se gastou imprimindo naquele mês. As três parcelas fecham a receita
por construção (`receita = custo + taxas + imposto + lucro`), então a barra do
gasto nunca pode discordar da barra da receita.

Atenção: markup é **sobre o custo**, margem é **sobre o preço**. São contas
diferentes — "custo + 40%" dá 28,6% de margem real, e quem quer 40% de margem
precisa cobrar custo ÷ 0,6, ou seja markup de 66,7%. A tela rotula os dois
modos com essas palavras e mostra a conversão de um para o outro.

O outro detalhe que quase toda planilha caseira erra: a plataforma fica com uma
fatia do **preço**, não do custo. Somar a taxa ao custo antes de aplicar a margem
dá um preço baixo demais; por isso o preço por margem desejada **divide** por
(1 − margem − taxa) em vez de multiplicar o custo por algo.

O arredondamento é sempre para cima: arredondar para baixo é dar desconto
silencioso justo depois de calcular a margem com cuidado.

A `margem_real` gravada no projeto é **bruta** (sem taxas), porque o projeto
guarda o preço cheio e não sabe por qual canal a peça saiu; o painel de preço é
quem mostra a versão líquida.

Impressões com `status = falha` continuam somando ao custo do projeto — filamento e
energia foram gastos do mesmo jeito. É justamente o que a maioria das planilhas
caseiras esquece de contabilizar.

**Efeitos colaterais ao salvar uma impressão**
- `filamento.peso_restante_g -= gramas_usadas` (por rolo usado)
- rolo com peso ≤ limite configurável → alerta de estoque baixo no dashboard
- rolo zerado → `status = acabado`

**Efeitos colaterais ao lançar uma peça num projeto**
- `peca.qtd_restante -= quantidade_usada`, nunca abaixo de zero
- remover a peça do projeto, ou apagar o projeto, devolve a quantidade ao estoque
- apagar o projeto solta as impressões (`projeto_id = null`); elas continuam no
  histórico com o custo intacto

---

## 4. Telas

1. **Dashboard** — os dois lados do dinheiro. **O que saiu:** gasto total / do mês,
   kg de filamento consumido, custo médio por hora de impressão, taxa de falha
   (% e R$ perdidos), rolos com estoque baixo, gasto mensal empilhado por
   componente (janela de 6, 12 ou 24 meses), rosca por material e ranking de
   gasto por impressora. **O que entrou:** receita, lucro líquido, margem
   realizada e ticket médio, receita × custo mês a mês na mesma janela, ranking
   de receita e margem por canal, a **fila de encomendas em aberto** com o que
   está atrasado, os avisos de dinheiro a receber e já vencido, e o valor parado
   em peças prontas ao lado do valor parado em rolos.
2. **Impressões** — lista com filtros (busca, período ou datas específicas, impressora,
   material, status, projeto, ordenação), export CSV do recorte atual e formulário com
   **cálculo em tempo real** enquanto digita gramas/horas, além do **import do arquivo
   fatiado** (.gcode/.3mf) que já preenche tempo, gramas e nome.
3. **Filamentos** — cards com barra de peso restante, custo/g, consumo histórico do rolo,
   filtro por material/situação/busca, e a referência de quanto você costuma pagar
   naquele material ao cadastrar um rolo novo.
4. **Preços de filamento** — histórico de compra por fornecedor: R$/kg no tempo,
   média/menor/maior por loja e material, variação da última compra, export CSV.
5. **Peças compradas** — inventário com saldo e custo unitário, filtro por categoria.
6. **Projetos** — visão consolidada: impressões + peças + mão de obra = custo final,
   com breakdown visual de onde foi o dinheiro, foto do objeto pronto, o **painel de
   preço de tabela** (margem, markup, taxas, imposto, embalagem, arredondamento) e o
   **card de vendas**: estoque de peças prontas, receita e lucro líquido do projeto,
   lista de pedidos com o funil de situação e o formulário de nova venda.
7. **Vendas** — todos os pedidos, com filtros (busca, período, situação, canal,
   projeto, **entrega**, **recebimento**, ordenação), o resultado do recorte
   (receita, taxas, custo, lucro, margem, quanto ainda há a receber e quanto já
   venceu), cada pedido com suas linhas e o lucro já rateado por item, o funil
   de situação, os avisos de **encomenda atrasada** e **recebimento vencido**, o
   painel de **devolução com o prejuízo apurado**, o ajuste de prazos, export
   CSV do recorte e o **formulário de pedido com vários itens de projetos
   diferentes ou avulsos**.
8. **Calculadora rápida** — simulador puro (gramas, horas, filamento, impressora → R$),
   sem persistir. Serve para orçar antes de mandar imprimir.
9. **Configurações** — R$/kWh, moeda, mão de obra, padrões de venda, depreciação
   on/off, backup do banco (cópia diária automática, cópia manual, download e
   exclusão das cópias).

---

## 5. Stack (decidida e implementada)

**Next.js 16 (App Router) + SQLite via Prisma 7 + Tailwind v4 + Recharts**

- Roda com `npm run dev` em `localhost:3000` — sem servidor, sem nuvem, sem conta.
- Banco é o arquivo `dev.db` na raiz: backup = copiar o arquivo.
- Server Actions no lugar de uma API REST separada.

Notas de implementação que fogem do padrão antigo do Prisma:

- **Prisma 7 exige driver adapter.** O `url` saiu do bloco `datasource`; a conexão
  vem de `prisma.config.ts` (CLI) e de `@prisma/adapter-better-sqlite3` (runtime).
- **O client é gerado como TypeScript** em `src/generated/prisma`, não em
  `node_modules`. Está no `.gitignore`; o `postinstall` regenera.
- **TypeScript fixado no 5.9.** O 7.0 (compilador em Go) quebra o type-checker do
  Next 16 com `The "id" argument must be of type string`.
- **Sem shadcn/ui.** Os componentes de UI são um arquivo só
  (`src/components/ui.tsx`), o que evita o CLI e as dependências extras.
- **Sem script de seed.** A configuração se cria sozinha no primeiro acesso
  (upsert do registro id=1) e há um botão "criar dados de exemplo" nas
  configurações. Isso dispensou o `tsx` como dependência.
- **Backup por `VACUUM INTO`, não por cópia de arquivo.** O banco roda em modo
  WAL: parte das escritas recentes vive no `dev.db-wal`, e copiar só o `dev.db`
  geraria um arquivo válido e silenciosamente desatualizado. O `VACUUM INTO`
  grava um snapshot consistente e já compactado com o servidor no ar.
- **CSV para o Excel em pt-BR.** Separador `;` (com vírgula o Excel joga a linha
  inteira numa coluna), decimal com vírgula e BOM UTF-8 no começo — sem o BOM,
  "impressão" vira "impressÃ£o" ao abrir.
- **Filtros na URL.** O parsing e o `where` vivem em `lib/filtros.ts`, usados
  pela tela e pela rota de export: o CSV baixado é exatamente a lista filtrada
  que está aparecendo, sem uma segunda implementação para discordar.
- **Fotos no disco, não no banco.** Vão para `public/uploads` com nome sorteado
  e o banco guarda só o caminho. Trocar ou excluir o registro apaga o arquivo,
  senão a pasta viraria um depósito de imagens órfãs. As server actions
  precisaram de `bodySizeLimit` maior que o 1 MB padrão.
- **O arquivo fatiado é lido no navegador, não no servidor.** Um `.gcode` tem
  dezenas de MB de coordenadas e não passaria no `bodySizeLimit` das server
  actions — e não precisa passar: o que interessa são alguns comentários. O
  `lib/fatiado.ts` lê só os **96 KB de cada ponta** do arquivo (o Cura escreve o
  resumo no começo, os outros no fim) e nada sobe para lugar nenhum.
- **O 3MF é um ZIP.** O tempo e as gramas do Bambu/Orca estão no
  `Metadata/slice_info.config` (`prediction` em segundos, `weight` em gramas).
  Em vez de uma dependência de unzip, `lib/zip.ts` lê o diretório central e
  descomprime com `DecompressionStream("deflate-raw")`, que existe no navegador
  e no Node. O 3MF do PrusaSlicer é só o projeto, sem resultado de fatiamento:
  nesse caso a tela pede o G-code em vez de fingir que leu.
- **Histórico de preço sem tabela nova.** Cada rolo cadastrado já é uma compra,
  com data, fornecedor, preço e peso. Derivar a série de preços do próprio
  cadastro mantém uma verdade só e faz o histórico aparecer sozinho, sem lançar
  a mesma compra duas vezes. A unidade lá é R$/kg, não o R$/g do custo: é como
  o filamento é anunciado.
- **Um dono só para o preço.** O campo `preco_tabela` é gravado apenas pelo
  painel de precificação. Antes o formulário de dados do projeto também mexia
  nele, e duas telas gravando o mesmo campo com regras diferentes é como os
  números começam a divergir.
- **Três módulos puros, três perguntas.** `custo.ts` responde quanto saiu para
  fabricar, `preco.ts` quanto deveria cobrar, `venda.ts` quanto sobrou de fato.
  O do meio trabalha com a configuração atual; o último, só com os snapshots
  gravados no pedido. Os dois últimos tratam taxa e imposto da mesma forma, de
  propósito — se divergissem, o preço sugerido não fecharia com o lucro apurado.
- **A migração da fase 5 foi escrita à mão.** O diff automático do Prisma lia a
  troca de `preco_venda` por `preco_tabela` como coluna removida, e o `INSERT`
  do rebuild apagaria o preço de todos os projetos vendidos. A migration usa
  `RENAME COLUMN` e converte cada valor antigo numa venda de uma unidade,
  calculando o custo congelado em SQL puro — as três parcelas do custo do
  projeto já estão gravadas em centavos, então a conta cabe numa consulta.
- **O rateio é testado por sorteio.** `npm run test:venda` confere as fórmulas
  em casos fixos e roda 8.000 pedidos aleatórios só para garantir que a soma das
  linhas fecha com o total do pedido. Arredondamento proporcional é o tipo de
  código que passa em três exemplos escolhidos a dedo e erra no quarto real.
- **Estoque de acabados sem tabela nova.** As impressões já dizem quantas peças
  saíram e as vendas já dizem quantas saíram pela porta: o saldo é a subtração.
  Uma tabela de inventário seria uma terceira verdade para manter em sincronia
  com as outras duas.
- **Canal sem cadastro.** Mesma ideia do fornecedor do rolo: o campo é texto
  livre com autocomplete dos valores já usados. Um canal não precisa de CRUD
  porque as taxas dele já ficam congeladas em cada venda — o cadastro não
  guardaria nada que a venda não guarde melhor.
- **Uma gravação de pedido só.** A venda da tela do projeto (uma linha) e o
  pedido da tela de vendas (várias) passam pelo mesmo `gravarPedido`. Só a
  leitura das linhas difere; validação, congelamento do custo e aviso de
  estoque são os mesmos. Duas implementações da mesma regra acabariam
  discordando na primeira mexida — e a regra aqui grava número em livro
  financeiro.
- **O custo congelado vem do servidor.** O formulário mostra o R$/un para o
  usuário decidir o preço, mas quem grava relê o custo do projeto. O que a tela
  manda é o que ela pediu (projeto, quantidade, preço); o que ela calcula é
  ilustração.
- **Filtrar por projeto traz o pedido inteiro.** Frete, desconto e taxas são do
  pedido: mostrar só a linha do projeto esconderia de onde saiu o custo e faria
  a tela discordar do total. A lista destaca a linha filtrada e mostra as
  outras junto.
- **Ordenar por valor é em memória.** Receita e lucro não são coluna — saem do
  rateio do `calcularVenda`. Gravar um total no cabeçalho seria criar uma
  segunda verdade para manter em sincronia com as linhas; ordenar depois de
  calcular custa nada num sistema pessoal.
- **O rodapé da lista soma só o que fatura.** Reservado, cancelado e devolvido
  aparecem na lista (estão lá, houve uma tentativa de venda) mas ficam fora de
  receita, custo e lucro, com uma nota dizendo quantos foram deixados de fora.
  É a mesma regra do `STATUS_VENDA`, aplicada uma vez só em `totaisVendas`.
- **Uma soma só para todo recorte de vendas.** Ticket médio, margem realizada e
  o ranking por canal saem do mesmo `totaisVendas` que fecha a tela de vendas —
  o ranking apenas agrupa antes de somar. Uma segunda função "só para o painel"
  acabaria discordando do rodapé da lista na primeira mexida, e a discordância
  apareceria como dois números diferentes para a mesma pergunta em duas telas.
- **Os dois gráficos do painel compartilham a janela.** O seletor de 6/12/24
  meses vale para o gasto e para a receita, e os rótulos do eixo saem de um
  `janelaDeMeses` só: rotular "jan" num gráfico e "jan/26" no de baixo faria
  duvidar dos dois.
- **O painel financeiro só aparece para quem vende.** Sem nenhum pedido
  registrado, a seção inteira some em vez de mostrar "R$ 0,00 faturados, margem
  0%" — quem usa o app só para controlar custo não precisa carregar meia tela
  de zeros.
- **Devolução é apurada, não estornada.** O status `devolvido` sozinho tirava a
  venda do faturamento — e junto com a receita sumia o gasto, que continuou
  existindo. Três campos no pedido (a peça voltou vendável, a taxa foi
  estornada, quanto custou o frete de volta) transformam "devolveu" em um
  número. O prejuízo fica **fora** do lucro e ao lado dele: somar os dois seria
  tratar devolução como venda de lucro negativo, o que ela não é.
- **Peça devolvida quebrada continua ocupando estoque.** É o único caso em que
  o estoque não olha só o status. Como o saldo é derivado, uma peça que sumiu
  precisa continuar contada como fora da prateleira — senão ela reaparece
  disponível para vender de novo.
- **Dois prazos, duas perguntas.** `prazo_entrega` é o que devo ao comprador;
  `previsao_recebimento` é o que a plataforma me deve. Um vira a fila de
  encomendas, o outro vira o "a receber vencido", e nenhum dos dois é derivável
  do outro: encomenda entregue ainda espera D+30, e venda na mão recebe antes
  de sair da bancada.
- **Vencer é virar o dia.** O aviso na tela, o total do rodapé e o filtro da
  lista comparam a data por dia de calendário, não por hora. Uma régua diferente
  em cada lugar faria o filtro "recebimento atrasado" trazer um pedido que a
  tela chama de "cai hoje".
- **Prazo em branco não cobra nada.** A maioria das vendas é pronta-entrega:
  preencher o prazo por padrão encheria a lista de encomendas atrasadas que
  ninguém prometeu. Já a previsão de recebimento sai sozinha (data do pedido +
  D+30 configurável), porque essa espera existe mesmo quando não se pensa nela.
- **Vender uma impressão passa por criar o projeto — em um clique.** A impressão
  é um *job*, não um objeto: pode ter saído com dez chaveiros, ser uma das três
  impressões de uma peça só ou ser a troca de cor de um multimaterial. Quem sabe
  o custo de um objeto pronto (impressões + peças compradas + mão de obra ÷ peças
  produzidas) e quem guarda o estoque de acabados é o projeto. Por isso o botão
  "Vender" da lista de impressões cria o projeto com o nome dela, já vinculada, e
  leva ao formulário: encurta o caminho sem dar à venda um segundo dono do custo.
  Deixar a linha do pedido apontar direto para a impressão criaria dois donos do
  mesmo saldo de estoque — quem resolveu isso direito foi a fase 6, com o
  produto: o projeto continua dono do custo do lote e o produto passa a ser dono
  do preço e da prateleira.
- **Ordem de produção não é o produto.** O projeto responde "quanto custou ESTE
  lote"; o produto responde "quanto custa uma unidade", "quantas eu tenho" e
  "por quanto eu vendo". São perguntas diferentes com respostas diferentes, e
  juntá-las num registro só é o que fazia três lotes do mesmo vaso terem três
  preços de tabela e três prateleiras.
- **A linha de venda pertence ao produto por dois caminhos.** Ela aponta para o
  produto (venda nova) ou para um projeto que é ordem de produção dele (venda
  anterior à fase 6). O "ou" é o que dispensou reescrever o histórico; como uma
  linha tem um projeto e um produto, os dois lados nunca contam em dobro. E o
  carimbo vence o vínculo: se o projeto sair do produto depois, a venda continua
  sendo do produto pelo qual ela foi feita.
- **Vender pelo catálogo não escolhe lote.** A linha aponta para o produto e
  deixa o `projeto_id` nulo — é a média ponderada que torna isso possível, e é
  por isso que ela foi escolhida. Vender pela tela de um projeto que é ordem de
  produção preenche os dois campos: dali se sabe de qual lote a peça saiu, e a
  informação não se joga fora. Nos dois casos o custo congelado é o mesmo, senão
  o caminho escolhido mudaria o lucro.
- **A lista da linha do pedido não oferece a mesma peça duas vezes.** Projeto
  que é ordem de produção não aparece: quem o representa é o produto dele.
  Oferecer os dois seria duas portas com o mesmo custo e o mesmo saldo atrás, e
  a escolha entre elas não significaria nada.
- **O `<option>` leva prefixo.** `produto:<id>` e `projeto:<id>`, porque os dois
  usam cuid e um id sozinho não diria de qual origem é. Valor desconhecido cai
  em item avulso, que é o lado seguro: não encosta em estoque nenhum.
- **Ranking de vendas não fecha com a receita.** Item avulso não tem catálogo
  nem prateleira, então fica de fora do "mais vendidos" — e a tela diz quanto
  ficou, em vez de deixar a soma não bater em silêncio.
- **Item avulso é o único custo que vem da tela.** Sem projeto não há de onde
  reler o custo, então ali o que o formulário mandou é o que fica congelado —
  com aviso quando fica em zero. É a exceção explícita à regra de que o custo
  vem do servidor, e ela é o que permite vender uma revenda ou um brinde sem
  inventar um projeto de mentira.
- **`avulso` distingue dois nulos.** Item sem projeto pode ser o que nasceu sem
  projeto ou o que perdeu o dele quando o projeto foi apagado. A coluna separa
  os dois casos, e sem ela a tela diria "projeto apagado" para uma revenda que
  nunca teve projeto nenhum.
- **Valor parado em peças prontas fica junto do valor parado em rolos.** São a
  mesma pergunta ("quanto do meu dinheiro está na prateleira") em dois
  estágios, e os dois são avaliados a **custo**. O potencial a preço de tabela
  aparece como nota ao lado, separado de propósito: um é dinheiro que já saiu do
  bolso, o outro é intenção de venda — e projetos sem preço definido ficam de
  fora dessa conta, com o aviso de quantos foram.

Alternativas descartadas: MongoDB local (transação exige replica set justamente
para a baixa de estoque), Streamlit (UI fraca para CRUD), Electron/Tauri (build
pesado para ganho pequeno), SPA com localStorage (risco real de perder os dados).

---

## 6. Roadmap

| Fase | Entrega |
|---|---|
| **1 — MVP** ✅ | Configurações (kWh), impressoras, filamentos, impressões com cálculo e baixa de estoque, dashboard básico |
| **2** ✅ | Peças compradas com custo unitário, projetos, custo consolidado (impressões + peças + mão de obra), breakdown visual, preço sugerido e margem real |
| **3** ✅ | Gráfico mensal empilhado por componente (6/12/24 meses), rosca por material, gasto por impressora, filtros avançados em todas as listas, export CSV, backup do .db (diário automático + manual) e fotos das peças |
| **4** ✅ | Import de G-code/3MF para extrair tempo e gramas automaticamente (PrusaSlicer, Orca/Bambu, Cura e Simplify3D), precificação de venda (margem × markup, taxa de plataforma, embalagem, arredondamento, preço mínimo) e histórico de preço de filamento por fornecedor |
| **5.1** ✅ | Controle de vendas: `Venda`/`VendaItem` com cabeçalho e linhas, custo e taxas congelados por pedido, imposto sobre a receita, funil de situação, estoque de peças prontas derivado, registro de venda na tela do projeto e export CSV por item |
| **5.2** ✅ | Tela `/vendas`: lista com filtros (período, canal, situação, projeto), pedido com vários itens de projetos diferentes, e o CSV passando a respeitar o filtro |
| **5.3** ✅ | Painel financeiro: receita × custo no gráfico mensal, ticket médio, margem realizada, ranking por canal e valor parado em peças prontas |
| **5.4** ✅ | Encomendas: prazo de entrega com fila e aviso de atraso, devolução com prejuízo apurado (peça perdida, embalagem, taxa retida, frete de volta), controle de recebimento em D+30 com vencimento, e itens avulsos sem projeto |
| **6.1** ✅ | Catálogo de produtos: `Produto` com preço de tabela e foto, o projeto vira ordem de produção (`produto_id`), custo por unidade em média ponderada dos lotes, estoque de acabados somado entre as ordens, `VendaItem.produto_id` carimbado nas vendas novas, tela `/produtos` e o botão "Virar produto" no projeto. Nenhuma venda histórica mudou: a migration só acrescentou colunas nulas |
| **6.2** ✅ | Vender pelo produto: a linha do pedido escolhe um item do catálogo (ou um projeto solto, ou avulso) e congela a média das ordens sem escolher lote; "valor parado em peças prontas" e o ranking "mais vendidos" no painel passam ao grão de quem tem prateleira — o produto quando existe, o projeto solto quando não |
| **7.1** ✅ | Integração com a Modelagem3d: leitura automática da pasta, confirmação em um clique, fila, catálogo de modelos com imagem, listas, recuperação em lote, correção e repetição de impressões. Projetos, produtos à venda e vendas continuam como estavam |
| **7.2** | Impressora pela rede: saber sozinho o que começou, terminou ou falhou, e deixar só a confirmação |
| **7.3** ✅ | Criar variação de um modelo pelo OpenSCAD: formulário lido dos parâmetros do `.scad`, prévia ao vivo, STL em segundo plano numa pasta própria (`variacoes/`, porque a Modelagem3d é só leitura) e a volta do 3MF fatiado já ligado ao modelo. O fatiamento continua no Bambu Studio |

A **calculadora rápida** segue não implementada. O import de G-code cobriu boa
parte do que ela resolveria: em vez de digitar gramas e horas para simular,
joga-se o arquivo fatiado no formulário e o custo aparece na hora — só não
salvar o registro é o mesmo que ter simulado.

---

## 7. Detalhes que costumam ser esquecidos

- **Potência média ≠ potência nominal.** Uma Ender 3 é 350W nominal mas gira em ~80–120W
  em regime. O campo deve deixar claro que é o valor **médio medido** (wattímetro de
  tomada, ~R$50). Sem isso o custo de energia sai 3–4× inflado.
- **Peso líquido vs bruto.** O carretel pesa 200–250g. O cadastro usa peso líquido de
  filamento; se o usuário pesar o rolo, precisa descontar a tara.
- **Frete rateado** no custo do rolo — em compras de 1 rolo o frete pode ser 20% do custo.
- **Falhas contabilizadas**, conforme a seção 3.
- **Densidade opcional** para quem tem só o volume (cm³) no slicer em vez das gramas.
- **Frete tem dois lados.** O que o cliente paga é receita; o que você paga à
  transportadora é custo. Somar só um dos dois é o erro mais comum da planilha
  caseira, e em peça pequena o frete é maior que o lucro. São dois campos.
- **Desconto separado do preço.** "Fiz por R$ 80 para ele" depois de calcular
  margem de 45% é a margem virando 20%. Guardar o preço cheio e o desconto em
  campos diferentes mostra quanto se deu de desconto no ano — número que não
  existe em lugar nenhum quando se grava só o valor final.
- **Devolução não devolve o custo.** Filamento, energia e hora foram gastos, e a
  taxa do marketplace às vezes não volta. O status `devolvido` tira a venda do
  faturamento; o que ela custou é apurado à parte, parcela por parcela, e a peça
  só volta ao estoque se voltou vendável.
- **Vendido ≠ recebido.** Marketplace paga em D+30. O `data_recebimento` separa
  as duas coisas para o fluxo de caixa não mentir e a `previsao_recebimento` dá
  vencimento ao que está em aberto — sem ela, "a receber" nunca atrasa. Cancelar
  uma venda limpa os dois, porque cancelado com dinheiro recebido é contradição.
- **Encomenda é venda antes de existir peça.** Vender mais do que se imprimiu
  avisa e não bloqueia justamente por causa dela; o prazo é o que transforma
  esse aviso em compromisso com data.
- **Reservado não é faturamento.** Orçamento que virou nada infla o mês se o
  status entrar na receita. Por isso `reservado` ocupa estoque mas não fatura.
