# Roadmap da Série D — Evolução Arquitetural e Operacional do Juntô

Documento oficial de referência dos protocolos da **Série D (Etapas 1 a 10)**, mantendo o núcleo v2.3 (**Caixa Único · Cascata 60/30/10 · Zero-Surveillance Allowance · Escudo 4–10 meses**) com identidade **Neo-Gótico Dark Fintech** (`#1E2024` / `#26292E` / `#2F333A` / `#383D47` + `--accent-primary: #56F09A` + `--accent-secondary: #7182E3`).

---

## Mapa dos Protocolos D.0 – D.6

| Etapa | Protocolo | Escopo Principal | Status |
| :--- | :--- | :--- | :--- |
| **Etapa 1** | **D.0 — Base** | Conserto integral do sistema de convite/fusão do casal 100% client-side (`/couple_invites` + `/households/{hid}` + migração atômica sem perda de dados), blindagem das regras de segurança e expurgo total de avatares em favor de monogramas tipográficos (`<PartnerMonogram />`). | Em execução |
| **Etapa 2** | **D.1 — Importação Bancária Inteligente** | Refino do parser OFX/CSV para faturas de cartão e extratos bancários com detecção automática de Pix interno entre CPFs/nomes do casal (`memberTaxIds`), deduplicação por `importHash` e triagem em 1 toque para Casa, Dos Dois ou Só Minha. | Planejado |
| **Etapa 3** | **D.2 — Reconciliação de Plantões & Previsibilidade Médica** | Vinculação automática entre lançamentos bancários de plantões e registros em `households/{hid}/shifts`, distinguindo competência (`shiftDate`) de liquidação real (`paidAt`) e calibrando a renda de referência 3M. | Planejado |
| **Etapa 4** | **D.3 — Governança da Cascata & Travas Mensais** | Auditoria em tempo real dos tetos (30% Moradia, 60% Estrutura, 10–20% Parcelas), reequilíbrio guiado entre os 6 envelopes e registro histórico imutável em `budget_cycles/{yyyy_mm}`. | Planejado |
| **Etapa 5** | **D.4 — Mesada Híbrida & Programas a Dois** | Aperfeiçoamento da Onda 1 (Piso) vs. Onda 2 (Cota Completa), "Enviar Turbo" silencioso sem dívida, divisão 50/50 de `shared_allowance_expenses` e garantia matemática de privacidade por UID. | Planejado |
| **Etapa 6** | **D.5 — Motor dos 3 Pilares & Simulador Patrimonial** | Evolução do Escudo de Segurança (4m Chão Intocável / 10m Tanque Cheio excluindo Fixos Canceláveis), Sonhos & Bens, Patrimônio & Liberdade e simulador "Posso Comprar?". | Planejado |
| **Etapa 7** | **D.6 — Fechamento de Ciclo & Rollover Soberano** | Fluxo guiado de fechamento mensal do Caixa Único: roteamento explícito da sobra (`carry_over` vs. `goals`), rollover automático das carteiras privadas e histórico comparativo Dual-Ledger 6M. | Planejado |
| **Etapa 8** | **D.6+ — Resiliência Offline & Conflitos de Cabeçalho** | Sincronia otimista com rebasamento parcial de conflitos concorrentes, fila segura de reconciliação offline e confirmação explícita de persistência em nuvem. | Planejado |
| **Etapa 9** | **D.6++ — Acessibilidade, Performance & Auditoria Mobile** | Auditoria WCAG AA, alvos táteis `>= 44px`, redução de bundle por rota, microinterações GPU respeitando `motionPreference` (`full` / `subtle` / `static`) e fluidez em PWA mobile. | Planejado |
| **Etapa 10** | **D.6 Final — Hardening de Segurança & Release Candidate** | Auditoria final das Firestore Rules no Emulador, suite integral Vitest + Lint + Typecheck + Build de produção e checklist final de publicação. | Planejado |

---

## Invariantes Arquiteturais Permanentes
1. **Pareamento 100% Client-Side:** Sem backend Node/Express. Toda criação de household, convite `JNT-XXXX`, validação e fusão atômica ocorre via Firestore Client SDK com `firestore.rules`.
2. **Zero-Surveillance Allowance:** `/users/{uid}/allowance_wallets` e `/users/{uid}/allowance_expenses` permanecem estritamente isolados por `uid` antes, durante e após a fusão do casal.
3. **Identidade Limpa:** Sem avatares ilustrados; parceiros são representados por `<PartnerMonogram />` e pela marca oficial `<JuntoLogo />`.
