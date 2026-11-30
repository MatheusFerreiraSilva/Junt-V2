# Roadmap da Série D — Evolução Arquitetural e Operacional do Juntô

Documento oficial de referência dos protocolos da **Série D (Roadmap Oficial de 12 Etapas)**, mantendo o núcleo v2.3 (**Caixa Único · Cascata 60/30/10 · Zero-Surveillance Allowance · Escudo 4–10 meses**) com identidade **Neo-Gótico Dark Fintech** (`#1E2024` / `#26292E` / `#2F333A` / `#383D47` + `--accent-primary: #56F09A` + `--accent-secondary: #7182E3`).

---

## Mapa Oficial das 12 Etapas

| Etapa | Protocolo | Escopo Principal | Status |
| :--- | :--- | :--- | :--- |
| **Etapa 1** | **D.0 — Base** | Conserto integral do sistema de convite/fusão do casal 100% client-side (`/couple_invites` + `/households/{hid}` + migração atômica sem perda de dados), blindagem das regras de segurança e expurgo total de avatares em favor de monogramas tipográficos (`<PartnerMonogram />`). | Concluída |
| **Etapa 2** | **D.0 (UI) + D.6 (Fundação)** | Novo Topo Executivo da Home em hierarquia de 3 segundos e Seletor de Lente Global (`Nós` vs. `Meu Espaço`) sincronizado entre Home, Extrato e Plantões com isolamento de carteira privada. | Concluída |
| **Etapa 3** | **D.1–D.6 — Schema & Regras Unificadas** | Congelamento retrocompatível do contrato de dados v2.4 (`finance.ts`, `sync.ts`, `v23Firestore.ts`, `v23Persistence.ts`, `entitySync.ts`, `coupleSnapshot.ts`) e regras Firestore blindadas para coleções do household e carteiras privadas por UID. | Concluída |
| **Etapa 4** | **D.1 (Engine) — Motor Tributário Médico 2026** | Motor puro `taxShiftEngine.ts` com regras vigentes de 2026 (`scholarship_exempt`, `pf_rpa` com INSS/IRRF/ISS, `pj_simples_anexo3`, `pj_simples_anexo5`, `pj_lucro_presumido`), cofre fiscal para não-retidos, ciclo de recebíveis (`disputed`, `overdue`, `defaulted`) e saneamento de seletores no `FinanceContext`. | Concluída |
| **Etapa 5** | **D.0 / D.3 — Liquidez Real-Time & Cascata Guiada** | Separação explícita entre base orçamentária (`Bolo Total do Mês`), execução acumulada (`Já Alocado / Gasto`) e saldo líquido em caixa (`Livre na Conta Agora`), nova Home limpa com Hero Executivo em 3 colunas + Roteiro da Cascata em 4 passos acionáveis e reatividade imediata cross-abas entre aportes em metas/cofrinhos e lançamentos na Estrutura. | Concluída |
| **Etapa 6** | **D.5 (Engine) — Motor Bifásico `Principal vs. Juros`** | Evolução do motor patrimonial para separar aportes de principal, rendimento mensal composto (`monthlyNetYieldRate`), projeções de longo prazo em 50 anos e impacto real de antecipações ou compras no Escudo e na Independência Financeira. | Planejado |
| **Etapa 7** | **D.5 (UI) — UI Investimentos 50 Anos & Simulador Patrimonial** | Interface completa dos 3 Pilares (`Escudo`, `Sonhos & Bens`, `Patrimônio & Liberdade`), projeção interativa em horizonte de até 50 anos com leitura `Principal vs. Juros` e simulador patrimonial integrado ao fluxo mensal. | Planejado |
| **Etapa 8** | **D.1 (UI) — UI Plantões & Calculadora Tributária 2026** | Nova tela de Plantões Médicos conectada ao `taxShiftEngine.ts`, pré-visualização instantânea de líquido vs. provisão do Cofre da Receita, gestão de glosas/atrasos/calotes e reconciliação de repasses. | Planejado |
| **Etapa 9** | **D.2 — Custos Médicos `1/12` & Perfis Inteligentes** | Provisionamento mensal `1/12` de despesas anuais médicas (CRM, RQE, anuidades, seguros, congressos, imposto de renda PJ/PF) e calibração automática de cascata por estágio de carreira do casal. | Planejado |
| **Etapa 10** | **D.3 — Ritmo `Safe-to-Spend` & Auto-Balanceamento** | Velocímetro diário de gasto seguro nos envelopes variáveis (`Compra do Mês`, `Rotina`, `Buffer`) com sugestão automática de rebalanceamento dentro do teto de 60% sem violar metas ou mesada. | Planejado |
| **Etapa 11** | **D.4 — Calendário `Vacas Magras vs. Gordas` & Sazonalidade** | Mapa preditivo de 6–12 meses destacando meses de baixa liquidez ou concentração de despesas anuais versus ciclos de alta densidade de plantões, com reservas sazonais guiadas. | Planejado |
| **Etapa 12** | **D.6 — `Meu Espaço` Avançado, Custódia Bancária & Hardening Final** | Consolidação completa da visão `Meu Espaço`, conciliação de custódia bancária entre contas do casal, auditoria final de regras no Firestore Emulator e release candidate integral. | Planejado |

---

## Invariantes Arquiteturais Permanentes
1. **Pareamento 100% Client-Side:** Sem backend Node/Express. Toda criação de household, convite `JNT-XXXX`, validação e fusão atômica ocorre via Firestore Client SDK com `firestore.rules`.
2. **Separação Base Orçamentária vs. Caixa Vivo:** `Bolo Total do Mês` (`newNetIncome + previousMonthCarryOver`) é a base fixa da cascata; `Livre na Conta Agora` (`max(0, totalMonthPool - totalAllocatedOrSpent)`) reflete exclusivamente o dinheiro ainda disponível na conta após metas já aportadas, gastos reais de Estrutura, mesadas e cofre fiscal.
3. **Zero-Surveillance Allowance:** `/users/{uid}/allowance_wallets` e `/users/{uid}/allowance_expenses` permanecem estritamente isolados por `uid` antes, durante e após a fusão do casal.
4. **Identidade Limpa:** Sem avatares ilustrados; parceiros são representados por `<PartnerMonogram />` e pela marca oficial `<JuntoLogo />`.
