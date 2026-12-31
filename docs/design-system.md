# Forge — Design System Oficial (v2 · Arquitetura Modular: Treino + Dieta)

> **Escopo:** Este documento define a identidade visual, hierarquia, materiais e componentes aprovados para a **arquitetura modular do Forge (Treino + Dieta)**. Módulos futuros como **corrida** e **saúde** seguirão esta mesma estrutura modular.

---

## 1. Identidade & Direção

- **Tema:** *Dark-only* (otimizado para ambiente de treino, alto contraste e conforto visual).
- **Atmosfera:** Fundo *obsidian* profundo (`#040605`) com iluminação cáustica esmeralda/sálvia escultural por trás dos elementos.
- **Símbolo da Marca:** Ícone **Calibrador** preservado em `public/icon.svg` e ícones PWA (`public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png`, `apple-touch-icon.png`).

---

## 2. Atmosfera & Motor Óptico WebGL

CSS puro (`backdrop-filter: blur`) apenas borra o fundo e não dobra a luz como vidro líquido. Para reproduzir o visual com fidelidade em qualquer navegador ou WebView Android:

1. **Cena Cáustica Procedural (`sampleScene`):**
   - Base aveludada `#040605`.
   - Região superior (cabeçalho e faixa semanal) mantida escura com apenas um vinco vertical sutil atrás do dia selecionado.
   - Domo curvo sálvia-esmeralda à esquerda/centro (abaixo da faixa dos dias) + dobra diagonal luminosa com sombra dura imediatamente à direita e crista clara marfim-sálvia.
   - *Dithering* na GPU (`±1.2/255`) para eliminar *banding* em gradientes escuros.
2. **Sincronização DOM → GPU:**
   - Um `<canvas>` único WebGL renderiza em `2×` DPR atrás do conteúdo, lendo as posições dos elementos marcados com `data-gl-glass` via `getBoundingClientRect()` a cada render e evento de `scroll` (`requestAnimationFrame`).
   - Quando WebGL estiver ativo (`body.webgl-active`), os elementos DOM ficam com fundo/borda transparentes, deixando o shader desenhar as superfícies de vidro e mantendo texto, ícones e interações nítidos no DOM.
   - O CSS mantém estilos de vidro equivalentes como *fallback* automático.

---

## 3. Regra dos 2 Materiais (Informação vs. Ação)

A interface separa imediatamente **o que se lê** do **que se toca** pelo tipo de vidro:

| Material | Uso Exclusivo | Comportamento Óptico | Borda | Raio |
| :--- | :--- | :--- | :--- | :--- |
| **Vidro Fosco Denso** (`frosted` / `card`) | Cards de métricas, cards de treino, exercícios, histórico e ajustes | Difusão gaussiana analítica de baixa frequência (`σ ~65px`), zero vazamento de linhas nítidas | **Sem borda** | `16px` (métricas) / `20px` (listas/cards) |
| **Vidro Líquido Cristalino** (`capsule` / `pill` / `circle`) | Controles clicáveis: cápsula do dia ativo, pílulas de ação e botões circulares | Refração física por SDF + leve dispersão cromática RGB | **Borda `1px` anti-aliased** (Fresnel anisotrópico: topo-esq e base-dir mais fortes) | `0.38×` (cápsula 4 cantos) / `50%` (pílulas e círculos) |

---

## 4. Hierarquia Monocromática & Cor de Dados

Toda a UI da v1 é **100% monocromática em branco e prata** (4 níveis de luminância); a cor vive na luz do fundo e nos gráficos:

1. **Branco Puro (`#FFFFFF`):** foco principal — título da tela, número central do aro, barras preenchidas, títulos de seção, nome do item, rótulos de pílulas, aba ativa e dia selecionado.
2. **Branco Suave (`rgba(245, 247, 245, 0.84)`):** valores de leitura rápida nos cards (`48 / 60`, `85%`, `4 recordes`, linha inferior dos cards).
3. **Prata Médio (`rgba(228, 235, 229, 0.64)`):** ícones sólidos de métricas e metadados (`Há 3 dias`, subtítulos).
4. **Cinza Discreto (`rgba(245, 247, 245, 0.42)`):** dias inativos, trilho vazio das barras e placeholders.

- **Verde-Lima (`#9EE838`):** reservado exclusivamente para gráficos de evolução (linha, área e ponto selecionado no **Histórico**) e futuros destaques de dados.
- **Semântico (`#F07C7C`):** apenas confirmações destrutivas (excluir/descartar).

---

## 5. Regra de Ícones

- **Ícones de Métrica e Resumo (`metricFilled`):** sempre **sólidos preenchidos com recortes negativos limpos** em `rgba(228, 235, 229, 0.64)`:
  - Chama central do aro: `32×32px` (viewBox justo `4 1.5 16 17.5`).
  - Cards de métricas: `26×26px` (Treino: `Séries`, `Aderência`, `PRs no mês`; Dieta: `WheatFillIcon` Carbos, `FatFillIcon` Gordura, `ProteinFillIcon` Proteína; Água: `DropFillIcon`).
  - Mini-ícones na linha inferior dos cards de lista: `13×13px` (`MiniDumbbellIcon`, `MiniLayersIcon`, `MiniClockIcon`; Dieta: `MiniWheatIcon`, `MiniFatIcon`, `MiniProteinIcon`).
- **Ícones de Navegação e Ações (`chromeOutline`):** contorno fino (`stroke-width: 1.7–2.0px`) na barra inferior (`NavDumbbellIcon`, `NavDietIcon`, `NavSettingsIcon`), botão de perfil/status, voltar, busca, `+`/`−`, check e play.

---

## 6. Componentes Travados

- **Cabeçalho:** 1 linha limpa (ícone do Forge + `Forge` à esquerda; botão circular cristalino à direita).
- **Faixa Semanal (`weekStrip`):** 7 colunas iguais (`gap: 4px`), sem pontinhos nos dias inativos; dia selecionado em cápsula de vidro líquido **`50×82px`** com **4 cantos arredondados (`0.38×`)**, topo e base mais retos e ponto branco `5px` abaixo do número.
- **Aro Central (`heroRing`):** `192×192px` (`r = 84`), trilha fina `1.2px`, arco branco `#FFFFFF` de `6.5px` e **ponto escuro (`r = 2`, `#080B09`) interno à ponta da barra** (sem brilho externo), flanqueado por 2 estatísticas laterais soltas no fundo.
- **Cards de Métricas (3 colunas):** altura mínima `148px`, `border-radius: 16px`, vidro fosco denso sem borda; ordem fixa: *ícone sólido → título → barra branca `5px` → valor*.
- **Cards de Lista (3 zonas):** `border-radius: 20px`, vidro fosco denso sem borda; *âncora à esquerda* (badge escuro `A/B/C` ou tile de data) → *3 linhas centrais* (meta discreta, título branco, linha com mini-ícones sólidos) → *botão circular cristalino à direita*.
- **Barra Inferior Modular (`bottomNav`):** vidro escuro fosco, abas por módulo (`Treino`, `Dieta`, `Ajustes` — escalável para `Corrida` e `Saúde`), aba ativa em `#FFFFFF` com ponto branco de `4px`.
- **Sub-navegação de Módulo (`moduleSubNav`):** barra horizontal em 3 colunas no topo do módulo; sub-aba ativa em pílula de vidro líquido cristalino (`data-gl-glass="pill"`), inativas em texto prata discreto (`min-height: 40px`).
  - **Treino:** `Painel` · `Exercícios` · `Histórico`
  - **Dieta:** `Hoje` · `Plano` · `Metas`
- **Alvos de Toque:** botões circulares gerais `46px`, steppers de carga/reps no Treino Ativo `52px`, pílulas CTA `min-height: 50px`.

---

## 7. Telas da v2

### Módulo Treino
1. **Painel (Home):** cabeçalho limpo, sub-abas do módulo, faixa semanal, aro central + volume/sequência, 3 cards foscos (`Séries`, `Aderência`, `PRs no mês`), pílula `Novo Treino` e lista `Seus Treinos` com Play direto.
2. **Treino Ativo:** tela focada sem bottom nav; barra superior com voltar, timer em pílula e `Finalizar`; chips de exercícios; card fosco do exercício atual com última sessão e descanso; steppers de Carga e Repetições (`52px`); lista de séries registradas com `Desfazer`; CTA fixo inferior em vidro cristalino.
3. **Exercícios:** busca em pílula fosca, filtros por grupo muscular, cards foscos com PR e atalho circular para o Histórico.
4. **Histórico:** seletor de exercício, KPI split de PR em vidro fosco, gráfico de evolução com linha/área `#9EE838` e lista de sessões recentes com tile de data.

### Módulo Dieta
1. **Hoje:** faixa semanal clicável (`Dom..Sáb`), aro central (`Kcal consumidas` sem `/ target`) flanqueado por `Planejado` e `Restante` (ou `Excedente`), 3 cards foscos (`Carbos`, `Gordura`, `Proteína`), card fosco de **Água** (`DropFillIcon`, barra de progresso e botões `−`/`+` de `250 ml`), pílula `+ Registrar Refeição` para avulsas e listas `Próximas` / `Consumidas hoje` em cards foscos 3-zonas com check circular `46px` em 1 toque.
2. **Plano:** resumo calórico/macros do plano vs. meta diária e cadastro/edição/arquivamento de refeições modelo.
3. **Metas:** configuração das metas diárias (`Kcal`, `Carbos`, `Gordura`, `Proteína`) com estimativa automática de kcal pelos macros (`4×C + 9×G + 4×P`).

### Ajustes
- Cards foscos agrupados para `Treino` (Wake Lock), `Dados & Backup` (pílulas `Exportar` / `Importar` schema v2 retrocompatível com v1) e `Sobre o Forge` (ícone Calibrador + versão + `Verificar atualizações`).

---

## 8. Checklist de Conformidade Visual

- [ ] Fundo cáustico WebGL ativo (com fallback CSS) e `data-gl-glass` nos elementos corretos.
- [ ] Nenhum card de conteúdo/lista possui borda brilhante.
- [ ] Apenas controles clicáveis (`capsule`, `pill`, `circle`) usam vidro líquido cristalino com borda `1px`.
- [ ] UI 100% monocromática branco/prata; `#9EE838` usado apenas no gráfico do Histórico.
- [ ] Cápsula do dia ativo com `50×82px` e 4 cantos (`0.38×`).
- [ ] Ponto da ponta do aro central interno à barra branca (`r = 2`, sem brilho).
- [ ] Todos os ícones de métricas seguem o padrão sólido preenchido (`26–32px` / `13px`).
