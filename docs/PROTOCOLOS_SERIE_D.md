# Roadmap da Série D — Evolução Arquitetural e Operacional do Juntô

Documento oficial de referência dos protocolos da **Série D (Roadmap Oficial de 16 Etapas)**, mantendo o núcleo v2.3 (**Caixa Único · Cascata 60/30/10 · Zero-Surveillance Allowance · Escudo 4–10 meses**) com identidade **Neo-Gótico Dark Fintech** (`#1E2024` / `#26292E` / `#2F333A` / `#383D47` + `--accent-primary: #56F09A` + `--accent-secondary: #7182E3`).

---

## Mapa Oficial das 16 Etapas

| Etapa | Protocolo | Escopo Principal | Status |
| :--- | :--- | :--- | :--- |
| **Etapa 1** | **D.0 — Base** | Conserto integral do sistema de convite/fusão do casal 100% client-side (`/couple_invites` + `/households/{hid}` + migração atômica sem perda de dados), blindagem das regras de segurança e expurgo total de avatares em favor de monogramas tipográficos (`<PartnerMonogram />`). | Concluída |
| **Etapa 2** | **D.0 (UI) + D.6 (Fundação)** | Novo Topo Executivo da Home em hierarquia de 3 segundos e Seletor de Lente Global (`Nós` vs. `Meu Espaço`) sincronizado entre Home, Extrato e Plantões com isolamento de carteira privada. | Concluída |
| **Etapa 3** | **D.1–D.6 — Schema & Regras Unificadas** | Congelamento retrocompatível do contrato de dados v2.4 (`finance.ts`, `sync.ts`, `v23Firestore.ts`, `v23Persistence.ts`, `entitySync.ts`, `coupleSnapshot.ts`) e regras Firestore blindadas para coleções do household e carteiras privadas por UID. | Concluída |
| **Etapa 4** | **D.1 (Engine) — Motor Tributário Médico 2026** | Motor puro `taxShiftEngine.ts` com regras vigentes de 2026 (`scholarship_exempt`, `pf_rpa` com INSS/IRRF/ISS, `pj_simples_anexo3`, `pj_simples_anexo5`, `pj_lucro_presumido`), cofre fiscal para não-retidos, ciclo de recebíveis (`disputed`, `overdue`, `defaulted`) e saneamento de seletores no `FinanceContext`. | Concluída |
| **Etapa 5** | **D.0 / D.3 — Liquidez Real-Time & Cascata Guiada** | Separação explícita entre base orçamentária (`Bolo Total do Mês`), execução acumulada (`Já Alocado / Gasto`) e saldo líquido em caixa (`Livre na Conta Agora`), nova Home limpa com Hero Executivo em 3 colunas + Roteiro da Cascata em 4 passos acionáveis e reatividade imediata cross-abas. | Concluída |
| **Etapa 6** | **D.0 Fix — Caixa Zero, Reset Sem Fantasmas & CRUD de Aportes** | Saneamento completo de contas zeradas sem mesada ou alertas fantasmas, expurgo total local e nuvem ao zerar conta (`purgeAllHouseholdAndUserData`), e edição/exclusão completa de aportes com estorno em cascata. | Concluída |
| **Etapa 7** | **C.1 / D.5 (Engine) — Motor Completo de Investimentos 3 Pilares** | Motor `shieldEngine.ts` v2 com roteamento automático trifásico (`<4m`, `4m–10m`, `>=10m`) e fallbacks sem Sonhos, Modo Foco Temporário com auto-saída, protocolo de emergência abaixo do chão de 4m com custo de oportunidade 30a, resgates reais, remanejamento interno entre pilares e contabilidade `Principal vs. Juros` até 50 anos. | Concluída |
| **Etapa 8** | **D.0 Fix / C.1 — CRUD Resiliente de Aportes & Motor Pote Único + Acelerador** | Conserto definitivo da exclusão/edição de aportes com fallback para cofres migrados e estorno em `principal` + `yield`, além do motor de Pote Único de Liquidez Diária (`calculateUnifiedPotSummary` e `recordUnifiedPotMarkToMarket`) com estratégia de aceleração de objetivos (`accelerate_dreams`, `shield_first`, `proportional`). | Concluída |
| **Etapa 9** | **C.1 / D.5 (UI) — Nova Aba Investimentos (`GoalsScreen.tsx` v2) & Simulador 50 Anos** | Nova interface `GoalsScreen.tsx` v2 com Hero do Pote Único (`Saldo Consolidado`), fatias virtuais dos 3 Pilares, marcação a mercado mensal unificada, remanejamento interno sem interferência no fluxo mensal, resgates com trava de emergência e simulador patrimonial em 10/20/30/50 anos. | Planejado |
| **Etapa 10** | **D.1 (UI) — Nova Aba Plantões Médicos & Cofre da Receita** | Nova tela de Plantões Médicos conectada ao `taxShiftEngine.ts`, pré-visualização instantânea de líquido vs. provisão do Cofre da Receita, gestão de glosas/atrasos/calotes e reconciliação de repasses. | Planejado |
| **Etapa 11** | **D.2 — Cartões por Competência de Fatura & Parcelas v2.4** | Fechamento/vencimento de faturas por cartão, atribuição automática de `billingCycleId` e controle de limite em 10–20% da renda 3M. | Planejado |
| **Etapa 12** | **D.2 / D.5 — Custos da Carreira Médica `1/12` & Co-Assinatura** | Provisionamento mensal `1/12` de despesas anuais médicas (CRM, RQE, seguros, congressos PJ/PF) e fluxo de aprovação bilateral (`rule_proposals`) no household. | Planejado |
| **Etapa 13** | **D.3 — Ritmo `Safe-to-Spend` & Auto-Balanceamento** | Velocímetro diário de gasto seguro nos envelopes variáveis (`Compra do Mês`, `Rotina`, `Buffer`) com sugestão automática de rebalanceamento dentro do teto de 60%. | Planejado |
| **Etapa 14** | **D.4 — Sazonalidade & Calendário `Vacas Magras vs. Gordas`** | Mapa preditivo de 6–12 meses destacando meses de baixa liquidez ou concentração de despesas anuais versus ciclos de alta densidade de plantões. | Planejado |
| **Etapa 15** | **D.6 — `Meu Espaço` Avançado & Integração Cross-Abas** | Consolidação completa da visão `Meu Espaço`, equalização de custódia bancária entre contas do casal sem rateio punitivo e auditoria E2E no Emulator. | Planejado |
| **Etapa 16** | **Hardening Final & Release Candidate v2.4** | Polimento de acessibilidade, performance, offline/PWA e validação final de build e regras para produção. | Planejado |

---

## Invariantes Arquiteturais Permanentes
1. **Pareamento 100% Client-Side:** Sem backend Node/Express. Toda criação de household, convite `JNT-XXXX`, validação e fusão atômica ocorre via Firestore Client SDK com `firestore.rules`.
2. **Separação Base Orçamentária vs. Caixa Vivo:** `Bolo Total do Mês` (`newNetIncome + previousMonthCarryOver`) é a base fixa da cascata; `Livre na Conta Agora` (`max(0, totalMonthPool - totalAllocatedOrSpent)`) reflete exclusivamente o dinheiro ainda disponível na conta após metas já aportadas, gastos reais de Estrutura, mesadas e cofre fiscal.
3. **Zero-Surveillance Allowance:** `/users/{uid}/allowance_wallets` e `/users/{uid}/allowance_expenses` permanecem estritamente isolados por `uid` antes, durante e após a fusão do casal.
4. **Identidade Limpa:** Sem avatares ilustrados; parceiros são representados por `<PartnerMonogram />` e pela marca oficial `<JuntoLogo />`.
