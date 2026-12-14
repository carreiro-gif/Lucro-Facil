import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  KNOWLEDGE_BASE_VERSION,
  FINANCIAL_RULES,
  TECHNICAL_GLOSSARY,
  OFFICIAL_MODULES,
  HELP_ARTICLES,
  PENDING_DECISIONS
} from './index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

describe('Integridade da Base Oficial de Conhecimento (Etapa 1A)', () => {
  it('deve possuir todos os arquivos obrigatórios dentro de knowledge/', () => {
    const requiredFiles = [
      'version.ts',
      'rules.ts',
      'modules.ts',
      'helpArticles.ts',
      'pendingDecisions.ts',
      'index.ts',
      'knowledge.test.ts'
    ];

    for (const file of requiredFiles) {
      const fullPath = path.join(__dirname, file);
      assert.equal(fs.existsSync(fullPath), true, `Arquivo obrigatório ausente: knowledge/${file}`);
    }
  });

  it('deve manter metadados de versão válidos e regra comprovada de trial de 14 dias', () => {
    assert.ok(KNOWLEDGE_BASE_VERSION.version.length > 0, 'Versão da base deve estar preenchida');
    assert.equal(KNOWLEDGE_BASE_VERSION.systemName, 'Cardápio Blindado');
    assert.equal(
      KNOWLEDGE_BASE_VERSION.validationStatus,
      'VALIDADA_CONTRA_CODIGO_PENDENTE_CONEXAO'
    );
    assert.equal(KNOWLEDGE_BASE_VERSION.trialPolicy.officialTrialDays, 14);
    assert.ok(KNOWLEDGE_BASE_VERSION.trialPolicy.sources.length >= 4);
    assert.match(KNOWLEDGE_BASE_VERSION.trialPolicy.clarificationOn15Days, /Campanha Inteligente/i);
  });

  it('deve garantir unicidade de IDs e ausência de rotas duplicadas nos módulos', () => {
    const ids = new Set<string>();
    const routes = new Set<string>();

    for (const mod of OFFICIAL_MODULES) {
      assert.ok(mod.id.trim().length > 0, 'ID de módulo vazio');
      assert.equal(ids.has(mod.id), false, `ID de módulo duplicado: ${mod.id}`);
      ids.add(mod.id);

      assert.ok(mod.routeTabId.trim().length > 0, `routeTabId vazio em ${mod.id}`);
      assert.equal(routes.has(mod.routeTabId), false, `Rota duplicada: ${mod.routeTabId}`);
      routes.add(mod.routeTabId);

      // Confirma que o arquivo do módulo existe no repositório
      const moduleFilePath = path.join(PROJECT_ROOT, mod.file);
      assert.equal(
        fs.existsSync(moduleFilePath),
        true,
        `Arquivo referenciado pelo módulo ${mod.id} não existe: ${mod.file}`
      );
    }
  });

  it('deve cobrir todos os 26 módulos da Sidebar oficial mais a rota auxiliar plans', () => {
    const expectedSidebarIds = [
      'dashboard',
      'pricing',
      'products',
      'ingredients',
      'combos',
      'categories',
      'smart-offers',
      'buffet-simulator',
      'billing',
      'profit',
      'dna',
      'expenses',
      'variable-costs',
      'break-even',
      'accounts-receivable',
      'xande-report',
      'sales-import',
      'purchase-entry',
      'shopping-list',
      'collaborators',
      'smart-simulator',
      'calculator',
      'integrations',
      'help',
      'my-plan',
      'backup-system'
    ];

    const moduleIds = new Set(OFFICIAL_MODULES.map(m => m.id));
    for (const id of expectedSidebarIds) {
      assert.equal(moduleIds.has(id), true, `Módulo obrigatório da Sidebar ausente: ${id}`);
    }
    assert.equal(moduleIds.has('plans'), true, 'Rota auxiliar plans ausente');
    assert.equal(OFFICIAL_MODULES.length, 27);
  });

  it('deve validar padrão didático completo e referências válidas entre módulos e regras', () => {
    const moduleIds = new Set(OFFICIAL_MODULES.map(m => m.id));
    const ruleIds = new Set(FINANCIAL_RULES.map(r => r.id));

    for (const mod of OFFICIAL_MODULES) {
      assert.ok(mod.whatIs.length > 10, `whatIs incompleto em ${mod.id}`);
      assert.ok(mod.purpose.length > 10, `purpose incompleto em ${mod.id}`);
      assert.ok(mod.whyImportant.length > 10, `whyImportant incompleto em ${mod.id}`);
      assert.ok(mod.requiredFields.length >= 1, `requiredFields vazio em ${mod.id}`);
      assert.ok(mod.howToUse.length >= 1, `howToUse vazio em ${mod.id}`);
      assert.ok(mod.practicalExample.length > 10, `practicalExample incompleto em ${mod.id}`);
      assert.ok(mod.commonErrors.length >= 1, `commonErrors vazio em ${mod.id}`);
      assert.ok(mod.completionCriteria.length >= 1, `completionCriteria vazio em ${mod.id}`);

      for (const relId of mod.relatedModules) {
        assert.equal(
          moduleIds.has(relId),
          true,
          `Módulo ${mod.id} referencia módulo inexistente: ${relId}`
        );
      }

      for (const ruleId of mod.relatedRuleIds) {
        assert.equal(
          ruleIds.has(ruleId),
          true,
          `Módulo ${mod.id} referencia regra inexistente: ${ruleId}`
        );
      }
    }
  });

  it('deve documentar todas as 18 regras financeiras obrigatórias mais a regra de trial', () => {
    const requiredRuleIds = [
      'cmv-tecnico',
      'cmv-real-vendas',
      'perda-percentual-rendimento',
      'conversao-unidades',
      'sub-receitas',
      'cfi-empresa',
      'separacao-juridica-fisica',
      'competencia-despesas-parcelas',
      'precificacao-loja',
      'precificacao-marketplace',
      'combos',
      'margem-contribuicao',
      'ponto-de-equilibrio',
      'lucro-operacional',
      'custos-variaveis',
      'quatro-listas',
      'regua-da-casa',
      'ofertas-inteligentes',
      'trial-sistema-14-dias'
    ];

    const ruleIds = new Set<string>();
    for (const rule of FINANCIAL_RULES) {
      assert.equal(ruleIds.has(rule.id), false, `Regra duplicada: ${rule.id}`);
      ruleIds.add(rule.id);
      assert.ok(rule.codeReferences.length >= 1, `Regra ${rule.id} sem referência de código`);

      for (const ref of rule.codeReferences) {
        const refPath = path.join(PROJECT_ROOT, ref.file);
        assert.equal(
          fs.existsSync(refPath),
          true,
          `Arquivo referenciado na regra ${rule.id} não existe: ${ref.file}`
        );
      }
    }

    for (const reqId of requiredRuleIds) {
      assert.equal(ruleIds.has(reqId), true, `Regra financeira obrigatória ausente: ${reqId}`);
    }

    assert.ok(TECHNICAL_GLOSSARY.length >= 8);
  });

  it('deve registrar todas as 8 pendências obrigatórias da auditoria sem duplicidade', () => {
    const requiredPendingIds = [
      'pend-01-competencia-cfi-vs-pe',
      'pend-02-margem-padrao-0-15-20',
      'pend-03-cfi-vs-calculadoras-locais',
      'pend-04-ausencia-cobertura-vendas-xande',
      'pend-05-ausencia-combos-platformconfig-xande',
      'pend-06-historico-sem-persistencia-e-janela',
      'pend-07-persistencia-futura-por-loja',
      'pend-08-destino-ebook-bonus'
    ];

    const pendingIds = new Set(PENDING_DECISIONS.map(p => p.id));
    assert.equal(pendingIds.size, PENDING_DECISIONS.length, 'Existem IDs duplicados em PENDING_DECISIONS');

    for (const reqId of requiredPendingIds) {
      assert.equal(pendingIds.has(reqId), true, `Pendência obrigatória ausente: ${reqId}`);
    }
  });

  it('deve validar artigos didáticos com referências válidas e sem marca antiga ou termos proibidos', () => {
    const moduleIds = new Set(OFFICIAL_MODULES.map(m => m.id));
    const ruleIds = new Set(FINANCIAL_RULES.map(r => r.id));
    const articleIds = new Set<string>();

    for (const art of HELP_ARTICLES) {
      assert.equal(articleIds.has(art.id), false, `Artigo duplicado: ${art.id}`);
      articleIds.add(art.id);
      assert.ok(art.steps.length >= 2, `Artigo ${art.id} precisa de passos claros`);
      assert.ok(art.practicalExample.length > 10, `Artigo ${art.id} precisa de exemplo prático`);

      for (const mId of art.relatedModuleIds) {
        assert.equal(moduleIds.has(mId), true, `Artigo ${art.id} referencia módulo inválido: ${mId}`);
      }
      for (const rId of art.relatedRuleIds) {
        assert.equal(ruleIds.has(rId), true, `Artigo ${art.id} referencia regra inválida: ${rId}`);
      }
    }

    const knowledgeFiles = ['version.ts', 'rules.ts', 'modules.ts', 'helpArticles.ts', 'pendingDecisions.ts'];
    const forbiddenPattern = /Lucro F[aá]cil|DNA do Lucro|Magno/i;
    for (const f of knowledgeFiles) {
      const content = fs.readFileSync(path.join(__dirname, f), 'utf8');
      assert.equal(
        forbiddenPattern.test(content),
        false,
        `Termo proibido ou marca antiga detectada em knowledge/${f}`
      );
    }
  });

  it('deve manter a regra cfi-empresa fiel ao código (sem divisor 10000 e CURRENT_MONTH exato)', () => {
    const cfiRule = FINANCIAL_RULES.find(r => r.id === 'cfi-empresa');
    assert.ok(cfiRule, 'Regra cfi-empresa não encontrada');
    assert.equal(cfiRule.validationStatus, 'PENDENTE_DE_VALIDACAO');

    const fixedCostComp = cfiRule.components?.find(c => c.name.includes('Custo Fixo'));
    assert.ok(fixedCostComp, 'Componente Custo Fixo (%) ausente em cfi-empresa');
    assert.equal(
      /CURRENT_MONTH.*último mês com receita > 0/i.test(fixedCostComp.meaning),
      false,
      'CURRENT_MONTH não deve ser descrito como último mês com receita > 0'
    );
    assert.match(fixedCostComp.meaning, /mês calendário atual/i);
    assert.match(fixedCostComp.meaning, /currentMonth \|\| new Date\(\)\.toISOString\(\)\.slice\(0, 7\)/);

    const criteriaText = cfiRule.criteriaAndExceptions.join(' ');
    assert.equal(
      /totalExpenses\s*\/\s*10\.?000|utiliza divisor de segurança 10\.?000/i.test(criteriaText),
      false,
      'Regra CFI não pode afirmar existência de divisor totalExpenses / 10000'
    );
    assert.match(criteriaText, /Não existe divisor de segurança 10\.000/i);
    assert.match(criteriaText, /retorna 0 imediatamente/i);
  });

  it('deve descrever shopping-list como planejamento manual por insumo e embalagem (sem explosão de fichas)', () => {
    const shoppingMod = OFFICIAL_MODULES.find(m => m.id === 'shopping-list');
    assert.ok(shoppingMod, 'Módulo shopping-list não encontrado');

    const affirmativeSurface = [
      shoppingMod.whatIs,
      shoppingMod.purpose,
      shoppingMod.whyImportant,
      ...shoppingMod.requiredFields,
      ...shoppingMod.howToUse,
      shoppingMod.practicalExample
    ].join(' ');

    assert.match(affirmativeSurface, /planejamento manual/i);
    assert.match(affirmativeSurface, /embalagens/i);
    assert.equal(
      /explod|previsão de vendas|já considerando perda|produtos vendidos/i.test(affirmativeSurface),
      false,
      'shopping-list não pode afirmar explosão automática de fichas técnicas ou cálculo por previsão de vendas/perdas'
    );
  });

  it('deve localizar platformConfig em Combos > Configurações de Marketplace e não em Dna.tsx', () => {
    const dnaMod = OFFICIAL_MODULES.find(m => m.id === 'dna');
    const combosMod = OFFICIAL_MODULES.find(m => m.id === 'combos');
    const onboardingArt = HELP_ARTICLES.find(a => a.id === 'configuracao-inicial-ordem-correta');

    assert.ok(dnaMod && combosMod && onboardingArt);

    const dnaOwnScope = [dnaMod.whatIs, dnaMod.purpose, ...dnaMod.requiredFields].join(' ');
    assert.equal(
      /platformConfig|iFood|99Food|Keeta/i.test(dnaOwnScope),
      false,
      'Módulo dna não pode afirmar que Dna.tsx configura taxas de iFood, 99Food ou Keeta'
    );
    assert.match(dnaMod.howToUse.join(' '), /Configurações de Marketplace.*Combos/i);

    const combosSurface = [combosMod.whatIs, combosMod.purpose, ...combosMod.howToUse].join(' ');
    assert.match(combosSurface, /Configurações de Marketplace/i);
    assert.match(combosSurface, /platformConfig/i);

    const stepCfi = onboardingArt.steps.find(s => s.includes('CFI da Empresa'));
    assert.ok(stepCfi, 'Passo sobre CFI da Empresa ausente no guia inicial');
    assert.equal(
      /aplicativos|iFood|99Food|Keeta/i.test(stepCfi),
      false,
      'Passo do CFI da Empresa não deve direcionar configuração de taxas dos aplicativos'
    );
    assert.match(onboardingArt.steps.join(' '), /Combos > Configurações de Marketplace/i);
  });

  it('não deve descrever Ofertas Inteligentes como tela de edição do fixedPriceStore de produtos existentes', () => {
    const pricingRule = FINANCIAL_RULES.find(r => r.id === 'precificacao-loja');
    const pricingMod = OFFICIAL_MODULES.find(m => m.id === 'pricing');
    const smartOffersMod = OFFICIAL_MODULES.find(m => m.id === 'smart-offers');
    const pricingArt = HELP_ARTICLES.find(a => a.id === 'precificacao-inversa-e-combos');

    assert.ok(pricingRule && pricingMod && smartOffersMod && pricingArt);

    const joinedAll = [
      ...pricingRule.criteriaAndExceptions,
      ...pricingMod.commonErrors,
      ...smartOffersMod.commonErrors,
      ...pricingArt.alerts
    ].join(' ');

    assert.equal(
      /ocorre nas abas Lucro Atual, Combos ou Ofertas Inteligentes|utilize Lucro Atual, Combos ou Ofertas Inteligentes/i.test(
        joinedAll
      ),
      false,
      'Documentação não deve afirmar que Ofertas Inteligentes edita fixedPriceStore de produtos existentes'
    );
    assert.match(pricingRule.criteriaAndExceptions.join(' '), /Lucro Atual \(Profit\.tsx\)/i);
    assert.match(
      pricingRule.criteriaAndExceptions.join(' '),
      /não oferece edição funcional do preço definitivo de produtos já cadastrados/i
    );
  });

  it('deve documentar getExpenseEffectiveMonth aceitando apenas prefixo YYYY-MM e rejeitando DD/MM/YYYY', () => {
    const rule = FINANCIAL_RULES.find(r => r.id === 'competencia-despesas-parcelas');
    assert.ok(rule, 'Regra competencia-despesas-parcelas não encontrada');

    const text = rule.criteriaAndExceptions.join(' ');
    assert.equal(
      /aceita formatos YYYY-MM-DD ou DD\/MM\/YYYY/i.test(text),
      false,
      'getExpenseEffectiveMonth não pode ser documentado como compatível com DD/MM/YYYY'
    );
    assert.match(text, /exclusivamente.*YYYY-MM/i);
    assert.match(text, /DD\/MM\/YYYY não são aceitos/i);
  });

  it('deve explicitar a particularidade de receita zero na Margem de Contribuição e no Ponto de Equilíbrio', () => {
    const mcRule = FINANCIAL_RULES.find(r => r.id === 'margem-contribuicao');
    const peRule = FINANCIAL_RULES.find(r => r.id === 'ponto-de-equilibrio');
    assert.ok(mcRule && peRule);

    const mcText = mcRule.criteriaAndExceptions.join(' ');
    assert.equal(/fallback seguro/i.test(mcText), false, 'Não classificar comportamento de receita zero como fallback seguro');
    assert.match(mcText, /salesCount === 0 && revenue === 0/);
    assert.match(mcText, /contributionMargin assuma o valor 1/i);
    assert.match(mcText, /contributionMarginPercent recebe 0/i);

    const peText = peRule.criteriaAndExceptions.join(' ');
    assert.match(peText, /revenue === 0 e fixedCosts > 0.*breakEvenValue = fixedCosts/i);
    assert.match(peText, /totalVariableCosts >= revenue > 0/);
  });

  it('deve distinguir AppContext.getProductCMV, cmvEngine.calculateProductCmv e getCmvAvgPercent', () => {
    const cmvRule = FINANCIAL_RULES.find(r => r.id === 'cmv-tecnico');
    assert.ok(cmvRule);

    const text = cmvRule.criteriaAndExceptions.join(' ');
    assert.match(text, /AppContext\.getProductCMV/);
    assert.match(text, /cmvEngine\.calculateProductCmv/);
    assert.match(text, /AppContext\.getCmvAvgPercent/);
    assert.match(text, /4 casas decimais/i);
    assert.match(text, /2 casas decimais/i);
    assert.match(text, /hasValidFicha:\s*false/);
    assert.match(text, /fixedPriceStore > 0/);
  });

  it('deve manter aliases legados sem redirecionamento funcional documentados corretamente e pend-09 fiel', () => {
    for (const id of ['dna', 'shopping-list', 'smart-simulator']) {
      const mod = OFFICIAL_MODULES.find(m => m.id === id);
      assert.ok(mod, `Módulo ${id} não encontrado`);
      assert.ok(mod.legacyAliasNote, `Módulo ${id} deve explicitar legacyAliasNote`);
      assert.match(mod.legacyAliasNote, /(sem|não possui) redirecionamento funcional/i);
      assert.match(mod.commonErrors.join(' '), /não possui redirecionamento funcional em App\.tsx/i);
    }

    const pend09 = PENDING_DECISIONS.find(p => p.id === 'pend-09-codigo-legado-e-rotas-antigas');
    assert.ok(pend09, 'pend-09 não encontrada');
    const evidenceText = pend09.currentCodeEvidence.join(' ');
    assert.equal(
      /linhas 98, 120, 128.*"shopping".*"ifood-simulator"/i.test(evidenceText),
      false,
      'pend-09 não deve atribuir cases shopping/ifood-simulator às linhas 120 e 128 de FloatingChat.tsx'
    );
    assert.match(evidenceText, /linha 98.*cfi/i);
  });
});
