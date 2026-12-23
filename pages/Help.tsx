import React, { useState, useMemo } from 'react';
import {
  Search, ChevronDown, BookOpen,
  Sparkles, Info, AlertCircle, CheckCircle2
} from 'lucide-react';
import { SYSTEM_GUIDE, SYSTEM_GUIDE_VERSION, GuideArticle } from '../knowledge/systemGuide';

/**
 * Tela de Ajuda alimentada pela base única knowledge/systemGuide.ts,
 * a mesma que o Xande usa. Mudou o sistema? Atualize a base e os dois
 * (Ajuda + Xande) ficam atualizados juntos.
 */

const normalize = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const articleMatches = (article: GuideArticle, query: string) =>
  normalize(
    `${article.title} ${article.summary} ${article.steps.join(' ')} ${article.keywords}`
  ).includes(query);

const Help: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({
    'tudo-integrado': true
  });

  const toggleAccordion = (id: string) => {
    setOpenAccordions(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleOpenXandeChat = () => {
    window.dispatchEvent(new CustomEvent('open-floating-chat'));
  };

  const filteredSections = useMemo(() => {
    const query = normalize(searchTerm.trim());
    if (!query) return SYSTEM_GUIDE;
    return SYSTEM_GUIDE.map(section => {
      const matching = section.articles.filter(a => articleMatches(a, query));
      if (matching.length > 0) return { ...section, articles: matching };
      if (normalize(section.title).includes(query)) return section;
      return null;
    }).filter(Boolean) as typeof SYSTEM_GUIDE;
  }, [searchTerm]);

  return (
    <div id="main-help-view" className="flex-1 w-full max-w-5xl mx-auto px-4 md:px-6 py-6 space-y-8 bg-transparent text-gray-900 dark:text-gray-100 font-sans">
      <div className="text-center md:text-left flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-gray-200 dark:border-gray-800 pb-8">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold uppercase text-gray-900 dark:text-white flex items-center justify-center md:justify-start gap-2.5">
            Central de Ajuda <span className="text-amber-500 font-bold">Xande</span>
          </h1>
          <p className="text-gray-600 dark:text-gray-400 text-xs md:text-sm font-medium mt-1">
            Manual prático de todas as abas do Cardápio Blindado, em linguagem simples. É a mesma base que o Xande usa para te responder.
          </p>
          <p className="text-gray-400 text-[11px] mt-1">Atualizado em {SYSTEM_GUIDE_VERSION.split('-').reverse().join('/')}</p>
        </div>
        <button title="Abrir o chat para falar com o Xande"
          onClick={handleOpenXandeChat}
          className="mx-auto md:mx-0 shrink-0 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 text-xs font-bold tracking-wider uppercase px-5 py-3 rounded-xl flex items-center gap-2 transition duration-300 hover:scale-[1.03] active:scale-95 shadow-md shadow-amber-500/10"
        >
          <Sparkles size={16} /> Falar com o Xande
        </button>
      </div>

      <div className="relative w-full max-w-2xl mx-auto bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-1.5 rounded-2xl flex items-center shadow-lg">
        <div className="pl-3.5 pr-2.5 text-gray-400">
          <Search size={18} />
        </div>
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Busque ajuda por assunto: despesa, bandeira, Raio-X, alavanca, Brendi..."
          className="w-full bg-transparent text-sm text-gray-900 dark:text-gray-100 focus:outline-none placeholder-gray-400 py-2.5 pr-4"
        />
        {searchTerm && (
          <button title="Apagar o texto da busca e mostrar todos os temas"
            onClick={() => setSearchTerm('')}
            className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 px-3 py-1 font-bold font-mono transition-colors"
          >
            Limpar
          </button>
        )}
      </div>

      {filteredSections.length > 0 ? (
        <div className="space-y-10">
          {filteredSections.map((section) => (
            <div key={section.id} className="space-y-4">
              <div className="flex items-center gap-3 border-b border-gray-200 dark:border-gray-800 pb-2">
                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-500">
                  <BookOpen size={20} />
                </div>
                <div>
                  <h2 className="text-lg font-bold uppercase text-gray-900 dark:text-white tracking-wide">
                    {section.title}
                  </h2>
                  <p className="text-gray-500 dark:text-gray-400 text-xs font-sans">
                    {section.description}
                  </p>
                </div>
              </div>

              <div className="space-y-3 mt-4">
                {section.articles.map((article) => {
                  const isOpen = openAccordions[article.id] || searchTerm.trim().length > 0;
                  return (
                    <div
                      key={article.id}
                      className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden shadow-sm hover:border-gray-300 dark:hover:border-gray-700 transition duration-300"
                    >
                      <button title={`Abrir ou fechar a explicação: ${article.title}`}
                        onClick={() => toggleAccordion(article.id)}
                        className="w-full flex items-center justify-between p-5 text-left focus:outline-none hover:bg-gray-50 dark:hover:bg-slate-800/40 transition duration-300"
                      >
                        <span className="text-sm font-bold text-gray-800 dark:text-gray-100 hover:text-amber-600 dark:hover:text-white pr-4">
                          {article.title}
                        </span>
                        <div className={`p-1.5 rounded-full bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-gray-400 shrink-0 transition-transform duration-300 ${isOpen ? 'rotate-180 text-amber-500' : 'rotate-0'}`}>
                          <ChevronDown size={16} />
                        </div>
                      </button>

                      <div className={`grid transition-all duration-300 ease-in-out ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                        <div className="overflow-hidden">
                          <div className="px-6 pb-6 pt-1 border-t border-gray-100 dark:border-gray-800/60 mt-1 space-y-5">
                            <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">{article.summary}</p>

                            <div className="space-y-2">
                              <h3 className="text-xs font-extrabold uppercase tracking-widest text-gray-500 dark:text-gray-400">Passo a passo</h3>
                              <ol className="space-y-2">
                                {article.steps.map((step, i) => (
                                  <li key={i} className="flex gap-3 text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                                    <CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                                    <span>{step}</span>
                                  </li>
                                ))}
                              </ol>
                            </div>

                            {article.example && (
                              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 text-sm text-emerald-900 dark:text-emerald-200 leading-relaxed">
                                {article.example}
                              </div>
                            )}

                            {article.alerts && article.alerts.length > 0 && (
                              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/30 space-y-2">
                                {article.alerts.map((alert, i) => (
                                  <p key={i} className="flex gap-2 text-sm text-amber-900 dark:text-amber-200 leading-relaxed">
                                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                                    <span>{alert}</span>
                                  </p>
                                ))}
                              </div>
                            )}

                            <div className="p-4 rounded-xl bg-gray-50 dark:bg-slate-950 border border-gray-200 dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                              <div className="flex items-center gap-2.5">
                                <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500 shrink-0">
                                  <Info size={16} className="animate-pulse" />
                                </div>
                                <span className="text-xs text-gray-700 dark:text-gray-300 font-medium text-center sm:text-left">
                                  Ainda tem dúvidas? Pergunte ao Xande
                                </span>
                              </div>
                              <button title="Abrir o chat do Xande para perguntar o que quiser"
                                onClick={handleOpenXandeChat}
                                className="w-full sm:w-auto px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold uppercase hover:bg-amber-400 active:scale-95 transition-all flex items-center justify-center gap-1.5 shrink-0"
                              >
                                <Sparkles size={14} /> Abrir Chat do Xande
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-16 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl space-y-4">
          <p className="text-gray-500 dark:text-gray-400 text-sm italic">
            Nenhum artigo ou ajuda encontrada para "{searchTerm}".
          </p>
          <button title="Limpar a busca e ver todos os capítulos de ajuda"
            onClick={() => setSearchTerm('')}
            className="text-xs text-amber-500 underline font-bold"
          >
            Ver todos os capítulos de ajuda
          </button>
          <div>
            <button title="Abrir o chat do Xande para perguntar o que quiser"
              onClick={handleOpenXandeChat}
              className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold uppercase hover:bg-amber-400 transition-all inline-flex items-center gap-1.5"
            >
              <Sparkles size={14} /> Perguntar ao Xande
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Help;
