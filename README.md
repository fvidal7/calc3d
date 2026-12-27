# Calc3D

Controle pessoal de impressões 3D: registra impressões, filamentos e calcula o
custo real de cada peça considerando material, energia, depreciação e falhas.
Roda localmente, os dados ficam num arquivo SQLite na sua máquina.

**Stack:** Next.js 16 · React 19 · Prisma 7 + SQLite · Tailwind CSS 4  
**Status:** em uso com a minha Bambu Lab A1 mini

## Rodar

No dia a dia: **atalho Calc3D** na área de trabalho (ou digitando "Calc3D" no
menu Iniciar). Ele sobe o servidor e abre o app numa janela própria. A janela
preta que fica atrás é o servidor — fechar ela encerra o Calc3D.

O atalho cuida sozinho de instalar dependência faltando, aplicar migração
pendente e recompilar quando o código mudou desde o último build. Só o build
demora (~1 min), e só acontece depois de uma alteração no código. Antes de
aplicar uma migração ele guarda `backups/pre-migracao-<data>.db`, que a rotação
automática não apaga; se a cópia falhar, a migração não roda.

Se o atalho sumir, recrie com:

```bash
powershell -NoProfile -ExecutionPolicy Bypass -File iniciar\criar-atalho.ps1
```

Para desenvolver, com hot reload:

```bash
npm run dev
```

Abre em http://localhost:3000.

Se for a primeira vez (ou depois de um `git clone`):

```bash
npm install && npx prisma migrate dev
```

## O dia a dia

O Calc3D lê a pasta da Modelagem3d (`src`, `stl` e `renders`) e nunca grava
nela. Fatiou no Bambu Studio e salvou o 3MF na pasta `stl`? Ele aparece sozinho
no **Início**, com nome, imagem da placa, tempo, gramas de cada cor e custo. Só
falta responder:

- **Deu certo** registra a impressão e baixa o peso dos rolos.
- **Falhou** pergunta em que ponto parou, cobra só o que foi gasto e deixa a
  peça na fila para tentar de novo.
- **Não imprimi** tira da frente. **Vou imprimir depois** põe na fila.

Qualquer resposta tem **Desfazer**. Arquivo baixado de site entra arrastando o
3MF para a tela, ou pelo botão **Abrir arquivo baixado**.

**Catálogo** é a grade de modelos: cada `.scad` vira um, e os 3MF se ligam a ele
pelo nome. O que o nome não resolve aparece no topo para ligar uma vez, e a
ligação vale para os próximos da mesma leva. A ficha do modelo junta arquivos,
custo, histórico e os botões de pôr na fila e abrir no Bambu Studio.

**Criar variação**, na ficha de um modelo próprio, faz o mesmo `.scad` com outro
texto ou outra medida. O formulário sai dos parâmetros do arquivo (os que o
Customizer do OpenSCAD lê) e a prévia muda enquanto se digita. **Gerar e abrir no
Bambu** faz o STL em segundo plano, de meio minuto a alguns minutos conforme a
peça, e abre o Bambu Studio no fim. Tudo fica em `variacoes/<modelo>/`, dentro do
Calc3D: o 3MF fatiado salvo ali aparece no Início já ligado ao modelo. Precisa do
OpenSCAD instalado; outro lugar que não Arquivos de Programas vai na variável de
ambiente `OPENSCAD`. A pasta `variacoes/` não entra no backup do banco.

**Listas** juntam impressões para um fim ("Presentes de Natal"): o que já saiu
entra como feito, e o que falta mostra quanto tempo leva e se o rolo de cada cor
dá conta. **Adicionar à lista** abre tudo o que existe, por modelo, para marcar
várias coisas de uma vez. Também dá para pôr numa lista pelo Histórico (marcando
as linhas), pela ficha do modelo, pelo cartão do Início e na edição da impressão.
Projeto antigo aberto e sem venda pode virar lista com um clique; o projeto
continua em Vendas.

**Histórico** tem tudo o que saiu, com busca que filtra enquanto se digita. Dá
para corrigir um registro (os preços do dia continuam valendo) e repetir.

**Recuperar** (link no Início) responde de uma vez os arquivos antigos que
ficaram sem registro. Por padrão não desconta dos rolos: é mais certo pesar.

Três regras que valem conhecer:

- **Cor.** O rolo é achado pela cor do fatiador, então vale acertar o quadradinho
  de cor em **Rolos**. O verde `#00AE42` é o padrão do Bambu e quer dizer "ninguém
  escolheu": nesse caso a tela pergunta. A cor depois de uma pausa também é
  perguntada uma vez e lembrada para aquele arquivo.
- **Identidade.** Um fatiamento é reconhecido pelo conteúdo, não pelo nome.
  Refatiar cria uma pergunta nova; mover ou renomear, não.
- **Só leitura.** Se a pasta estiver fora do ar, nada é apagado nem marcado.

## Primeiros passos no app

1. **Configurações** → informe a tarifa de energia (R$/kWh). Pegue na conta de
   luz: valor total ÷ consumo em kWh, já com impostos e bandeira.
2. **Impressoras** → cadastre com o **consumo médio medido na tomada**, não a
   potência nominal da fonte. Uma Ender 3 é 350 W de placa mas gira em ~100 W;
   usar o nominal infla o custo de energia em 3–4×. Um wattímetro de tomada
   resolve isso por uns R$50.
3. **Rolos** → um registro por rolo físico. O custo por grama sai do preço
   pago (mais frete) dividido pelo peso líquido — só o filamento, sem o carretel,
   que pesa 200–250 g.
4. **Início** → responda o que saiu da impressora. Para o que não tem arquivo,
   **Registrar à mão** abre o formulário, com o custo aparecendo enquanto você
   digita.
5. **Peças** → um registro por lote comprado (100 parafusos, 50 ímãs). O custo
   unitário sai do preço do lote mais frete, dividido pela quantidade.
6. **Projetos** → junte as impressões e as peças de um mesmo objeto para ver o
   custo consolidado, o breakdown de para onde foi o dinheiro e o preço de
   tabela que fecha a margem que você quer.
7. **Produtos** → o catálogo. Imprimiu a mesma peça mais de uma vez? O botão
   **Virar produto** na tela do projeto cria o item de catálogo, e cada projeto
   passa a ser uma **ordem de produção** dele: o custo por unidade vira a média
   dos lotes, a prateleira vira um saldo só e o preço de tabela passa a ser do
   produto. Projeto solto continua funcionando como sempre.
8. **Vendas** → registre a saída das peças no card de vendas do projeto:
   quantas unidades, por quanto, em qual canal. O lucro líquido sai com taxa,
   imposto, frete e embalagem descontados, e o estoque de peças prontas aparece
   sozinho (o que imprimiu menos o que vendeu). A tela **Vendas** junta todos os
   pedidos, com filtros e o resultado do recorte, e é lá que se lança o pedido
   que leva peças de projetos diferentes num frete só. Encomenda com data
   marcada, devolução e dinheiro a receber têm cada um o seu aviso.
9. **Painel** → com pedidos registrados, o painel ganha o lado da receita:
   quanto entrou, quanto sobrou, o ticket médio, a margem que de fato se
   realizou, o gráfico de receita × custo por mês e quanto cada canal rendeu.
10. **Fotos** → cada impressão, projeto e produto aceita uma foto (até 8 MB). Dá
    para enviar junto com o registro ou depois, pela lista.

Nas Configurações há um botão que cria uma impressora e dois rolos de exemplo,
para testar o fluxo sem digitar nada.

## Como o custo é calculado

```
custo_filamento   = Σ (gramas × custo_por_grama_do_rolo)
custo_energia     = (watts ÷ 1000) × horas × tarifa
custo_depreciacao = (valor_da_impressora ÷ vida_util_horas) × horas   [opcional]
custo_manutencao  = custo_por_hora × horas
custo_total       = soma dos acima + custos extras
custo_por_peca    = custo_total ÷ peças do job
```

E o custo de um projeto:

```
custo_projeto  = Σ custo das impressões vinculadas   ← inclui as que falharam
               + Σ (quantidade × custo_unitario_do_lote) das peças compradas
               + horas_mao_obra × R$/hora das configurações

custo_por_peca = custo_projeto ÷ peças produzidas
```

E o resultado de uma venda:

```
receita   = Σ (preço × unidades) − desconto + frete cobrado do cliente
recebe    = receita − taxa da plataforma − taxa fixa − imposto
lucro     = recebe − custo das peças vendidas − embalagem e postagem que você pagou
```

Duas decisões que valem conhecer:

**Snapshots.** Os valores usados (custo/g do rolo, tarifa, potência, R$/un da
peça, custo por peça e taxas de cada venda) ficam gravados dentro de cada
registro. Editar o preço de um rolo antigo, ou baixar a taxa da plataforma nas
configurações, não reescreve o histórico financeiro — nem o custo de uma
impressão de março, nem o lucro de uma venda de abril.

**Falhas contam.** Uma impressão marcada como falha continua somando ao gasto
total e ao custo do projeto — o material e a energia foram gastos igual. Excluir
uma impressão devolve o filamento ao estoque.

**Estoque volta atrás.** Remover uma peça do projeto (ou apagar o projeto)
devolve a quantidade ao inventário. Apagar um projeto não apaga as impressões:
elas voltam a ser avulsas, com o custo intacto. As vendas também ficam, com o
nome e o custo que congelaram. Cancelar uma venda devolve as unidades ao estoque
de peças prontas — esse saldo é derivado, então não há nada a estornar.

## Import do arquivo fatiado

No formulário **Registrar à mão**, arraste o `.gcode` ou o `.3mf` que o slicer
gerou. Tempo, gramas e nome da peça saem dos comentários que o próprio fatiador
escreve no arquivo. Funciona com PrusaSlicer/SuperSlicer, OrcaSlicer, Bambu
Studio, Cura e Simplify3D; multimaterial vira uma linha por rolo, casada pelo
material quando você tem o filamento certo cadastrado.

O arquivo **não sobe para o servidor**: a leitura é no navegador e só as duas
pontas do arquivo são lidas, então um G-code de 200 MB é processado na hora.

Duas ressalvas honestas:

- **Cura não informa gramas**, só o comprimento em metros. A conversão usa a
  densidade do rolo (ou a típica do material) e diâmetro de 1,75 mm — é
  estimativa, e a tela avisa. Pesar a peça é mais exato.
- **3MF do PrusaSlicer é só o projeto**, sem tempo nem gramas. Exporte o G-code.
  O 3MF fatiado do Bambu/Orca funciona, esse traz tudo.

O reconhecimento é por expressão regular sobre o texto que cada programa
escreve, então há fixtures dos cinco formatos:

```bash
npm run test:fatiado
```

## Preço de venda

Na tela do projeto, o painel de preço parte do custo consolidado e chega no
valor a cobrar por um de três caminhos: **margem desejada** (% do preço),
**markup** (% sobre o custo) ou um **preço que você escolheu** — e mostra o que
sobra em cada caso.

Markup e margem não são a mesma conta: "custo + 40%" deixa 28,6% de margem, e
quem quer 40% de margem tem de cobrar custo ÷ 0,6, um markup de 66,7%. O painel
mostra a conversão dos dois lados para não haver dúvida.

Também entram na conta a taxa da plataforma (que fica com uma fatia do **preço**,
não do custo), a taxa fixa por venda e a embalagem. Com isso aparece a margem
**líquida** e o **preço mínimo** — abaixo dele a venda dá prejuízo. Os padrões
ficam nas Configurações; no painel dá para mexer em tudo sem alterá-los, porque
cada canal de venda cobra o seu.

O arredondamento (real inteiro, terminar em ,90, dezena) é sempre para cima:
para baixo seria dar desconto justo depois de calcular a margem com cuidado.

## Produtos: o catálogo

O projeto sempre soube o custo de **um lote**. O que ele não sabia é que "Vaso
espiral" e "Vaso espiral (2º lote)" são a mesma coisa na hora de vender —
cada um tinha seu preço de tabela e sua prateleira, e "quantos vasos eu tenho?"
só tinha resposta somando projetos na mão.

O **produto** é o item de catálogo; o projeto vira **ordem de produção** dele. A
divisão é essa:

```
Projeto  quanto custou ESTE lote          (impressões + peças + mão de obra)
Produto  quanto custa uma unidade         (média ponderada dos lotes)
         quantas eu tenho                 (produzidas nas ordens − vendidas)
         por quanto eu vendo              (preço de tabela)
```

**O custo é média ponderada**: custo de todos os lotes ÷ peças de todos os
lotes. Não é a média das médias — três peças a R$10 e uma a R$20 dão R$12,50,
não R$15. Com ela tanto faz de qual lote a peça saiu, que é o que permite vender
sem escolher lote nenhum. Um lote que falhou inteiro continua somando custo sem
somar peça, então perder um lote encarece a unidade — foi o que aconteceu. Ao
lado da média aparece a **faixa** (o lote mais barato e o mais caro), para ela
não esconder lotes muito diferentes entre si.

Para montar o catálogo há três caminhos: criar o produto na tela **Produtos**,
usar o botão **Virar produto** no projeto (leva nome, descrição e preço junto)
ou aceitar a sugestão de **agrupar projetos de mesmo nome**, que é o caso de
quem já tem meses de lotes repetidos.

**Vender pelo produto** não escolhe lote: a linha do pedido aponta para o item
de catálogo e congela a média das ordens. É a média ponderada que torna isso
possível — se o custo dependesse do lote, seria preciso escolher um. Vender pela
tela de um projeto que é ordem de produção também funciona e grava as duas
pontas (o produto que saiu e o lote de onde veio), com exatamente o mesmo custo
congelado: o caminho escolhido não pode mudar o lucro.

Na lista de itens do pedido, um projeto que já é ordem de produção **não
aparece** — quem o representa ali é o produto dele. Aparecem os produtos, os
projetos que ainda não entraram no catálogo e a opção de item avulso.

Nada disso é obrigatório. **Projeto solto continua funcionando como antes**, com
custo, preço e estoque próprios — inclusive o atalho "Vender" da lista de
impressões, que não passa a exigir cadastro de produto.

Descontinuar um produto tira ele das listas do dia a dia e mantém o histórico:
o pedido de março vendeu algo que hoje não se faz mais, e sumir com o produto
não desfaz aquela venda. Excluir também não apaga nada — as ordens de produção
voltam a ser projetos soltos e as vendas seguem com o nome e o custo congelados.

## Vendas

O card de vendas do projeto resolve o caso simples: saíram N unidades daquela
peça, por tal preço, em tal canal. A tela **Vendas** é a visão de todos os
pedidos, com filtro por período, situação, canal, projeto e busca por comprador
ou item — e o rodapé mostra receita, taxas, custo, lucro e margem **daquele
recorte**, mais quanto ainda está para cair na conta.

Um pedido leva itens de projetos diferentes: um vaso e dois chaveiros para o
mesmo cliente, com R$ 22 de postagem. Por isso o que é do envio (data, canal,
comprador, frete, desconto, taxas) fica no cabeçalho e o que é da peça (projeto,
quantidade, preço) fica na linha. O frete e as taxas são **rateados entre as
linhas** proporcionalmente ao valor de cada uma, com o centavo que sobra indo
para a maior fração perdida — assim o lucro por projeto sempre fecha com o lucro
do pedido, sem os dois ou três centavos de diferença que arruínam uma
conferência.

O funil vai de reservado a entregue, com cancelado e devolvido de fora do
faturamento. **Reservado ocupa estoque mas não fatura**: a peça está separada
para alguém, o dinheiro não entrou. Cancelar devolve as unidades à prateleira
sem estorno nenhum, porque o estoque de peças prontas é derivado (o que se
imprimiu menos o que saiu), não uma tabela para manter em dia.

Vender mais do que se imprimiu **avisa e não bloqueia** — é encomenda paga antes
de produzir, ou uma contagem de peças errada em alguma impressão. O aviso diz
qual projeto e quantas faltam.

Nem tudo que sai pela porta veio de um projeto: uma linha do pedido pode ser um
**item avulso** — revenda, brinde, a peça de terceiro que foi junto no mesmo
frete. Ali o nome e o custo são digitados, porque não há projeto de onde
lê-los; é a única exceção à regra de que o custo congelado vem do servidor, e a
tela avisa quando o avulso fica com custo zero.

**Vendeu uma impressão que não está em projeto nenhum?** A lista de impressões
tem o botão **Vender**: ele cria o projeto com o nome da impressão, já vinculada,
e abre o formulário de venda com o custo por peça vindo dela. O projeto continua
ali por baixo de propósito — é ele que soma impressão + peças compradas + mão de
obra, é dele que sai o custo congelado na venda e é nele que mora o estoque de
peças prontas. O atalho encurta o caminho sem dar à venda um segundo dono do
custo, e depois o projeto é um projeto normal: aceita mais impressões, peças e o
painel de preço.

## Encomendas, devolução e o dinheiro que ainda não caiu

**Prazo.** Um pedido pode ter data prometida. Enquanto ele não é entregue, a
lista mostra "entrega em 3 dias" ou "atrasada há 2", o painel monta a fila das
encomendas em aberto e o filtro `?entrega=atrasadas` traz só o que estourou.
Prazo em branco é o normal — a maioria das vendas é pronta-entrega, e preencher
por padrão encheria a tela de atrasos que ninguém prometeu. Nas Configurações dá
para definir um prazo sugerido para quem vive de encomenda.

**Devolução.** Marcar `devolvido` tira a venda do faturamento, mas o gasto
continuou existindo: o filamento queimou, a postagem de ida foi paga e a taxa da
plataforma costuma ficar retida. O painel de devolução pergunta três coisas — a
peça voltou vendável? a taxa foi estornada? quanto custou o frete de volta? — e
apura o prejuízo com elas:

```
prejuízo = custo da peça [se não voltou] + embalagem e postagem
         + taxa retida [se não estornada] + custo da devolução
```

O imposto não entra: receita estornada não é receita tributável. E o prejuízo
fica **ao lado** do lucro, não dentro dele: devolução não é venda com lucro
negativo, é venda desfeita com gasto que ficou. Quem quer os dois juntos olha o
**resultado** (lucro menos devoluções), que aparece no rodapé da lista e no
painel. A peça que voltou quebrada **não** volta para o estoque — ela sumiu
igual a uma vendida.

**Recebimento.** Toda venda em aberto ganha uma previsão de quando o dinheiro
cai (data do pedido + D+30, configurável). Com ela, "a receber" passa a ter
vencimento: a lista mostra "recebimento atrasado há 10 dias", o rodapé separa
quanto do total já venceu e o painel avisa na entrada. Pedido sem previsão fica
em "a receber" e nunca atrasa — não dá para atrasar sem uma data combinada.

## Painel financeiro

Quem vende ganha a segunda metade do **Painel**: receita, lucro líquido, margem
realizada e ticket médio, o gráfico de **receita × custo mês a mês** e o ranking
de canais — quanto cada um faturou e com que margem sobrou. Clicar no canal abre
a tela de vendas já filtrada nele, com exatamente os mesmos números.

Os dois gráficos mensais ficam lado a lado e **não se subtraem**. O de cima é o
que se gastou *imprimindo* no mês; o de baixo, o que se *vendeu* — e a peça que
saiu em maio pode ter sido impressa em janeiro. No gráfico de vendas a barra da
esquerda é o que o comprador pagou e a da direita é tudo que saiu (custo das
peças embaixo, taxas e imposto em cima); a distância entre as duas é o lucro, que
a linha repete porque diferença de altura é difícil de medir a olho, ainda mais
quando é negativa.

Ao lado do valor parado em rolos aparece o **valor parado em peças prontas**: o
que já foi impresso e ainda não saiu, avaliado a custo, com o quanto isso viraria
pelo preço de tabela como nota ao lado — um é dinheiro que já saiu do bolso, o
outro é intenção de venda.

O **mais vendidos** e esse valor parado ficam no grão de quem tem prateleira: o
produto quando existe, o projeto solto quando não. Regrupar não muda o total (a
soma das ordens de um produto é a soma dos projetos dele), muda de quem é a
pergunta. O ranking **não fecha com a receita total** de propósito: item avulso
não tem catálogo nem prateleira para entrar nele, e a tela mostra quanto ficou
de fora em vez de deixar a conta não bater em silêncio.

Ticket médio e margem dividem só pelo que **fatura**. Um orçamento reservado e um
pedido cancelado continuam na lista de vendas, mas ficam fora dessas médias: eles
derrubariam o ticket sem nunca ter entrado um centavo.

## Preços de filamento

A tela **Preços** monta o histórico de compra a partir dos rolos cadastrados —
cada rolo é uma compra, não existe lançamento em dobro. Mostra o R$/kg pago ao
longo do tempo por fornecedor, média/menor/maior por loja e material, quanto a
última compra variou em relação às anteriores e qual loja vem cobrando menos.

Os valores são por quilo e **com o frete rateado**: é a única forma de comparar
uma loja barata com frete caro e uma loja cara com frete grátis. Ao cadastrar um
rolo novo, o formulário já diz quanto você costuma pagar naquele material e se a
compra atual está acima ou abaixo da sua média.

## Dinheiro no código

- **Valores** (o que foi pago, o que custou) são `Int` em **centavos**, com
  sufixo `Cents` no schema.
- **Taxas por unidade** (R$/kWh, R$/g, R$/un) são `Float` em **reais**, porque
  precisam de precisão sub-centavo — 500 parafusos por R$12 dão R$0,024 cada.
- O arredondamento acontece uma vez só, no total.

Nunca some dinheiro em float: `0.1 + 0.2 !== 0.3` acumula erro visível depois de
algumas centenas de registros.

## Filtros e export

Cada listagem tem sua barra de filtros e o recorte fica na URL, então dá para
salvar o link de "tudo que falhou em PETG neste ano". O botão **Exportar CSV**
baixa exatamente a lista que está na tela, com separador `;` e vírgula decimal
— abre direto no Excel em português, sem passar pelo assistente de importação.

## Backup

O banco inteiro é o arquivo `dev.db` na raiz. As **Configurações** cuidam disso:
quando você abre o Calc3D e a última cópia já tem mais de um dia, uma nova é
gerada em `backups/` (as 10 mais recentes ficam guardadas). Também dá para
gerar na hora, baixar pelo navegador ou apagar as antigas.

A cópia é feita com `VACUUM INTO`, não com `cp`. O SQLite roda em modo WAL:
escritas recentes ficam no `dev.db-wal`, e copiar só o `dev.db` produziria um
arquivo válido e desatualizado sem avisar.

Para restaurar: pare o servidor, renomeie o backup para `dev.db` na raiz e suba
de novo. As fotos ficam fora do banco, em `public/uploads` — se o backup for
para outra máquina, leve a pasta junto.

## Estrutura

```
prisma/schema.prisma      modelos + regra monetária
src/lib/custo.ts          motor de cálculo (puro — roda no cliente e no servidor)
src/lib/preco.ts          preço de venda: margem, markup, taxas, arredondamento
src/lib/venda.ts          resultado do pedido: rateio, funil, estoque de acabados,
                          prejuízo de devolução, prazos de entrega e recebimento,
                          totais do recorte e ranking por canal
src/lib/produto.ts        catálogo: média ponderada dos lotes, estoque somado,
                          de qual produto é cada linha de venda, para onde a
                          linha do pedido aponta e quem manda no preço de tabela
src/lib/pasta.ts          leitura da Modelagem3d: o que é novo, mudou ou sumiu
src/lib/tresmf.ts         3MF do Bambu: tempo, gramas por cor e pausa, miniatura
src/lib/rolos.ts          qual rolo casa com a cor do fatiador
src/lib/nomes.ts          nome legível, categoria e busca sem acento
src/lib/fila.ts           regras da fila (puro) e custo previsto
src/lib/confirmar.ts      responder um item da fila e enfileirar
src/lib/registro.ts       gravar, corrigir e desfazer impressão, com o estoque
src/lib/catalogo.ts       leituras prontas do Início, Catálogo e Listas
src/lib/fatiado.ts        leitura de .gcode/.3mf (roda no navegador)
src/lib/zip.ts            leitor mínimo de ZIP, porque o 3MF é um ZIP
src/lib/historicoPreco.ts série de preço de filamento derivada dos rolos
src/lib/money.ts          centavos <-> BRL, parsing de "12,50" / "3:30"
src/lib/queries.ts        leituras do painel (gasto e financeiro) e dos projetos
src/lib/filtros.ts        filtros da URL, compartilhados entre telas e export
src/lib/csv.ts            CSV no formato que o Excel pt-BR entende
src/lib/backup.ts         cópias do banco via VACUUM INTO
src/lib/upload.ts         fotos em public/uploads
src/lib/cores.ts          cores dos gráficos e das barras de custo
src/actions/              server actions (mutações)
src/components/           UI e formulários
src/app/catalogo/         grade de modelos e a ficha de cada um
src/app/listas/           listas do que imprimir
src/app/recuperar/        resposta em lote dos arquivos antigos
src/app/vendas/           lista de pedidos com filtros e o pedido multi-item
src/app/produtos/         catálogo e a tela do produto
src/app/api/              downloads: /api/export/<lista>, /api/backup/<arquivo>
src/app/                  rotas
scripts/teste-fatiado.mjs fixtures dos formatos de G-code/3MF
scripts/teste-venda.mjs   conferência do rateio e das fórmulas de venda
scripts/teste-produto.mjs conferência da média ponderada e do vínculo produto↔venda
scripts/teste-tresmf.mjs  conferência do 3MF, das cores e dos nomes
scripts/teste-fila.mjs    da pasta ao estoque, num banco e numa pasta temporários
scripts/copiar-banco.mjs  cópia consistente do banco, usada pelo atalho
scripts/resolver-ts.mjs   hook que deixa o Node puro resolver import sem extensão
```

O `custo.ts` não importa nada de servidor de propósito: o formulário usa as
mesmas funções que a gravação, então a tela e o banco nunca discordam. O
`preco.ts`, o `venda.ts` e o `fatiado.ts` seguem a mesma regra.

As contas de venda têm teste próprio, porque rateio é o tipo de código que
passa em três exemplos escolhidos a dedo e erra no quarto real:

```bash
npm run test:venda
```

E as do catálogo também, pelo mesmo motivo: a média ponderada dá o mesmo número
que a média das médias justamente nos exemplos fáceis, a regra de qual venda
pertence a qual produto tem duas pontas (o produto carimbado na linha e o
projeto que é ordem de produção) que não podem contar em dobro, e o valor que
identifica o item na linha do pedido é escrito por um lado e lido por outro —
um prefixo trocado viraria venda avulsa de custo zero, sem erro nenhum:

```bash
npm run test:produto
```

## Roadmap

Veja [PLANO.md](PLANO.md). Implementado: Fases 1 a 4, 5.1/5.2/5.3/5.4
(controle de vendas, tela de pedidos, painel financeiro e encomendas), 6.1/6.2
(catálogo de produtos e venda pelo catálogo) e 7.1 (leitura da pasta, fila,
catálogo de modelos e listas). Faltam 7.2 (impressora) e 7.3 (variações).

A **calculadora rápida** ficou de fora — na prática o import de G-code cobre o
caso: joga-se o arquivo no formulário, o custo aparece, e não salvar equivale a
ter simulado.
