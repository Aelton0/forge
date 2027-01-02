# Sincronização Forge ↔ Google Sheets

Este guia explica como conectar o **Forge** à sua planilha do Google Sheets (**Planejamento de Treino e Nutrição — Aelton**) com sincronização **bidirecional 1:1**:

- **Planilha → App (Pull):** o app lê as abas `Treino Semanal`, `Dieta & Macros` e a semana atual em `Acompanhamento`. Se a IA adicionar exercícios, refeições ou colunas novas (ex.: `Cadência`, `Fibras (g)`), o app absorve tudo automaticamente sem quebrar.
- **App → Planilha (Push):** o app preenche **apenas as células azuis** de `Diário de Cargas` (`Carga` e `Reps`), atualiza `Dieta (%)` e `Treino (/5)` da semana correspondente em `Acompanhamento`, e gera 3 abas espelho somente-leitura para a IA: `Forge_Treinos_Log`, `Forge_Dieta_Log` e `Forge_Estado_Atual`.

---

## 1. Instalar o Apps Script na planilha

1. Abra sua planilha no Google Sheets.
2. Clique em **Extensões → Apps Script**.
3. Apague o conteúdo padrão do arquivo `Código.gs` e cole o conteúdo completo de [`scripts/google-apps-script/Code.gs`](../scripts/google-apps-script/Code.gs).
4. Salve o projeto (`Ctrl+S`).
5. No menu superior do editor do Apps Script, selecione a função **`setupSyncToken`** e clique em **Executar**.
   - Autorize o acesso quando o Google solicitar.
   - Abra **Registro de execução** (ou **Configurações do Projeto → Propriedades do Script**) e copie o valor de **`FORGE_SYNC_TOKEN`**.

---

## 2. Publicar como App da Web

1. No editor do Apps Script, clique em **Implantar → Nova implantação**.
2. Em **Selecionar tipo**, escolha **App da Web**.
3. Configure:
   - **Executar como:** `Você` (sua conta Google)
   - **Quem pode acessar:** `Qualquer pessoa` *(o acesso continua protegido pelo `FORGE_SYNC_TOKEN`)*
4. Clique em **Implantar** e copie a **URL do app da Web** (`https://script.google.com/macros/s/.../exec`).

> **Importante:** sempre que você editar o `Code.gs` no futuro, crie uma **Nova versão** em *Gerenciar implantações* para que a URL passe a usar o código atualizado.

---

## 3. Configurar no Forge

1. Abra o **Forge** e vá na aba **Ajustes**.
2. Na seção **Sincronização Google Sheets**:
   - Cole a **URL do Web App**.
   - Cole o **Token secreto** (`FORGE_SYNC_TOKEN`).
   - Toque em **Salvar configuração**.
3. Ative **Sincronização automática** se quiser que o app envie treinos, refeições e água em segundo plano assim que houver internet.
4. Toque em **Puxar plano** para trazer o plano atual da planilha (ou **Enviar agora** para testar o envio).

---

## 4. Regras para a sua IA (copie e cole no prompt dela)

```text
Você pode editar livremente as abas "Treino Semanal", "Dieta & Macros" e "Resumo & Metas", inclusive adicionando novos exercícios, novas refeições ou novas colunas nas tabelas.
Apenas siga estas regras para manter a sincronização 1:1 com o app Forge:
1. Não apague nem mescle as linhas de cabeçalho das tabelas (# | Exercício | ... e Refeição / Horário | ...).
2. Mantenha cada novo treino com o título no formato "NOME DO TREINO — Descrição" e as linhas de subtotal das refeições começando com "Subtotal — Nome da Refeição (HH:MM)".
3. Não edite as abas "Forge_Treinos_Log", "Forge_Dieta_Log" e "Forge_Estado_Atual" — elas são geradas automaticamente pelo app para você consultar a execução diária do usuário.
```
