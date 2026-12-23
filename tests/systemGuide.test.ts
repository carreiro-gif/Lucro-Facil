import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SYSTEM_GUIDE, buildXandeSystemInstruction } from '../knowledge/systemGuide.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const guideText = JSON.stringify(SYSTEM_GUIDE);

describe('Base única Xande + Ajuda (systemGuide)', () => {
  it('cobre as frentes atuais do sistema', () => {
    for (const term of [
      'Raio-X do Cardápio', 'Burros de Carga', 'Produto Alavanca', 'CUSTOS FIXOS (CFI)',
      'Editar bandeiras e taxas', 'compor a margem', 'Importar texto', 'planilha',
      'parcelas sem limite', 'despesas sugeridas', 'Foto do lanche', 'Brendi',
      'Ponto de Equilíbrio', 'Oferta Chamariz', 'multi', 'mascote', 'passar o mouse',
      'Relatório Xande', 'prioridades ordenadas', 'plano de ação', 'diagnóstico em 30 segundos',
      'confirmar', 'contrato', 'Cupom Inteligente', 'frete', 'campanha', 'parecer do Xande'
    ]) {
      assert.ok(guideText.toLowerCase().includes(term.toLowerCase()), `termo ausente na base: ${term}`);
    }
  });

  it('todo artigo tem resumo, passo a passo e palavras de busca', () => {
    const ids = new Set<string>();
    for (const section of SYSTEM_GUIDE) {
      assert.ok(section.articles.length >= 1);
      for (const a of section.articles) {
        assert.equal(ids.has(a.id), false, `id duplicado ${a.id}`);
        ids.add(a.id);
        assert.ok(a.summary.length > 40, a.id);
        assert.ok(a.steps.length >= 3, a.id);
        assert.ok(a.keywords.length > 5, a.id);
      }
    }
  });

  it('instrução do Xande manda não inventar e orientar suporte humano', () => {
    const instruction = buildXandeSystemInstruction();
    assert.match(instruction, /NUNCA invente/);
    assert.match(instruction, /suporte humano/);
    assert.match(instruction, /passo a passo/);
    assert.ok(instruction.length < 95000, 'instrução cabe no limite da API de chat');
  });

  it('Xande e Ajuda leem da mesma base', () => {
    const chat = fs.readFileSync(path.join(root, 'components/FloatingChat.tsx'), 'utf8');
    const help = fs.readFileSync(path.join(root, 'pages/Help.tsx'), 'utf8');
    assert.match(chat, /knowledge\/systemGuide/);
    assert.match(help, /knowledge\/systemGuide/);
    assert.doesNotMatch(chat + help, /Ofertas Inteligentes|Lucro Fácil/);
  });

  it('regra de atualização registrada no AGENTS.md', () => {
    const agents = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');
    assert.match(agents, /knowledge\/systemGuide\.ts/);
    assert.match(agents, /toda mudança no sistema/i);
  });
});
