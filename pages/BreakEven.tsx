
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { 
    Target, 
    HelpCircle, 
    Calculator, 
    Plus, 
    Trash2, 
    Printer, 
    RotateCcw, 
    Info, 
    LayoutList,
    X,
    Check,
    Settings,
    Lock,
    Search,
    Edit3,
    ArrowRight,
    TrendingUp,
    PieChart as PieIcon,
    BarChart3,
    Activity,
    Sparkles,
    Lightbulb,
    AlertTriangle,
    CheckCircle2,
    Award,
    TrendingDown,
    Zap,
    Scale,
    ChevronLeft,
    ChevronRight,
    Store,
    Smartphone,
    Globe
} from 'lucide-react';
import { 
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, 
    ResponsiveContainer, LineChart, Line, Legend, Cell, 
    PieChart, Pie 
} from 'recharts';
import { formatPercent } from '../constants';
import { ExportReportButton } from '../components/ExportReportButton';
import { exportBreakEvenReport } from '../utils/pdfExport';
import { getExpenseEffectiveMonth, isJuridicaExpense } from '../utils/expenseUtils';
import { calculateRealSalesPeriodCmv } from '../services/realSalesCmvService';
import { buildBreakEvenSummary } from '../utils/breakEvenSummary';

interface VarCostEntry {
    id: string;
    category: string;
    subcategory: string;
    date: string;
    description: string;
    value: number;
}

interface CustomCategory {
    id: string;
    name: string;
    isLocked: boolean;
}

interface SubCategory {
    id: string;
    name: string;
    categoryId: string;
}

const STORAGE_CATS = 'lucro_facil_be_categories_v1';
const STORAGE_SUBCATS = 'lucro_facil_be_subcategories_v1';

const DEFAULT_CATEGORIES: CustomCategory[] = [
    { id: 'cat_compras', name: 'Compras', isLocked: true },
    { id: 'cat_tx', name: 'Tx Entrega', isLocked: true },
    { id: 'cat_manu', name: 'Manutenção', isLocked: false },
    { id: 'cat_mkt', name: 'Marketing', isLocked: false },
    { id: 'cat_outros', name: 'Outros', isLocked: false },
];

const BreakEven: React.FC = () => {
    const { 
        monthlyRevenue, 
        expenses, 
        cfi, 
        products,
        ingredients,
        combos,
        getProductCMV,
        platformConfig,
        salesTransactions,
        brendiOrders,
        variableCosts,
        getCmvAvgPercent,
        calculateBreakEven,
        storeInfo
    } = useApp();

    const availableMonths = useMemo(() => {
        const monthSet = new Set<string>();
        (monthlyRevenue || []).forEach(r => { if (r.month) monthSet.add(r.month); });
        (brendiOrders || []).forEach(o => { const m = (o.createdAt || '').slice(0, 7); if (m) monthSet.add(m); });
        (salesTransactions || []).forEach(t => { const m = (t.date || '').slice(0, 7); if (m) monthSet.add(m); });
        (expenses || []).forEach(e => { const m = getExpenseEffectiveMonth(e); if (m) monthSet.add(m); });
        (variableCosts || []).forEach(c => { const m = c.period || (c.date ? c.date.slice(0, 7) : ''); if (m) monthSet.add(m); });
        monthSet.add(new Date().toISOString().slice(0, 7));

        return Array.from(monthSet)
            .sort((a, b) => b.localeCompare(a))
            .map(month => ({ month }));
    }, [monthlyRevenue, brendiOrders, salesTransactions, expenses, variableCosts]);

    const [selectedMonth, setSelectedMonth] = useState<string>(() => {
        if (monthlyRevenue && monthlyRevenue.length > 0) {
            const sorted = [...monthlyRevenue]
                .filter(r => r.month)
                .sort((a, b) => b.month.localeCompare(a.month));
            const withData = sorted.find(m => Number(m.revenue) > 0);
            if (withData) return withData.month;
        }
        return '2026-09';
    });

    useEffect(() => {
        if (availableMonths.length > 0) {
            const exists = availableMonths.some(m => m.month === selectedMonth);
            if (!selectedMonth || !exists) {
                if (availableMonths.some(m => m.month === '2026-09')) {
                    setSelectedMonth('2026-09');
                } else {
                    setSelectedMonth(availableMonths[0].month);
                }
            }
        }
    }, [availableMonths, selectedMonth]);

    const formatMonthLabel = (monthStr: string) => {
        if (!monthStr) return '';
        const [year, monthNum] = monthStr.split('-');
        const monthsMap: Record<string, string> = {
            '01': 'Janeiro',
            '02': 'Fevereiro',
            '03': 'Março',
            '04': 'Abril',
            '05': 'Maio',
            '06': 'Junho',
            '07': 'Julho',
            '08': 'Agosto',
            '09': 'Setembro',
            '10': 'Outubro',
            '11': 'Novembro',
            '12': 'Dezembro'
        };
        const monthName = monthsMap[monthNum] || monthNum;
        return `${monthName} de ${year}`;
    };

    // --- MONTHLY PERSISTENT DATA STATES ---
    const [monthlyOrders, setMonthlyOrders] = useState<Record<string, string>>(() => {
        const saved = localStorage.getItem('lucro_facil_be_monthly_orders_v1');
        if (saved) {
            try {
                return JSON.parse(saved);
            } catch (e) {
                // Ignore
            }
        }
        return {};
    });

    const [monthlyTicketMedio, setMonthlyTicketMedio] = useState<Record<string, number>>(() => {
        const saved = localStorage.getItem('lucro_facil_be_monthly_ticket_v1');
        if (saved) {
            try {
                return JSON.parse(saved);
            } catch (e) {
                // Ignore
            }
        }
        return {};
    });

    useEffect(() => {
        localStorage.setItem('lucro_facil_be_monthly_orders_v1', JSON.stringify(monthlyOrders));
    }, [monthlyOrders]);

    useEffect(() => {
        localStorage.setItem('lucro_facil_be_monthly_ticket_v1', JSON.stringify(monthlyTicketMedio));
    }, [monthlyTicketMedio]);

    // Catálogo estruturado memoizado para o motor canônico de CMV Real
    const catalog = useMemo(() => ({
        products: products || [],
        ingredients: ingredients || [],
        combos: combos || []
    }), [products, ingredients, combos]);

    // Cálculo canônico de vendas reais e CMV real transacional
    const realSalesOutput = useMemo(() => {
        return calculateRealSalesPeriodCmv({
            brendiOrders: brendiOrders || [],
            salesTransactions: salesTransactions || [],
            catalog,
            period: selectedMonth
        });
    }, [brendiOrders, salesTransactions, catalog, selectedMonth]);

    const realSales = realSalesOutput.cmvResult;

    // Receita Real consolidada (canônica)
    const revenue = useMemo(() => {
        if (realSales.salesCount > 0 || realSales.totalRevenue > 0) {
            return realSales.totalRevenue;
        }
        const rx = (monthlyRevenue || []).find(r => r.month === selectedMonth);
        return rx && typeof rx.revenue === 'number' ? rx.revenue : 0;
    }, [realSales.salesCount, realSales.totalRevenue, monthlyRevenue, selectedMonth]);

    // Pedidos reais automáticos caso existam no período
    const autoOrdersCount = useMemo(() => {
        return realSales.salesCount > 0 ? realSales.salesCount : 0;
    }, [realSales.salesCount]);

    const orderCount = useMemo(() => {
        if (monthlyOrders[selectedMonth] !== undefined && monthlyOrders[selectedMonth] !== '') {
            return monthlyOrders[selectedMonth];
        }
        if (autoOrdersCount > 0) {
            return autoOrdersCount.toString();
        }
        return '';
    }, [monthlyOrders, selectedMonth, autoOrdersCount]);

    const effectiveOrdersNum = useMemo(() => {
        const parsed = parseFloat(orderCount);
        if (!isNaN(parsed) && parsed > 0) return parsed;
        if (autoOrdersCount > 0) return autoOrdersCount;
        return 0;
    }, [orderCount, autoOrdersCount]);

    const suggestedTicketMedio = useMemo(() => {
        if (revenue > 0 && effectiveOrdersNum > 0) {
            return revenue / effectiveOrdersNum;
        }
        return null;
    }, [revenue, effectiveOrdersNum]);

    const ticketMedio = useMemo(() => {
        if (monthlyTicketMedio[selectedMonth] !== undefined) {
            return monthlyTicketMedio[selectedMonth];
        }
        if (suggestedTicketMedio !== null) {
            return suggestedTicketMedio;
        }
        return 35; // Default fallback
    }, [monthlyTicketMedio, selectedMonth, suggestedTicketMedio]);

    const setOrderCount = (val: string) => {
        setMonthlyOrders(prev => ({ ...prev, [selectedMonth]: val }));
        
        // Auto calculate Ticket Médio when orderCount is set
        const orders = parseFloat(val) || 0;
        if (orders >= 1 && revenue > 0) {
            const calculated = parseFloat((revenue / orders).toFixed(2));
            setMonthlyTicketMedio(prev => ({ ...prev, [selectedMonth]: calculated }));
            setCalcSuccess(true);
            setTimeout(() => setCalcSuccess(false), 2000);
        }
    };

    const setTicketMedio = (val: number) => {
        setMonthlyTicketMedio(prev => ({ ...prev, [selectedMonth]: val }));
    };

    const [showHelp, setShowHelp] = useState(false);
    const [calcSuccess, setCalcSuccess] = useState(false);
    
    // --- XANDE ADVISOR AND SIMULATOR STATES ---
    const [activeAdvisorStep, setActiveAdvisorStep] = useState<number>(0);
    const [showAdvisor, setShowAdvisor] = useState<boolean>(true);

    const [simulatedCmvDecrease, setSimulatedCmvDecrease] = useState<number>(0); // reduced overall %
    const [simulatedFixedCostDecrease, setSimulatedFixedCostDecrease] = useState<number>(0); // reduced R$ value
    const [simulatedTicketIncrease, setSimulatedTicketIncrease] = useState<number>(0); // added R$ value

    // --- LOCAL STORAGE CHANNEL DISTRIBUTION ---
    const [channelMode, setChannelMode] = useState<'qty' | 'pct'>('qty');
    
    const [monthlyChannelQtys, setMonthlyChannelQtys] = useState<Record<string, Record<string, number>>>(() => {
        const saved = localStorage.getItem('lucro_facil_channel_qtys_monthly_v1');
        if (saved) {
            try { return JSON.parse(saved); } catch (e) {}
        }
        return {};
    });

    useEffect(() => {
        localStorage.setItem('lucro_facil_channel_qtys_monthly_v1', JSON.stringify(monthlyChannelQtys));
    }, [monthlyChannelQtys]);

    // Detecção automática de canais reais do período
    const realChannelCounts = useMemo(() => {
        const counts: Record<string, number> = {
            ifood: 0,
            food99: 0,
            keeta: 0,
            whatsapp: 0,
            physical: 0,
            app_proprio: 0,
            outros: 0
        };
        (brendiOrders || []).forEach(o => {
            const m = (o.createdAt || '').slice(0, 7);
            const isCancelled = o.status === 'CANCELLED' || o.status === 'CANCELLATION_REQUESTED';
            if (m === selectedMonth && !isCancelled) {
                const ch = (o.channel || '').toLowerCase();
                if (ch.includes('ifood')) counts.ifood++;
                else if (ch.includes('99')) counts.food99++;
                else if (ch.includes('keeta')) counts.keeta++;
                else if (ch.includes('balc') || ch.includes('físic') || ch.includes('presencial')) counts.physical++;
                else if (ch.includes('deliv') || ch.includes('whats') || ch.includes('zap')) counts.whatsapp++;
                else if (ch.includes('app')) counts.app_proprio++;
                else counts.outros++;
            }
        });
        return counts;
    }, [brendiOrders, selectedMonth]);

    const hasRealChannelData = useMemo(() => {
        return (Object.values(realChannelCounts) as number[]).some(v => v > 0);
    }, [realChannelCounts]);

    const currentChannelQtys = useMemo(() => {
        if (monthlyChannelQtys[selectedMonth]) {
            return monthlyChannelQtys[selectedMonth];
        }
        if (hasRealChannelData) {
            return realChannelCounts;
        }
        return {
            ifood: 0,
            food99: 0,
            keeta: 0,
            whatsapp: 0,
            physical: 0,
            app_proprio: 0,
            outros: 0
        };
    }, [monthlyChannelQtys, selectedMonth, hasRealChannelData, realChannelCounts]);

    const totalChannelQty = useMemo(() => {
        return (Object.values(currentChannelQtys) as number[]).reduce((sum: number, v: number) => sum + (v || 0), 0) as number;
    }, [currentChannelQtys]);

    const updateChannelQty = (id: string, val: number) => {
        setMonthlyChannelQtys(prev => {
            const current = prev[selectedMonth] || {};
            const next = { ...current, [id]: val };
            
            // Auto update total orders
            const newTotal = (Object.values(next) as number[]).reduce((s: number, v: number) => s + (v || 0), 0) as number;
            if (newTotal > 0) {
                setOrderCount(newTotal.toString());
            }

            return { ...prev, [selectedMonth]: next };
        });
    };

    const [channelPercents, setChannelPercents] = useState<Record<string, number>>(() => {
        const saved = localStorage.getItem('lucro_facil_channel_distribution_v2');
        if (saved) {
            try {
                return JSON.parse(saved);
            } catch (e) {
                // Ignore
            }
        }
        return {
            ifood: 0,
            food99: 0,
            keeta: 0,
            whatsapp: 0,
            physical: 0,
            app_proprio: 0,
            outros: 0
        };
    });

    useEffect(() => {
        localStorage.setItem('lucro_facil_channel_distribution_v2', JSON.stringify(channelPercents));
    }, [channelPercents]);

    const totalChannelPercent = useMemo(() => {
        if (channelMode === 'qty') {
            return totalChannelQty > 0 ? 100 : 0;
        }
        return Object.values(channelPercents).reduce((sum: number, v: any) => sum + (v as number || 0), 0);
    }, [channelPercents, channelMode, totalChannelQty]);

    const CHANNELS = useMemo(() => [
        { 
            id: 'ifood', 
            name: 'iFood', 
            color: 'text-[#EA1D2C]', 
            logo: (
                <svg viewBox="0 0 100 100" className="w-6 h-6 shrink-0" aria-label="iFood">
                    <circle cx="50" cy="50" r="48" fill="#EA1D2C" />
                    {/* Eyes - slanted ovals */}
                    <ellipse cx="36" cy="38" rx="10" ry="14" fill="white" transform="rotate(-15 36 38)" />
                    <ellipse cx="62" cy="38" rx="10" ry="14" fill="white" transform="rotate(-15 62 38)" />
                    {/* Smile and arrowhead */}
                    <path d="M 22 55 C 26 73, 56 75, 68 57" fill="none" stroke="white" strokeWidth="8" strokeLinecap="round" />
                    <path d="M 68 57 L 57 59 L 65 47 Z" fill="white" stroke="white" strokeWidth="1" strokeLinejoin="round" />
                </svg>
            ),
            getRate: (cfg: any) => (cfg?.ifood?.fee ?? 0) + (cfg?.ifood?.onlinePayment ?? 0) + (cfg?.ifood?.anticipation ?? 0) 
        },
        { 
            id: 'food99', 
            name: '99Food', 
            color: 'text-orange-500', 
            logo: (
                <svg viewBox="0 0 100 100" className="w-6 h-6 shrink-0" aria-label="99Food">
                    <defs>
                        <linearGradient id="grad99" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#FFF100" />
                            <stop offset="100%" stopColor="#FF7A00" />
                        </linearGradient>
                    </defs>
                    <rect x="4" y="4" width="92" height="92" rx="24" fill="url(#grad99)" />
                    <text x="50" y="70" fill="#000000" fontSize="56" fontWeight="900" textAnchor="middle" fontFamily="'Arial Black', 'Impact', sans-serif" letterSpacing="-4">99</text>
                </svg>
            ),
            getRate: (cfg: any) => (cfg?.food99?.fee ?? 0) + (cfg?.food99?.onlinePayment ?? 0) + (cfg?.food99?.anticipation ?? 0) 
        },
        { 
            id: 'keeta', 
            name: 'Keeta', 
            color: 'text-yellow-600', 
            logo: (
                <svg viewBox="0 0 100 100" className="w-6 h-6 shrink-0" aria-label="Keeta">
                    <rect x="0" y="0" width="100" height="100" rx="20" fill="#00B195" />
                    <path d="M 0 0 L 100 0 L 100 62 C 100 82, 0 82, 0 62 Z" fill="#FFD800" />
                    <text x="50" y="50" fill="black" fontSize="24" fontWeight="900" textAnchor="middle" fontFamily="'Arial Black', Gadget, sans-serif" letterSpacing="-1">keeta</text>
                    <path d="M 22 55 C 32 68, 55 68, 62 58" fill="none" stroke="black" strokeWidth="4.5" strokeLinecap="round" />
                    <circle cx="68" cy="55" r="2.5" fill="black" />
                    <circle cx="73" cy="51" r="2.5" fill="black" />
                </svg>
            ),
            getRate: (cfg: any) => (cfg?.keeta?.fee ?? 0) + (cfg?.keeta?.onlinePayment ?? 0) + (cfg?.keeta?.anticipation ?? 0) 
        },
        { 
            id: 'whatsapp', 
            name: 'WhatsApp e Delivery Próprio', 
            color: 'text-emerald-500', 
            logo: (
                <svg viewBox="0 0 100 100" className="w-6 h-6 shrink-0" aria-label="WhatsApp">
                    <circle cx="50" cy="50" r="48" fill="#25D366" />
                    <path d="M50 14 C30.1 14 14 30.1 14 50 C14 56.4 15.7 62.4 18.7 67.6 L14.5 83 L30.3 78.9 C35.2 81.6 40.8 83 46.5 83 L50 83 C69.9 83 86 66.9 86 47 C86 27.1 69.9 14 50 14 Z" fill="white" />
                    <path d="M50 18 C32.3 18 18 32.3 18 50 C18 55.8 19.5 61.2 22.2 65.9 L19 77.5 L31 74.4 C35.5 76.9 40.7 78.2 46 78.2 L50 78.2 C67.7 78.2 82 63.9 82 46.2 C82 28.5 67.7 18 50 18 Z" fill="#25D366" />
                    <path d="M63 56 C62 55.5 58 53.5 57 53 C56 52.8 55.5 52.5 55 53 C54.5 53.5 53 55.3 52.5 56 C52 56.5 51.5 56.8 50.5 56.2 C48 55 45.4 53.5 43.1 51.5 C41.2 49.8 39.7 47.9 39 46.8 C38.5 45.8 39 45.3 39.5 44.8 C40 44.3 40.5 43.7 41 43.2 C41.5 42.7 41.7 42.2 42 41.5 C42.2 41 42 40.2 41.8 39.8 C41.5 39.3 40 35.5 39.2 33.8 C38.5 32 37.8 32.2 37.2 32.2 C36.8 32.2 36.2 32.2 35.5 32.2 C34.8 32.2 33.8 32.5 33 33.2 C32.2 34 30.2 35.8 30.2 39.5 C30.2 43.2 32.8 46.8 33.2 47.2 C33.5 47.8 38.4 55.2 45.8 58.5 C47.5 59.2 49 59.8 50 60 C51.8 60.5 53.2 60.5 54.2 60.2 C55.5 60 58.2 58.5 58.8 56.8 C59.5 55 59.5 53.5 59.2 53.2 C59 52.8 58.5 52.5 57.5 52 Z" fill="white" />
                </svg>
            ),
            getRate: () => 0 
        },
        { 
            id: 'physical', 
            name: 'Loja Física e Terminal', 
            color: 'text-blue-500', 
            logo: (
                <div className="w-6 h-6 rounded-full bg-blue-500 flex items-center justify-center text-white shrink-0 shadow-sm">
                    <Store size={14} className="stroke-[2.5]" />
                </div>
            ),
            getRate: () => 0 
        },
        { 
            id: 'app_proprio', 
            name: 'App Próprio e Mobile', 
            color: 'text-indigo-500', 
            logo: (
                <div className="w-6 h-6 rounded-full bg-indigo-500 flex items-center justify-center text-white shrink-0 shadow-sm">
                    <Smartphone size={14} className="stroke-[2.5]" />
                </div>
            ),
            getRate: () => 0 
        },
        { 
            id: 'outros', 
            name: 'Outros', 
            color: 'text-gray-500', 
            logo: (
                <div className="w-6 h-6 rounded-full bg-gray-500 flex items-center justify-center text-white shrink-0 shadow-sm">
                    <Globe size={14} className="stroke-[2.5]" />
                </div>
            ),
            getRate: () => 0 
        },
    ], []);

    const weightedPlatformFeePercent = useMemo(() => {
        if (channelMode === 'qty') {
            if (totalChannelQty === 0) return 0;
            let totalFee = 0;
            CHANNELS.forEach(channel => {
                const qty = currentChannelQtys[channel.id] || 0;
                const pct = (qty / totalChannelQty);
                const rate = channel.getRate(platformConfig);
                totalFee += pct * rate;
            });
            return totalFee;
        }

        if (totalChannelPercent === 0) return 0;
        let totalFee = 0;
        CHANNELS.forEach(channel => {
            const pct = channelPercents[channel.id] || 0;
            const rate = channel.getRate(platformConfig);
            totalFee += (pct / 100) * rate;
        });
        return totalChannelPercent > 0 ? (totalFee / (totalChannelPercent / 100)) : 0;
    }, [channelPercents, platformConfig, totalChannelPercent, CHANNELS, channelMode, currentChannelQtys, totalChannelQty]);

    // --- LOCAL STORAGE DATA ---
    const [customCats, setCustomCats] = useState<CustomCategory[]>(() => {
        const saved = localStorage.getItem(STORAGE_CATS);
        return saved ? JSON.parse(saved) : DEFAULT_CATEGORIES;
    });

    const [subCats, setSubCats] = useState<SubCategory[]>(() => {
        const saved = localStorage.getItem(STORAGE_SUBCATS);
        return saved ? JSON.parse(saved) : [];
    });

    useEffect(() => {
        localStorage.setItem(STORAGE_CATS, JSON.stringify(customCats));
    }, [customCats]);

    useEffect(() => {
        localStorage.setItem(STORAGE_SUBCATS, JSON.stringify(subCats));
    }, [subCats]);

    // Local Launches
    const [localEntries, setLocalEntries] = useState<VarCostEntry[]>([]);
    const [newEntry, setNewEntry] = useState<Partial<VarCostEntry>>({
        category: 'Compras',
        subcategory: '',
        date: new Date().toISOString().slice(0, 10),
        description: '',
        value: 0
    });

    // Local Overrides
    const [cmvOverride, setCmvOverride] = useState<number | string>('');
    const [txEntregaOverride, setTxEntregaOverride] = useState<number | string>('');

    // Modal States
    const [isCatModalOpen, setIsCatModalOpen] = useState(false);
    const [isSubModalOpen, setIsSubModalOpen] = useState(false);
    const [chartHelp, setChartHelp] = useState<string | null>(null);

    // --- LOGIC ---
    // 1. CMV Real Canônico e Custos Variáveis Reais Registrados
    const realCmv = useMemo(() => {
        return realSales.totalCmv;
    }, [realSales.totalCmv]);

    // Custos Variáveis Reais Registrados (state.variableCosts, excluindo 'CMV' para evitar dupla contagem)
    const realOtherVarCosts = useMemo(() => {
        const safeVarCosts = variableCosts || [];
        return safeVarCosts
            .filter(c => {
                const costPeriod = c.period || (c.date ? c.date.slice(0, 7) : '');
                const isPeriodMatch = costPeriod === selectedMonth;
                const isActive = c.status === 'Ativo';
                const isNotCmv = c.category !== 'CMV';
                return isPeriodMatch && isActive && isNotCmv;
            })
            .reduce((sum, c) => sum + (Number(c.value) || 0), 0);
    }, [variableCosts, selectedMonth]);

    // Custo Variável Total Real Canônico
    const totalVarCosts = useMemo(() => {
        return realCmv + realOtherVarCosts;
    }, [realCmv, realOtherVarCosts]);

    // Percentual de Custo Variável Real Canônico
    const varPct = useMemo(() => {
        if (revenue > 0) {
            return (totalVarCosts / revenue) * 100;
        }
        return 0;
    }, [revenue, totalVarCosts]);

    // Margem de Contribuição Real Canônica
    const mcPct = useMemo(() => {
        return 1 - (varPct / 100);
    }, [varPct]);

    // Custos Fixos com Competência Estrita Canônica (getExpenseEffectiveMonth)
    const fixedCosts = useMemo(() => {
        const safeExpenses = expenses || [];
        return safeExpenses
            .filter(e => getExpenseEffectiveMonth(e) === selectedMonth && isJuridicaExpense(e))
            .reduce((s, e) => s + (Number(e.value) || 0), 0);
    }, [expenses, selectedMonth]);

    // Fonte Canônica Única para o Ponto de Equilíbrio Monetário
    const breakEvenR$ = useMemo(() => {
        return calculateBreakEven(selectedMonth);
    }, [calculateBreakEven, selectedMonth]);

    const breakEvenUnits = (ticketMedio > 0 && mcPct > 0) ? breakEvenR$ / ticketMedio : 0;
    const gapToBe = Math.max(0, breakEvenR$ - revenue);
    const progressPct = breakEvenR$ > 0 
        ? (revenue / breakEvenR$) * 100 
        : (revenue > 0 && fixedCosts === 0 ? 100 : 0);

    // Resumo direto do topo: só organiza os números acima, sem fórmula nova.
    // Ticket presumido = fallback de R$ 35 (nem informado, nem calculado das vendas).
    const ticketIsAssumed = monthlyTicketMedio[selectedMonth] === undefined && suggestedTicketMedio === null;
    const ordersAreAuto = autoOrdersCount > 0 && (monthlyOrders[selectedMonth] === undefined || monthlyOrders[selectedMonth] === '');
    const beSummary = buildBreakEvenSummary({
        breakEvenValue: breakEvenR$,
        breakEvenUnits,
        gapToBe,
        progressPct,
        revenue,
        effectiveOrders: effectiveOrdersNum,
        ticketMedio,
        ticketIsAssumed,
        fixedCosts,
        mcPct,
    });
    const fmtBRL = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const fmtInt = (v: number) => Math.round(v).toLocaleString('pt-BR');
    const fmtPerDay = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

    // Lançamentos extras locais (para memória/simulação)
    const dynamicExtras = useMemo(() => {
        return localEntries.filter(e => e.category !== 'Compras' && e.category !== 'Tx Entrega').reduce((s, e) => s + e.value, 0);
    }, [localEntries]);

    // Overrides locais para simulações
    const finalCmv = useMemo(() => {
        const val = cmvOverride !== '' ? parseFloat(cmvOverride.toString()) || 0 : realCmv;
        return parseFloat(val.toFixed(2));
    }, [cmvOverride, realCmv]);

    const finalTx = useMemo(() => {
        return txEntregaOverride !== '' ? parseFloat(txEntregaOverride.toString()) || 0 : realOtherVarCosts;
    }, [txEntregaOverride, realOtherVarCosts]);

    // --- DYNAMIC XANDE SIMULATOR CALCULATIONS (EM MEMÓRIA) ---
    const simulatedFixedCosts = useMemo(() => {
        return Math.max(0, fixedCosts - simulatedFixedCostDecrease);
    }, [fixedCosts, simulatedFixedCostDecrease]);

    const simulatedVarPct = useMemo(() => {
        // Redução simulada de CMV reduz a taxa percentual de custos variáveis
        return Math.max(0, varPct - simulatedCmvDecrease);
    }, [varPct, simulatedCmvDecrease]);

    const simulatedMcPct = useMemo(() => {
        return 1 - (simulatedVarPct / 100);
    }, [simulatedVarPct]);

    const simulatedBreakEvenR$ = useMemo(() => {
        return simulatedMcPct > 0 ? simulatedFixedCosts / simulatedMcPct : 0;
    }, [simulatedFixedCosts, simulatedMcPct]);

    const simulatedTicket = useMemo(() => {
        return Math.max(1, ticketMedio + simulatedTicketIncrease);
    }, [ticketMedio, simulatedTicketIncrease]);

    const simulatedBreakEvenUnits = useMemo(() => {
        return (simulatedTicket > 0 && simulatedMcPct > 0) ? simulatedBreakEvenR$ / simulatedTicket : 0;
    }, [simulatedBreakEvenR$, simulatedTicket, simulatedMcPct]);

    // Hitting days calculations based on daily average revenue
    const breakEvenDaysActual = useMemo(() => {
        if (revenue <= 0 || breakEvenR$ <= 0) return 0;
        const dailyRevenue = revenue / 30;
        return Math.min(30, breakEvenR$ / dailyRevenue);
    }, [revenue, breakEvenR$]);

    const breakEvenDaysSimulated = useMemo(() => {
        if (revenue <= 0 || simulatedBreakEvenR$ <= 0) return 0;
        const dailyRevenue = revenue / 30;
        return Math.min(30, simulatedBreakEvenR$ / dailyRevenue);
    }, [revenue, simulatedBreakEvenR$]);

    // Active Dialogue Advisor Data
    const ADVISOR_STEPS = [
        {
            title: "1. Desmistificando o Ponto de Equilíbrio",
            subtitle: "O Coração Financeiro da Hamburgueria",
            concept: "Bater o ponto de equilíbrio significa que seu faturamento cobriu todas as despesas fixas (como aluguel e equipe) e os custos dinâmicos (como carnes, taxas e embalagens). A partir desse centavo, tudo o que entra vira lucro limpo!",
            dialogue: "Fala parceiro! Se tem uma métrica que impede o dono de hamburgueria de dormir de olho aberto, é o Ponto de Equilíbrio! Em termos simples: é o valor exato que você precisa faturar para empatar o jogo (ficar no zero a zero). Se você vendeu R$ 30 mil e suas contas dão R$ 30 mil, você não ganhou nada, mas também não perdeu. Entender esse limite é o primeiro passo para parar de apagar incêndios e começar a ver a cor do dinheiro!",
            actionText: "Simular Redução de Custos Fixos",
            action: () => {
                setSimulatedFixedCostDecrease(Math.min(1000, fixedCosts > 0 ? fixedCosts * 0.1 : 500));
            },
        },
        {
            title: "2. A Regra de Ouro dos Primeiros 10 Dias",
            subtitle: "Sua Margem de Segurança Essencial",
            concept: "As melhores hamburguerias e buffets focam em faturar e pagar todas as suas contas nos primeiros 10 dias do mês. O restante do mês se torna lucro real. Se você leva mais que 20 dias, seu negócio está exposto a riscos.",
            dialogue: "Presta atenção nessa dica que vale ouro para hamburguerias: o seu objetivo de vida deve ser bater o seu Ponto de Equilíbrio nos primeiros 10 dias do mês! Se você leva até o dia 28 para pagar o aluguel e as taxas, seu lucro está correndo sério perigo. Sabe por quê? Qualquer chuvinha ou queda no movimento de fim de semana joga você no prejuízo! A partir do dia em que você empata, cada hambúrguer vendido gera Margem de Contribuição quase toda limpa para o seu bolso!",
            actionText: "Ver dias de equilíbrio",
            action: () => {
                // Action will guide them on page lower sections, no-op or slight toggle
            }
        },
        {
            title: "3. O Efeito Alavanca do CMV de Insumos",
            subtitle: "Como o Custo dos Ingredientes Altera os Requisitos",
            concept: "Diminuir o CMV (Custo da Mercadoria Vendida) por meio de fichas técnicas corretas e redução de perdas de comida puxa instantaneamente o seu ponto de equilíbrio para baixo. Você precisa vender muito menos para empatar!",
            dialogue: "Muitos donos acham que para diminuir o Ponto de Equilíbrio precisam vender mais ou cortar funcionários. Nem sempre! A alavanca mais rápida e silenciosa é diminuir o seu CMV de Insumos! Se você reduzir o desperdício, criar fichas técnicas e negociar melhor com fornecedores, seu custo variável cai. Como consequência, sua Margem de Contribuição sobe e o valor que você precisa faturar para pagar as despesas fixas diminui drasticamente!",
            actionText: "Simular Meta de -4% no CMV",
            action: () => {
                setSimulatedCmvDecrease(4);
            }
        },
        {
            title: "4. Alavancar o Caixa pelo Ticket Médio",
            subtitle: "A Força do Upsell e Combos",
            concept: "Aumentar o valor médio de cada transação (Ticket Médio) em apenas R$ 3 ou R$ 5 permite atingir o faturamento de equilíbrio com dezenas ou centenas de pedidos a menos de sobrecarga física.",
            dialogue: "Sabe o que é mais fácil? Fazer 500 clientes gastarem R$ 5 a mais cada um (R$ 2.500 extras) ou achar 100 clientes novos do absoluto zero? A segunda opção custa muito mais caro em marketing! Sugerir uma bebida gelada, uma porção de batata frita ou uma sobremesa rápida no caixa aumenta o seu Ticket Médio e reduz na hora o número total de pedidos que você precisa produzir para pagar as contas fixas!",
            actionText: "Simular +R$ 5 no Ticket Médio",
            action: () => {
                setSimulatedTicketIncrease(5);
            }
        }
    ];

    const currentAdvisorData = ADVISOR_STEPS[activeAdvisorStep];

    // --- HANDLERS ---
    const handleAddEntry = () => {
        if (!newEntry.subcategory || !newEntry.value) return;
        setLocalEntries([...localEntries, { ...newEntry, id: Math.random().toString(36).substr(2, 9) } as VarCostEntry]);
        setNewEntry({ ...newEntry, subcategory: '', description: '', value: 0 });
    };

    const handleCalculateTicket = () => {
        const orders = parseInt(orderCount);
        if (orders >= 1 && revenue > 0) {
            setTicketMedio(parseFloat((revenue / orders).toFixed(2)));
            setCalcSuccess(true);
            setTimeout(() => setCalcSuccess(false), 2500);
        } else if (revenue === 0) {
            alert("Faturamento não disponível.");
        }
    };

    const handleReset = () => {
        setLocalEntries([]);
        setCmvOverride('');
        setTxEntregaOverride('');
        setOrderCount('');
        setSimulatedCmvDecrease(0);
        setSimulatedFixedCostDecrease(0);
        setSimulatedTicketIncrease(0);
    };

    // Subcategory Autocomplete Logic
    const currentSubcatsList = useMemo(() => {
        const catObj = customCats.find(c => c.name === newEntry.category);
        return subCats.filter(s => s.categoryId === catObj?.id);
    }, [newEntry.category, customCats, subCats]);

    // Chart Data Preparation
    const barData = useMemo(() => [
        { name: 'Faturamento', valor: revenue, fill: '#3B82F6' },
        { name: 'Equilíbrio', valor: breakEvenR$, fill: '#D90429' },
        { name: 'Faltante', valor: gapToBe, fill: '#94A3B8' }
    ], [revenue, breakEvenR$, gapToBe]);

    const pieData = useMemo(() => {
        const data = [
            { name: 'CMV Real (Insumos)', value: realCmv, fill: '#EF4444' },
            { name: 'Custos Variáveis Reais', value: realOtherVarCosts, fill: '#3B82F6' }
        ];
        if (dynamicExtras > 0) {
            data.push({ name: 'Extras (Simulação)', value: dynamicExtras, fill: '#EC4899' });
        }
        return data.filter(d => d.value > 0);
    }, [realCmv, realOtherVarCosts, dynamicExtras]);

    const sensitivityData = useMemo(() => {
        return [-10, -5, 0, 5, 10].map(diff => {
            const simulatedVar = Math.max(0, Math.min(99, varPct + diff));
            const simulatedMc = 1 - (simulatedVar / 100);
            return {
                name: (diff > 0 ? '+' : '') + formatPercent(diff),
                be: simulatedMc > 0 ? fixedCosts / simulatedMc : 0
            };
        });
    }, [varPct, fixedCosts]);

    return (
        <div className="space-y-6 pb-20 animate-fade-in printable-content text-slate-800 dark:text-slate-100">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 no-print bg-white dark:bg-[#1e293b]/50 p-6 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm">
                <div>
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 bg-brand-red/10 rounded-full flex items-center justify-center border border-brand-red/30">
                            <Target className="text-brand-red h-4 w-4" />
                        </div>
                        <h2 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tight">
                            Ponto de Equilíbrio da Loja (CFI)
                        </h2>
                        <button title="Mostrar ou ocultar a explicação desta tela" onClick={() => setShowHelp(!showHelp)} className="text-gray-400 hover:text-brand-red transition-colors">
                            <HelpCircle size={18} />
                        </button>
                    </div>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">Metodologia baseada em Custos Fixos Integrados da hamburgueria e simulações com o Xande.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <ExportReportButton
                      onExportPDF={() => {
                        exportBreakEvenReport({
                          storeName: storeInfo?.name || 'Minha Loja',
                          selectedMonth,
                          monthlyRevenue: revenue,
                          totalExpenses: fixedCosts,
                          cmvAvgPct: revenue > 0 ? (realCmv / revenue) * 100 : 0,
                          cfiPct: varPct,
                          breakEvenValue: breakEvenR$,
                          tenDaysGoal: breakEvenR$ * (10 / 30),
                          tenDaysCurrent: revenue
                        });
                      }}
                    />
                    <button title="Mostrar ou ocultar o guia passo a passo do Consultor Xande" 
                        onClick={() => setShowAdvisor(!showAdvisor)}
                        className={`px-3.5 py-2 text-xs font-black rounded-xl border transition flex items-center gap-1.5 ${
                            showAdvisor 
                                ? 'bg-brand-red/10 border-brand-red/30 text-brand-red' 
                                : 'bg-white hover:bg-gray-50 border-gray-200 text-gray-700 dark:bg-slate-800 dark:border-gray-700 dark:text-white font-bold'
                        }`}
                    >
                        <Sparkles className="h-4 w-4" />
                        {showAdvisor ? "Ocultar Mentor Xande" : "Chamar Consultor Xande"}
                    </button>
                    <button title="Imprimir esta tela ou salvar em PDF" onClick={() => window.print()} className="bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 px-3 py-2 rounded-xl text-xs font-black border border-gray-200 dark:border-gray-700 flex items-center gap-1.5 hover:bg-gray-50 transition">
                        <Printer size={15}/> Imprimir
                    </button>
                    <button title="Limpar os lançamentos extras e as simulações feitas nesta tela" onClick={handleReset} className="bg-gray-100 dark:bg-gray-800 text-gray-500 px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 hover:bg-gray-200 transition">
                        <RotateCcw size={15}/> Resetar
                    </button>
                </div>
            </div>

            {/* RESPOSTA DIRETA: quanto preciso vender para empatar? */}
            <div
                title="Resumo simples do mês: quantos pedidos e quanto em R$ você precisa vender para pagar todas as contas (empatar), onde você está hoje e quanto ainda falta. Os detalhes e simulações continuam abaixo."
                className="bg-white dark:bg-[#1e293b]/50 rounded-3xl border border-gray-200 dark:border-gray-800 shadow-sm p-6 space-y-5"
            >
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3
                        title="Empatar é vender o suficiente para pagar todas as contas do mês: nem lucro, nem prejuízo. Daí para frente, o que entra vira lucro."
                        className="text-base font-black text-gray-900 dark:text-white uppercase tracking-tight flex items-center gap-2"
                    >
                        <Scale className="h-5 w-5 text-brand-red" />
                        Quanto preciso vender para empatar?
                    </h3>
                    <span
                        title="Mês usado nesta conta. Para ver outro mês, troque o mês de referência na configuração abaixo."
                        className="text-[11px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 px-2.5 py-1 rounded-full"
                    >
                        {formatMonthLabel(selectedMonth)}
                    </span>
                </div>

                <p
                    title="A resposta em uma frase, com os números do mês selecionado."
                    className="text-sm leading-relaxed text-gray-700 dark:text-gray-200"
                >
                    {beSummary.status === 'batida' && (
                        <>🎉 <strong>Meta batida!</strong> Você já vendeu o suficiente para pagar as contas do mês. Tudo o que vender daqui para frente é lucro.</>
                    )}
                    {beSummary.status === 'abaixo' && beSummary.ordersPerMonth !== null && (
                        <>Você precisa de cerca de <strong>{fmtInt(beSummary.ordersPerMonth)} pedidos no mês</strong>
                        {beSummary.ordersPerDay !== null && <> (uns <strong>{fmtPerDay(beSummary.ordersPerDay)} por dia</strong>, na conta de 30 dias)</>}
                        {' '}para pagar todas as contas.
                        {beSummary.missingOrders !== null
                            ? <> Ainda <strong>faltam {fmtInt(beSummary.missingOrders)} pedidos</strong>.</>
                            : beSummary.missingValue !== null && <> Ainda <strong>faltam {fmtBRL(beSummary.missingValue)}</strong> em vendas.</>}
                        </>
                    )}
                    {beSummary.status === 'sem-vendas' && beSummary.ordersPerMonth !== null && (
                        <>Para pagar as contas do mês, a meta é cerca de <strong>{fmtInt(beSummary.ordersPerMonth)} pedidos</strong>
                        {beSummary.ordersPerDay !== null && <> (uns <strong>{fmtPerDay(beSummary.ordersPerDay)} por dia</strong>, na conta de 30 dias)</>}.
                        {' '}Ainda não há venda registrada neste mês, então não dá para dizer quanto já foi feito.</>
                    )}
                    {beSummary.status === 'sem-meta' && (
                        <>Ainda não dá para calcular a meta deste mês: falta cadastrar os dados abaixo. Sem eles, qualquer número seria chute — e aqui a gente não chuta.</>
                    )}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div
                        title={beSummary.ticketIsAssumed
                            ? `Estimativa: como ainda não há ticket médio real, a conta usa um valor presumido de ${fmtBRL(beSummary.ticketMedio)} por pedido. Informe o número de pedidos ou o ticket real na configuração abaixo para firmar esse número.`
                            : `Quantos pedidos, no ticket médio de ${fmtBRL(beSummary.ticketMedio)}, pagam todas as contas do mês. Por dia é a mesma conta dividida por 30 dias.`}
                        className="p-4 rounded-2xl bg-[#EFF6FF] dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50"
                    >
                        <p className="text-[10px] font-black uppercase tracking-wider text-[#2563EB]">Pedidos para empatar{beSummary.ticketIsAssumed ? ' (estimativa)' : ''}</p>
                        {beSummary.ordersPerMonth !== null ? (
                            <>
                                <p className="text-2xl font-black text-gray-900 dark:text-white mt-1">{fmtInt(beSummary.ordersPerMonth)} <span className="text-sm font-bold text-gray-500">no mês</span></p>
                                {beSummary.ordersPerDay !== null && (
                                    <p className="text-xs font-bold text-gray-600 dark:text-gray-300 mt-0.5">≈ {fmtPerDay(beSummary.ordersPerDay)} pedidos por dia <span className="font-normal text-gray-400">(base de 30 dias)</span></p>
                                )}
                            </>
                        ) : (
                            <p className="text-sm font-bold text-gray-500 mt-1">Ainda sem dados para calcular</p>
                        )}
                    </div>

                    <div
                        title="Quanto você precisa faturar no mês para pagar todas as contas: despesas fixas e custos de cada venda. É o ponto de equilíbrio em dinheiro."
                        className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/50"
                    >
                        <p className="text-[10px] font-black uppercase tracking-wider text-brand-red">Meta do mês em R$</p>
                        {beSummary.goalValue !== null ? (
                            <p className="text-2xl font-black text-gray-900 dark:text-white mt-1">{fmtBRL(beSummary.goalValue)}</p>
                        ) : (
                            <p className="text-sm font-bold text-gray-500 mt-1">Ainda sem dados para calcular</p>
                        )}
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Vendendo isso, as contas se pagam.</p>
                    </div>

                    <div
                        title="O que já foi registrado de venda neste mês. Se estiver vazio, é porque nenhuma venda foi registrada ainda — não quer dizer que você vendeu zero."
                        className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700"
                    >
                        <p className="text-[10px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400">Onde você está hoje</p>
                        {beSummary.currentRevenue !== null ? (
                            <p className="text-2xl font-black text-gray-900 dark:text-white mt-1">{fmtBRL(beSummary.currentRevenue)}</p>
                        ) : (
                            <p className="text-sm font-bold text-gray-500 mt-1">Nenhuma venda registrada neste mês</p>
                        )}
                        {beSummary.currentOrders !== null && (
                            <p className="text-xs font-bold text-gray-600 dark:text-gray-300 mt-0.5">
                                {fmtInt(beSummary.currentOrders)} pedidos {ordersAreAuto ? 'reais registrados' : 'informados'}
                            </p>
                        )}
                    </div>

                    <div
                        title={beSummary.status === 'batida'
                            ? 'Você já passou da meta: as contas do mês estão pagas pelas vendas registradas.'
                            : beSummary.missingOrders !== null
                                ? 'Quantos pedidos ainda faltam, comparando os pedidos registrados/informados com a meta de pedidos do mês.'
                                : 'Quanto ainda falta vender em R$ para chegar na meta. Sem o número de pedidos do mês, não transformamos isso em pedidos para não inventar número.'}
                        className={`p-4 rounded-2xl border ${beSummary.status === 'batida'
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50'
                            : 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50'}`}
                    >
                        <p className={`text-[10px] font-black uppercase tracking-wider ${beSummary.status === 'batida' ? 'text-emerald-600' : 'text-amber-600'}`}>
                            {beSummary.status === 'batida' ? 'Meta batida 🎉' : 'Ainda falta'}
                        </p>
                        {beSummary.status === 'batida' ? (
                            <p className="text-sm font-black text-emerald-700 dark:text-emerald-300 mt-1">Contas do mês pagas pelas vendas. Daqui para frente é lucro!</p>
                        ) : beSummary.missingOrders !== null ? (
                            <>
                                <p className="text-2xl font-black text-gray-900 dark:text-white mt-1">{fmtInt(beSummary.missingOrders)} <span className="text-sm font-bold text-gray-500">pedidos</span></p>
                                {beSummary.missingValue !== null && (
                                    <p className="text-xs font-bold text-gray-600 dark:text-gray-300 mt-0.5">({fmtBRL(beSummary.missingValue)} em vendas)</p>
                                )}
                            </>
                        ) : beSummary.missingValue !== null ? (
                            <p className="text-2xl font-black text-gray-900 dark:text-white mt-1">{fmtBRL(beSummary.missingValue)}</p>
                        ) : (
                            <p className="text-sm font-bold text-gray-500 mt-1">Ainda não dá para dizer — veja o que falta cadastrar abaixo.</p>
                        )}
                    </div>
                </div>

                {beSummary.goalValue !== null && (
                    <div title="Quanto da meta do mês já foi vendido, pelas vendas registradas. A barra para em 100%, mas o percentual ao lado mostra o número real, mesmo passando da meta.">
                        <div className="flex items-center justify-between text-xs font-black mb-1.5">
                            <span className="uppercase tracking-wider text-gray-500 dark:text-gray-400">Progresso até empatar</span>
                            <span className={beSummary.status === 'batida' ? 'text-emerald-600' : 'text-brand-red'}>
                                {beSummary.status === 'sem-vendas'
                                    ? 'sem venda registrada'
                                    : `${beSummary.progressPct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% da meta`}
                            </span>
                        </div>
                        <div className="h-4 w-full bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden border border-gray-200 dark:border-gray-700">
                            <div
                                title={`Barra do progresso: ${beSummary.progressPct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% da meta vendido${beSummary.progressPct > 100 ? ' (a barra para em 100%, o número real é o percentual)' : ''}.`}
                                className={`h-full rounded-full transition-all duration-1000 ${beSummary.status === 'batida' ? 'bg-emerald-500' : beSummary.progressBarPct > 80 ? 'bg-amber-500' : 'bg-brand-red'}`}
                                style={{ width: `${beSummary.progressBarPct}%` }}
                            />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-bold text-gray-500 dark:text-gray-400 mt-1">
                            <span title="Vendido até agora, pelas vendas registradas no mês.">{beSummary.currentRevenue !== null ? fmtBRL(beSummary.currentRevenue) : 'R$ 0,00 registrado'}</span>
                            <span title="Meta do mês: vendendo esse valor, todas as contas se pagam.">meta {fmtBRL(beSummary.goalValue)}</span>
                        </div>
                    </div>
                )}

                {beSummary.ticketIsAssumed && beSummary.ordersPerMonth !== null && (
                    <p
                        title="O ticket médio é quanto cada pedido vale, em média. Sem vendas/pedidos reais, usamos um valor presumido só para estimar os pedidos. Cadastre as vendas ou informe o ticket real abaixo e a estimativa vira número firme."
                        className="text-xs leading-relaxed text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 rounded-xl px-3.5 py-2.5"
                    >
                        ⚠️ <strong>Estimativa:</strong> os pedidos acima usam um ticket médio presumido de {fmtBRL(beSummary.ticketMedio)} por pedido, porque ainda não há ticket real neste mês. Registre as vendas ou informe o ticket na configuração abaixo para firmar o número.
                    </p>
                )}

                {beSummary.missingData.length > 0 && (
                    <div
                        title="Dados que faltam para esta resposta ficar completa e firme. Nada aqui é inventado: sem cadastro, a tela avisa em vez de chutar um número."
                        className="text-xs leading-relaxed text-gray-700 dark:text-gray-200 bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 rounded-xl px-3.5 py-2.5"
                    >
                        <strong>Para completar a conta, cadastre:</strong>{' '}
                        {beSummary.missingData.join('; ')}.
                    </div>
                )}
            </div>

            {/* INTERACTIVE WALKTHROUGH PANEL WITH XANDE */}
            {showAdvisor && (
                <div className="bg-white text-[#0F172A] rounded-3xl border border-[#E2EBF0] p-6 shadow-sm relative overflow-hidden transition-all duration-300">
                    <div className="absolute right-0 top-0 w-64 h-64 bg-blue-50/70 rounded-full blur-3xl pointer-events-none" />
                    
                    {/* Header with Steps */}
                    <div className="relative flex justify-between items-center border-b border-[#E2EBF0] pb-4 mb-4">
                        <div className="flex items-center gap-2">
                            <Zap className="h-4 w-4 text-brand-red animate-pulse" />
                            <div>
                                <h3 className="text-xs font-black text-[#475569] uppercase tracking-widest leading-none">
                                    GUIA DE SOBREVIVÊNCIA FINANCEIRA DO XANDE
                                </h3>
                                <p className="text-[10px] text-[#64748B] block leading-none mt-1">Siga o passo a passo interativo para entender suas margens e diminuir o ponto de equilíbrio.</p>
                            </div>
                        </div>

                        {/* Pagination indicator */}
                        <div className="flex items-center gap-1">
                            {ADVISOR_STEPS.map((_, idx) => (
                                <button title={`Ir para o passo ${idx + 1} do guia do Consultor Xande`}
                                    key={idx}
                                    onClick={() => setActiveAdvisorStep(idx)}
                                    className={`h-2 rounded-full transition-all duration-200 ${idx === activeAdvisorStep ? 'w-5 bg-[#2563EB]' : 'w-2 bg-slate-200 hover:bg-slate-300'}`}
                                />
                            ))}
                        </div>
                    </div>

                    {/* Step Tabs Grid Selector */}
                    <div className="relative grid grid-cols-2 md:grid-cols-4 gap-2 mb-5">
                        {ADVISOR_STEPS.map((step, idx) => {
                            const isSelected = idx === activeAdvisorStep;
                            return (
                                <button title={`Abrir o passo ${idx + 1}: ${step.title}`}
                                    key={idx}
                                    onClick={() => setActiveAdvisorStep(idx)}
                                    className={`p-3 rounded-2xl border text-left transition relative flex flex-col gap-1 ${
                                        isSelected 
                                            ? 'bg-[#EFF6FF] border-[#2563EB] text-[#0F172A] shadow-sm ring-1 ring-blue-200' 
                                            : 'bg-[#F8FAFC] border-[#E2EBF0] text-[#475569] hover:bg-[#EFF6FF]/60 hover:text-[#0F172A]'
                                    }`}
                                >
                                    <span className="text-[9px] font-black tracking-widest text-[#2563EB] uppercase">Passo {idx + 1}</span>
                                    <span className="text-xs font-extrabold leading-tight block line-clamp-1">{step.title}</span>
                                    <span className="text-[9px] text-[#64748B] block leading-tight truncate">{step.subtitle}</span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Active Step Content box */}
                    <div className="relative bg-[#F8FAFC] border border-[#E2EBF0] rounded-2xl p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                        {/* Xande Avatar Box */}
                        <div className="lg:col-span-3 xl:col-span-2 flex flex-col items-center justify-center text-center p-4 bg-white rounded-xl border border-[#E2EBF0]">
                            <div className="relative">
                                <div className="h-14 w-14 bg-[#EFF6FF] rounded-full border-2 border-[#2563EB] flex items-center justify-center font-bold text-2xl text-[#2563EB]">
                                    L
                                </div>
                                <div className="absolute bottom-0 right-0 h-3.5 w-3.5 bg-[#059669] rounded-full border-2 border-white" />
                            </div>
                            <span className="text-xs font-black text-[#D97706] uppercase tracking-wider block mt-2">Consultor Xande</span>
                            <span className="text-[9px] text-[#64748B] font-bold uppercase tracking-wider block">Mentor Financeiro</span>
                        </div>

                        {/* Interactive speech and actions block */}
                        <div className="lg:col-span-9 xl:col-span-10 space-y-3">
                            <div>
                                <span className="text-[9px] font-bold text-[#2563EB] uppercase tracking-widest bg-[#EFF6FF] border border-blue-200 px-2.5 py-0.5 rounded-full inline-block mb-1">
                                    {currentAdvisorData.subtitle}
                                </span>
                                <h4 className="text-base font-black text-[#0F172A] leading-snug">{currentAdvisorData.title}</h4>
                            </div>

                            {/* Dialogue content */}
                            <div className="p-4 bg-[#EFF6FF] rounded-xl border-l-[4px] border-[#2563EB] text-xs leading-relaxed text-[#334155] italic font-sans">
                                "{currentAdvisorData.dialogue}"
                            </div>

                            {/* Dialogue Concepts Description */}
                            <p className="text-[11px] text-[#475569] font-sans leading-relaxed">
                                <strong className="text-[#0F172A]">Visão Técnica:</strong> {currentAdvisorData.concept}
                            </p>

                            {/* Quick simulator integration button */}
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                                <button title="Fazer a ação sugerida neste passo do guia"
                                    onClick={() => currentAdvisorData.action()}
                                    className="px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1 text-center shadow-sm"
                                >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    {currentAdvisorData.actionText}
                                </button>

                                <div className="flex items-center gap-2">
                                    <button title="Voltar ao passo anterior do guia"
                                        disabled={activeAdvisorStep === 0}
                                        onClick={() => setActiveAdvisorStep(prev => prev - 1)}
                                        className="p-1.5 bg-white hover:bg-[#EFF6FF] border border-[#E2EBF0] text-[#475569] rounded-lg transition disabled:opacity-30 disabled:hover:bg-white"
                                    >
                                        <ChevronLeft className="h-4 w-4" />
                                    </button>
                                    <span className="text-[9px] text-[#64748B] font-bold uppercase tracking-widest">
                                        Fase {activeAdvisorStep + 1} de {ADVISOR_STEPS.length}
                                    </span>
                                    <button title="Avançar para o próximo passo do guia (no último passo, fecha o guia)"
                                        onClick={() => {
                                            if (activeAdvisorStep < ADVISOR_STEPS.length - 1) {
                                                setActiveAdvisorStep(prev => prev + 1);
                                            } else {
                                                setShowAdvisor(false);
                                            }
                                        }}
                                        className="p-1.5 bg-white hover:bg-[#EFF6FF] border border-[#E2EBF0] text-[#2563EB] rounded-lg transition"
                                    >
                                        {activeAdvisorStep === ADVISOR_STEPS.length - 1 ? <X className="h-4 w-4 text-[#64748B]" /> : <ChevronRight className="h-4 w-4" />}
                                    </button>
                                </div>
                            </div>

                        </div>
                    </div>

                </div>
            )}

            {/* Help Panel */}
            {showHelp && (
                <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-500/30 p-4 rounded-xl relative animate-fade-in shadow-sm max-w-4xl">
                    <button title="Fechar esta explicação" onClick={() => setShowHelp(false)} className="absolute top-2 right-2 text-blue-400 hover:text-blue-300"><X size={16}/></button>
                    <h4 className="font-bold text-blue-700 dark:text-blue-300 mb-3 flex items-center gap-2"><HelpCircle size={18} /> O que é Ponto de Equilíbrio?</h4>
                    <div className="text-sm text-blue-800 dark:text-blue-200 space-y-4 leading-relaxed">
                        <p>O Ponto de Equilíbrio indica quanto você precisa vender para cobrir todos os custos do mês — sem lucro, sem prejuízo. Aqui você vê:</p>
                        <ul className="list-disc list-inside space-y-1 ml-2">
                            <li><strong>Custos Fixos (CF):</strong> aluguel, salários, internet, sistema, etc.</li>
                            <li><strong>Custos Variáveis (CV):</strong> insumos, impostos, taxas de cartão, taxas de entrega e gastos extras.</li>
                        </ul>
                        <p className="font-bold">Como preencher:</p>
                        <ol className="list-decimal list-inside space-y-1 ml-2">
                            <li>Selecione o mês. O sistema busca CF e Faturamento automaticamente.</li>
                            <li>Lance custos variáveis extras na tabela (Ex.: fornecedores, entregadores).</li>
                            <li>Veja os KPIs e gráficos para entender seu progresso rumo ao lucro.</li>
                        </ol>
                    </div>
                </div>
            )}

            {revenue <= 0 && (
                <div className="p-4 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-2xl flex items-start gap-3 text-xs leading-relaxed text-amber-800 dark:text-amber-350 shadow-sm animate-fade-in no-print">
                    <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                        <strong className="text-amber-900 dark:text-amber-200 font-extrabold block mb-0.5">⚠️ Faturamento Zerado para {formatMonthLabel(selectedMonth)}!</strong>
                        Não encontramos vendas registradas para o período selecionado no faturamento. Para que as simulações e diagnósticos do Xande reflitam a realidade da sua loja, acesse a aba de <strong className="text-brand-red font-black">Faturamento</strong> e registre as vendas.
                    </div>
                </div>
            )}

            {/* Step 1: Configuration Card */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 no-print">
                <div className="lg:col-span-1 bg-white dark:bg-gray-900 p-6 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
                    <h3 className="text-xs font-black uppercase text-gray-400 mb-2 flex items-center gap-2">
                        <LayoutList size={14}/> Config. Mês
                    </h3>
                    <div>
                        <label className="block text-[10px] uppercase font-bold text-gray-500 mb-1">Mês de Referência</label>
                        <select 
                            value={selectedMonth} 
                            onChange={e => setSelectedMonth(e.target.value)}
                            className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-2 text-sm font-bold text-gray-900 dark:text-white outline-none focus:border-brand-red cursor-pointer"
                        >
                            {availableMonths.length === 0 ? (
                                <option value={new Date().toISOString().slice(0, 7)}>
                                    {formatMonthLabel(new Date().toISOString().slice(0, 7))}
                                </option>
                            ) : (
                                availableMonths.map(m => (
                                    <option key={m.month} value={m.month}>
                                        {formatMonthLabel(m.month)}
                                    </option>
                                ))
                            )}
                        </select>
                    </div>

                    <div>
                        <label className="block text-[10px] uppercase font-bold text-gray-500 mb-1 flex items-center justify-between">
                            <span>Nº Pedidos no Mês</span>
                            {autoOrdersCount > 0 && (
                                <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-extrabold lowercase">
                                    ({autoOrdersCount} reais)
                                </span>
                            )}
                        </label>
                        <div className="relative">
                            <input 
                                type="number" 
                                placeholder="Quantidade de pedidos" 
                                value={orderCount}
                                onChange={e => setOrderCount(e.target.value)}
                                className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-2 text-sm font-bold text-gray-900 dark:text-white outline-none focus:border-brand-red"
                            />
                        </div>
                        <p className="text-[9px] text-gray-400 mt-1">
                            {autoOrdersCount > 0 ? "Preenchido automaticamente a partir das vendas reais." : "Insira para calcular o Ticket Médio automaticamente."}
                        </p>
                    </div>

                    <div>
                        <label className="block text-[10px] uppercase font-bold text-gray-500 mb-1">Ticket Médio (R$)</label>
                        <div className="relative">
                            <input 
                                type="number" 
                                value={ticketMedio} 
                                onChange={e => setTicketMedio(parseFloat(e.target.value) || 0)}
                                className={`w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-2 text-sm font-bold text-gray-900 dark:text-white outline-none focus:border-brand-red transition-colors ${calcSuccess ? 'border-emerald-500 ring-1 ring-emerald-500' : ''}`}
                            />
                            {calcSuccess && <Check size={16} className="absolute right-2 top-2 text-emerald-500 animate-in zoom-in" />}
                        </div>
                    </div>
                    
                    {suggestedTicketMedio !== null && (
                        <div className="p-3 bg-blue-50 dark:bg-blue-900/30 rounded-xl border border-blue-100 dark:border-blue-800/40 text-xs text-blue-850 dark:text-blue-300 animate-fade-in flex flex-col gap-1.5">
                            <span className="font-extrabold block text-[10px] uppercase text-blue-500">
                                📊 Ticket Médio calculado automaticamente
                            </span>
                            <div className="flex items-center justify-between gap-2 mt-0.5">
                                <span className="text-sm font-black italic">R$ {suggestedTicketMedio.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                                {monthlyTicketMedio[selectedMonth] !== undefined && (
                                    <button title="Apagar o ticket médio digitado e voltar a usar o calculado automaticamente"
                                        type="button"
                                        onClick={() => {
                                            setMonthlyTicketMedio(prev => {
                                                const copy = { ...prev };
                                                delete copy[selectedMonth];
                                                return copy;
                                            });
                                            setCalcSuccess(true);
                                            setTimeout(() => setCalcSuccess(false), 2000);
                                        }}
                                        className="px-2 py-1 text-[9px] font-black uppercase bg-blue-600 hover:bg-blue-700 text-white rounded transition shrink-0"
                                    >
                                        Calcular de Novo
                                    </button>
                                )}
                                {monthlyTicketMedio[selectedMonth] === undefined && (
                                    <span className="text-[9px] bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-extrabold px-1.5 py-0.5 rounded flex items-center gap-1 shrink-0 uppercase tracking-wider">
                                        <Check size={10} /> Confirmado
                                    </span>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Auto-filled Section */}
                <div className="lg:col-span-3 flex flex-col gap-6 font-sans">
                    {/* Distribuição de Vendas por Canal */}
                    <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm transition-all">
                        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-4">
                            <div>
                                <h3 className="text-xs font-black uppercase text-gray-400 flex items-center gap-2 tracking-wider">
                                    <PieIcon className="text-brand-red h-4 w-4" /> Distribuição de Vendas por Canal
                                </h3>
                                <p className="text-[10px] text-gray-500 mt-1">
                                    {channelMode === 'qty' ? 'Informe a quantidade de pedidos em cada canal.' : 'Informe a divisão percentual das suas vendas em cada canal.'}
                                </p>
                            </div>
                            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                                {/* Toggle Mode */}
                                <div className="flex p-0.5 bg-gray-100 dark:bg-gray-800 rounded-lg shrink-0">
                                    <button title="Informar a quantidade de pedidos de cada canal de venda" 
                                        onClick={() => setChannelMode('qty')}
                                        className={`px-3 py-1.5 text-[10px] font-black uppercase rounded-md transition-all ${channelMode === 'qty' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                                    >
                                        Modo Quantidade
                                    </button>
                                    <button title="Informar o percentual de pedidos de cada canal de venda" 
                                        onClick={() => setChannelMode('pct')}
                                        className={`px-3 py-1.5 text-[10px] font-black uppercase rounded-md transition-all ${channelMode === 'pct' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                                    >
                                        Modo Percentual
                                    </button>
                                </div>
                                <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                                    totalChannelPercent === 100 
                                        ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400' 
                                        : 'bg-red-100 dark:bg-red-950/40 text-red-700 dark:text-red-400'
                                }`}>
                                    {channelMode === 'qty' ? (
                                        <>Total Pedidos: {totalChannelQty}</>
                                    ) : (
                                        <>Total: {totalChannelPercent}% {totalChannelPercent === 100 ? '✅' : '⚠️'}</>
                                    )}
                                </span>
                            </div>
                        </div>

                        {channelMode === 'pct' && totalChannelPercent !== 100 && (
                            <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 text-[11px] text-red-700 dark:text-red-400 rounded-xl font-bold leading-normal">
                                Atenção: A soma dos percentuais é de {totalChannelPercent}% e deve ser exatamente 100% para o cálculo ser válido! Ajuste os canais abaixo.
                            </div>
                        )}

                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                            {CHANNELS.map(ch => {
                                const currentPct = channelPercents[ch.id] || 0;
                                const currentQty = currentChannelQtys[ch.id] || 0;
                                const rate = ch.getRate(platformConfig);
                                
                                const calculatedPct = totalChannelQty > 0 ? (currentQty / totalChannelQty) * 100 : 0;

                                return (
                                    <div key={ch.id} className="p-3 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-100 dark:border-gray-800/80 flex flex-col justify-between gap-1.5 transition-colors hover:border-gray-200 dark:hover:border-gray-700">
                                        <div className="flex justify-between items-center gap-2">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                {ch.logo}
                                                <div className="min-w-0">
                                                    <span className="text-[12px] font-extrabold text-gray-900 dark:text-gray-100 block truncate leading-tight">
                                                        {ch.name}
                                                    </span>
                                                    <span className="text-[9px] text-gray-500 dark:text-gray-400 block font-bold leading-none mt-0.5">
                                                        Taxa do Canal: {rate.toFixed(2)}%
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="flex flex-col items-end gap-1 shrink-0">
                                                {channelMode === 'pct' ? (
                                                    <div className="flex items-center gap-1">
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            max="100"
                                                            value={currentPct}
                                                            onChange={e => {
                                                                const val = Math.min(100, Math.max(0, parseInt(e.target.value) || 0));
                                                                setChannelPercents(prev => ({ ...prev, [ch.id]: val }));
                                                            }}
                                                            className="w-14 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white rounded px-1.5 py-0.5 text-xs text-right font-black focus:border-brand-red outline-none shadow-sm animate-fade-in"
                                                        />
                                                        <span className="text-[10px] font-bold text-gray-400">%</span>
                                                    </div>
                                                ) : (
                                                    <div className="flex items-center gap-1">
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            value={currentQty}
                                                            onChange={e => {
                                                                const val = Math.max(0, parseInt(e.target.value) || 0);
                                                                updateChannelQty(ch.id, val);
                                                            }}
                                                            className="w-16 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white rounded px-1.5 py-0.5 text-xs text-right font-black focus:border-brand-red outline-none shadow-sm animate-fade-in"
                                                        />
                                                        <span className="text-[10px] font-bold text-gray-400">pedidos</span>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        
                                        {channelMode === 'pct' ? (
                                            <div className="mt-1.5">
                                                <input
                                                    type="range"
                                                    min="0"
                                                    max="100"
                                                    value={currentPct}
                                                    onChange={e => {
                                                        const val = parseInt(e.target.value) || 0;
                                                        setChannelPercents(prev => ({ ...prev, [ch.id]: val }));
                                                    }}
                                                    className="w-full h-1 bg-gray-200 dark:bg-gray-700 rounded appearance-none cursor-pointer accent-brand-red font-sans"
                                                />
                                            </div>
                                        ) : (
                                            <div className="mt-1.5 flex items-center justify-between">
                                                <div className="flex-1 mr-3 relative h-1.5 bg-gray-200 dark:bg-gray-700 rounded overflow-hidden flex">
                                                    <div className={`h-full bg-brand-red`} style={{ width: `${calculatedPct}%` }} />
                                                </div>
                                                <span className="text-[10px] font-bold text-gray-500 w-10 text-right">
                                                    {calculatedPct.toFixed(1)}%
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        {/* Summary indicator */}
                        <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/30 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                            <div>
                                <h4 className="text-[11px] font-black text-blue-900 dark:text-blue-300 uppercase">Impacto de Plataformas no seu Negócio</h4>
                                <p className="text-[10px] text-blue-700 dark:text-blue-400 leading-normal">
                                    Seu custo de delivery varia de acordo com as vendas de cada canal. Veja a média de taxas que as plataformas cobram de você:
                                </p>
                            </div>
                            <div className="text-left sm:text-right shrink-0">
                                <span className="text-[9px] uppercase font-bold text-blue-400 dark:text-blue-500 block">Custo Variável Médio Ponderado</span>
                                <span className="text-sm font-black text-blue-700 dark:text-blue-300">
                                    {weightedPlatformFeePercent.toFixed(2)}% do Faturamento
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm">
                        <h3 className="text-xs font-black uppercase text-gray-400 mb-4 flex items-center gap-2">
                            <Info size={14}/> Custos Consolidados Reais
                        </h3>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                            <div className="bg-gray-50 dark:bg-gray-800/30 p-3 rounded-xl">
                                <span className="text-[9px] uppercase font-bold text-gray-500">Faturamento Real</span>
                                <p className="text-sm font-black text-gray-900 dark:text-white">R$ {revenue.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</p>
                            </div>
                            <div className="bg-gray-50 dark:bg-gray-800/30 p-3 rounded-xl">
                                <span className="text-[9px] uppercase font-bold text-gray-500">CMV Real (Insumos)</span>
                                <p className="text-sm font-black text-brand-red">R$ {realCmv.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</p>
                            </div>
                            <div className="bg-gray-50 dark:bg-gray-800/30 p-3 rounded-xl">
                                <span className="text-[9px] uppercase font-bold text-gray-500">Custos Variáveis Reais</span>
                                <p className="text-sm font-black text-amber-500">R$ {realOtherVarCosts.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</p>
                            </div>
                            <div className="bg-gray-50 dark:bg-gray-800/30 p-3 rounded-xl">
                                <span className="text-[9px] uppercase font-bold text-gray-500">Custos Fixos do Mês</span>
                                <p className="text-sm font-black text-brand-red">R$ {fixedCosts.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6 pt-4 border-t border-gray-100 dark:border-gray-800">
                            <div className="flex items-center justify-between bg-emerald-50/30 dark:bg-emerald-500/5 p-2 rounded-lg group">
                                <div className="flex items-center gap-1">
                                    <span className="text-xs font-bold text-gray-600 dark:text-gray-300">CMV Real (R$)</span>
                                    {cmvOverride !== '' && <RotateCcw size={12} className="text-brand-red cursor-pointer" onClick={() => setCmvOverride('')}/>}
                                </div>
                                <input 
                                    type="number" 
                                    value={cmvOverride === '' ? realCmv : cmvOverride}
                                    onChange={e => setCmvOverride(e.target.value)}
                                    className={`bg-white dark:bg-gray-800 border rounded p-1 text-xs w-28 text-right outline-none focus:border-emerald-500 ${cmvOverride !== '' ? 'border-brand-red font-bold' : 'border-emerald-200 dark:border-emerald-800'}`}
                                />
                            </div>
                            <div className="flex items-center justify-between bg-blue-50/30 dark:bg-blue-500/5 p-2 rounded-lg group">
                                <div className="flex items-center gap-1">
                                    <span className="text-xs font-bold text-gray-600 dark:text-gray-300">Outros Custos Variáveis (R$)</span>
                                    {txEntregaOverride !== '' && <RotateCcw size={12} className="text-brand-red cursor-pointer" onClick={() => setTxEntregaOverride('')}/>}
                                </div>
                                <input 
                                    type="number" 
                                    value={txEntregaOverride === '' ? realOtherVarCosts : txEntregaOverride}
                                    onChange={e => setTxEntregaOverride(e.target.value)}
                                    className={`bg-white dark:bg-gray-800 border rounded p-1 text-xs w-28 text-right outline-none focus:border-blue-500 ${txEntregaOverride !== '' ? 'border-brand-red font-bold' : 'border-blue-200 dark:border-blue-800'}`}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div className="bg-white dark:bg-gray-900 p-4 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col justify-center">
                    <span className="text-[9px] uppercase font-bold text-gray-400 mb-1">Custo Variável Total</span>
                    <p className="text-lg font-black text-gray-900 dark:text-white">R$ {totalVarCosts.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</p>
                </div>
                <div className="bg-white dark:bg-gray-900 p-4 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col justify-center">
                    <span className="text-[9px] uppercase font-bold text-gray-400 mb-1">% Custo Variável</span>
                    <p className="text-lg font-black text-amber-500">{formatPercent(varPct)}</p>
                </div>
                <div 
                    className={`p-4 rounded-2xl shadow-xl flex flex-col justify-center text-white transition-all ${mcPct <= 0 ? 'bg-gray-400 shadow-none cursor-help' : 'bg-brand-red shadow-red-900/20'}`}
                    title={mcPct <= 0 ? "Dados insuficientes para cálculo" : ""}
                >
                    <span className="text-[9px] uppercase font-black opacity-80 mb-1">Receita Equilíbrio</span>
                    <p className="text-xl font-black">{mcPct <= 0 ? "N/A" : `R$ ${breakEvenR$.toLocaleString('pt-BR', {maximumFractionDigits: 0})}`}</p>
                </div>
                <div 
                    className={`p-4 rounded-2xl shadow-xl flex flex-col justify-center text-white transition-all ${ticketMedio <= 0 || mcPct <= 0 ? 'bg-gray-400 shadow-none cursor-help' : 'bg-emerald-600 shadow-emerald-900/20'}`}
                    title={ticketMedio <= 0 ? "Dados insuficientes para cálculo" : ""}
                >
                    <span className="text-[9px] uppercase font-black opacity-80 mb-1">Equilíbrio (Pedidos)</span>
                    <p className="text-xl font-black">{ticketMedio <= 0 || mcPct <= 0 ? "0 und" : `${Math.ceil(breakEvenUnits)} und`}</p>
                </div>
                <div className={`p-4 rounded-2xl border shadow-md flex flex-col justify-center text-white transition-all ${
                    revenue <= 0 ? 'bg-slate-500 dark:bg-slate-700 border-slate-600' :
                    gapToBe > 0 
                        ? 'bg-red-600 dark:bg-red-700 border-red-750' 
                        : 'bg-emerald-600 dark:bg-emerald-700 border-emerald-750'
                }`}>
                    <span className="text-[9px] uppercase font-black opacity-90 mb-1">
                        {revenue <= 0 ? 'Status' : (gapToBe > 0 ? 'Status (Desequilibrado)' : 'Status (Equilibrado)')}
                    </span>
                    <p className="text-sm font-black uppercase tracking-tight">
                        {revenue <= 0 ? 'Aguardando Faturamento' : 
                         (gapToBe > 0 ? `DESEQUILIBRADO (Falta R$ ${gapToBe.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})})` : 'EQUILIBRADO 🎉')}
                    </p>
                </div>
            </div>

            {/* XANDE'S ADVISORY: TERMÔMETRO DO PONTO DE EQUILÍBRIO & REGRA DOS 10 DIAS */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 no-print">
                {/* 10-Day Rule Gauge Card */}
                <div className="lg:col-span-5 bg-white dark:bg-gray-900 p-6 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col justify-between">
                    <div>
                        <div className="flex items-center gap-2 mb-4">
                            <Scale className="text-brand-red h-5 w-5" />
                            <div>
                                <h3 className="text-xs font-black uppercase text-gray-400 tracking-wider">Termômetro dos 10 Primeiros Dias</h3>
                                <p className="text-[10px] text-gray-500">Métrica sugerida pelo Xande para máxima sobrevivência</p>
                            </div>
                        </div>

                        {revenue <= 0 ? (
                            <div className="bg-gray-50 dark:bg-gray-800/35 p-6 rounded-2xl text-center text-xs text-gray-500 italic font-sans">
                                Selecione um mês com faturamento cadastrado ou insira faturamento para habilitar o Termômetro do Ponto de Equilíbrio do Xande.
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {/* Visual 30-day timeline meter */}
                                <div>
                                    <div className="flex justify-between text-[11px] font-bold text-gray-400 mb-1">
                                        <span>Início do Mês</span>
                                        <span className={breakEvenDaysActual <= 10 ? "text-emerald-500 font-extrabold" : "text-gray-400"}>Dia 10 (Meta)</span>
                                        <span>Fim do Mês</span>
                                    </div>
                                    <div className="relative h-6 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center p-1 overflow-hidden">
                                        {/* Meta day marker */}
                                        <div className="absolute left-[33.33%] top-0 bottom-0 w-0.5 bg-gray-300 dark:bg-gray-700 z-10" />
                                        
                                        {/* Filled progress up to actual break even day */}
                                        <div 
                                            className={`h-full rounded-full transition-all duration-500 ${
                                                breakEvenDaysActual <= 10 
                                                    ? 'bg-emerald-500' 
                                                    : breakEvenDaysActual <= 20 
                                                        ? 'bg-amber-500' 
                                                        : 'bg-[#D90429]'
                                            }`}
                                            style={{ width: `${(breakEvenDaysActual / 30) * 100}%` }}
                                        />

                                        {/* Actual marker pin */}
                                        <div className="absolute inset-x-0 flex items-center justify-center pointer-events-none">
                                            <span className="text-[9px] font-black text-[#0F172A] bg-white border border-[#E2EBF0] px-2 py-0.5 rounded shadow-sm tabular-nums">
                                                Dia {Math.ceil(breakEvenDaysActual)}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Advisory Diagnosis */}
                                {(() => {
                                    const days = Math.ceil(breakEvenDaysActual);
                                    let rating = {
                                        icon: <Award className="text-emerald-500 h-8 w-8 shrink-0 animate-bounce" />,
                                        badge: "Perfeito (ZONA DE SEGURANÇA)",
                                        text: `Você alcança o ponto de equilíbrio no dia ${days} do mês! Os outros ${30 - days} dias representam lucro limpo e abundância para sua empresa. Continue com as rédeas firmes no CFI!`,
                                        bgClass: "bg-emerald-50/10 border-emerald-500/30 dark:bg-emerald-950/20 dark:border-emerald-800/60",
                                        titleClass: "text-emerald-600 dark:text-emerald-400 font-extrabold",
                                        textClass: "text-emerald-800 dark:text-emerald-100 font-medium"
                                    };

                                    if (days > 10 && days <= 20) {
                                        rating = {
                                            icon: <TrendingUp className="text-amber-500 h-8 w-8 shrink-0" />,
                                            badge: "Alerta Médio (ZONA RETRANCADA)",
                                            text: `Você leva ${days} dias do mês para pagar o aluguel e as contas faturadas. Sobram apenas ${30 - days} dias para gerar lucro real. Recomendo usar o Simulador de Alavancas ao lado para baixar para 10 dias!`,
                                            bgClass: "bg-amber-50/10 border-amber-500/30 dark:bg-amber-950/20 dark:border-amber-800/60",
                                            titleClass: "text-amber-600 dark:text-amber-400 font-extrabold",
                                            textClass: "text-amber-800 dark:text-amber-100 font-medium"
                                        };
                                    } else if (days > 20) {
                                        rating = {
                                            icon: <AlertTriangle className="text-brand-red h-8 w-8 shrink-0 animate-pulse" />,
                                            badge: "Alerta Crítico (ZONA DE PERIGO)",
                                            text: `Você passa ${days} dias do mês trabalhando puramente no vermelho! Se houver uma semana de chuva ou quebra de máquina, você cai no prejuízo. Seu foco de vida deve ser diminuir despesas fixas ou bater metas de CMV urgente!`,
                                            bgClass: "bg-red-500/10 border-red-500/40 dark:bg-red-950/40 dark:border-red-900/60",
                                            titleClass: "text-red-600 dark:text-red-400 font-black",
                                            textClass: "text-red-900 dark:text-red-100 font-medium"
                                        };
                                    }

                                    return (
                                        <div className={`p-4 rounded-xl border flex gap-3 items-start leading-snug animate-fade-in ${rating.bgClass}`}>
                                            {rating.icon}
                                            <div className="space-y-1">
                                                <span className={`text-[11px] uppercase tracking-widest block ${rating.titleClass}`}>{rating.badge}</span>
                                                <p className={`text-xs font-sans leading-relaxed ${rating.textClass}`}>{rating.text}</p>
                                            </div>
                                        </div>
                                    );
                                })()}
                            </div>
                        )}
                    </div>
                    <div className="pt-4 border-t border-gray-100 dark:border-gray-800 mt-4">
                        <p className="text-[10px] text-gray-500 font-sans leading-relaxed italic text-center">
                            "Bater o Ponto de Equilíbrio nos primeiros 10 dias do mês te dá o fôlego necessário para tomar boas decisões estratégicas sobre o negócio."
                        </p>
                    </div>
                </div>

                {/* Simulated Leverage "E Se..." Panel */}
                <div className="lg:col-span-7 bg-white dark:bg-gray-900 p-6 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col justify-between">
                    <div>
                        <div className="flex items-center gap-2 mb-4">
                            <Sparkles className="text-[#D90429] h-5 w-5" />
                            <div>
                                <h3 className="text-xs font-black uppercase text-gray-400 tracking-wider">Simulador do Xande ("E Se...?")</h3>
                                <p className="text-[10px] text-gray-500">Mude os parâmetros para simular metas fáceis de CMV e ticket</p>
                            </div>
                        </div>

                        {/* Slide Adjustments */}
                        <div className="space-y-4 font-sans text-xs">
                            {/* CMV Adjustment */}
                            <div className="space-y-1.5">
                                <div className="flex justify-between items-center text-[11px]">
                                    <span className="font-bold text-gray-650 dark:text-gray-300">Meta: Reduzir Perdas de CMV (Insumos)</span>
                                    <span className="text-brand-red font-black">-{simulatedCmvDecrease}% no CMV</span>
                                </div>
                                <input 
                                    type="range" 
                                    min="0" 
                                    max="15" 
                                    step="0.5" 
                                    value={simulatedCmvDecrease}
                                    onChange={e => setSimulatedCmvDecrease(parseFloat(e.target.value))}
                                    className="w-full h-1.5 bg-gray-100 dark:bg-gray-800 rounded-lg appearance-none cursor-pointer accent-[#D90429]"
                                />
                                <p className="text-[9px] text-gray-400">Padronizar receitas (ficha técnica) ou negociar as perdas puxa o ponto de equilíbrio para baixo.</p>
                            </div>

                            {/* Fixed Cost Adjustment */}
                            <div className="space-y-1.5">
                                <div className="flex justify-between items-center text-[11px]">
                                    <span className="font-bold text-gray-650 dark:text-gray-300">Meta: Cortar Custos Fixos (CFI)</span>
                                    <span className="text-brand-red font-black">-R$ {simulatedFixedCostDecrease} /mês</span>
                                </div>
                                <input 
                                    type="range" 
                                    min="0" 
                                    max={Math.max(5000, Math.ceil(fixedCosts))} 
                                    step="100" 
                                    value={simulatedFixedCostDecrease}
                                    onChange={e => setSimulatedFixedCostDecrease(parseFloat(e.target.value))}
                                    className="w-full h-1.5 bg-gray-100 dark:bg-gray-800 rounded-lg appearance-none cursor-pointer accent-[#D90429]"
                                />
                                <p className="text-[9px] text-gray-400">Diminuir gastos com internet, aluguel, sistemas caros ou despesas desnecessárias de escritório.</p>
                            </div>

                            {/* Ticket increase via Upsell */}
                            <div className="space-y-1.5">
                                <div className="flex justify-between items-center text-[11px]">
                                    <span className="font-bold text-gray-650 dark:text-gray-300">Meta: Aumentar Ticket Médio via Upsell</span>
                                    <span className="text-emerald-500 font-black">+R$ {simulatedTicketIncrease} no Pedido</span>
                                </div>
                                <input 
                                    type="range" 
                                    min="0" 
                                    max="30" 
                                    step="1" 
                                    value={simulatedTicketIncrease}
                                    onChange={e => setSimulatedTicketIncrease(parseFloat(e.target.value))}
                                    className="w-full h-1.5 bg-gray-100 dark:bg-gray-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                                />
                                <p className="text-[9px] text-gray-400">Suas vendas de molhos extras, adicionais, porções de fritas e sucos geram altíssimo lucro de transação.</p>
                            </div>
                        </div>

                    </div>

                    {/* Simulation Comparison Output */}
                    <div className="mt-5 p-4 bg-[#EFF6FF] border border-blue-200 rounded-2xl text-[#0F172A]">
                        <div className="grid grid-cols-3 gap-3 text-center border-b border-blue-200/80 pb-3 mb-3">
                            <div>
                                <span className="text-[9px] uppercase font-black text-[#64748B]">Ponto de Equilíbrio</span>
                                <p className="text-xs font-bold text-[#64748B] line-through tabular-nums">R$ {breakEvenR$.toLocaleString('pt-BR', {maximumFractionDigits: 0})}</p>
                                <p className="text-sm font-black text-[#DC2626] tabular-nums">R$ {simulatedBreakEvenR$.toLocaleString('pt-BR', {maximumFractionDigits: 0})}</p>
                            </div>
                            <div>
                                <span className="text-[9px] uppercase font-black text-[#64748B]">Meta de Pedidos</span>
                                <p className="text-xs font-bold text-[#64748B] line-through tabular-nums">{ticketMedio <= 0 ? "0" : `${Math.ceil(breakEvenUnits)}`} und</p>
                                <p className="text-sm font-black text-[#059669] tabular-nums">{simulatedBreakEvenUnits <= 0 ? "0" : `${Math.ceil(simulatedBreakEvenUnits)}`} und</p>
                            </div>
                            <div>
                                <span className="text-[9px] uppercase font-black text-[#64748B]">Dia de Pagamento</span>
                                <p className="text-xs font-bold text-[#64748B] line-through tabular-nums">Dia {Math.ceil(breakEvenDaysActual)}</p>
                                <p className="text-sm font-black text-[#2563EB] tabular-nums">Dia {Math.ceil(breakEvenDaysSimulated)}</p>
                            </div>
                        </div>

                        {breakEvenR$ - simulatedBreakEvenR$ > 0 ? (
                            <div className="text-left flex items-start gap-2 text-xs text-[#334155] animate-fade-in leading-relaxed font-sans">
                                <CheckCircle2 className="text-[#059669] h-5 w-5 shrink-0 mt-0.5" />
                                <p>
                                    Ao bater essas metas de simulação, você ganha de volta de faturamento de equilíbrio <strong className="text-[#059669] tabular-nums">R$ {(breakEvenR$ - simulatedBreakEvenR$).toLocaleString('pt-BR', {maximumFractionDigits: 0})}</strong> por mês! Isso equivale a <strong className="text-[#059669] tabular-nums">{Math.ceil(Math.max(0, breakEvenUnits - simulatedBreakEvenUnits))} pedidos a menos</strong> de cansaço operacional, atingindo o equilíbrio financeiro <strong className="text-[#2563EB] tabular-nums">{Math.ceil(Math.max(0, breakEvenDaysActual - breakEvenDaysSimulated))} dias mais cedo</strong> no mês!
                                </p>
                            </div>
                        ) : (
                            <p className="text-[10px] text-[#64748B] font-sans italic text-center">Ajuste os controles deslizantes acima para simular metas do Xande.</p>
                        )}
                    </div>
                </div>
            </div>

            {/* Didactic Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 no-print">
                {/* A) Comparativo de Receita */}
                <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col">
                    <div className="flex justify-between items-center mb-6">
                        <h4 className="text-xs font-bold uppercase text-gray-400 flex items-center gap-2">
                           <BarChart3 size={14}/> Comparativo de Receita
                        </h4>
                        <button title="Explicar o que este gráfico comparativo mostra" onClick={() => setChartHelp('comparativo')} className="text-gray-400 hover:text-brand-red"><HelpCircle size={14}/></button>
                    </div>
                    {/* Added explicit style minHeight to fix Recharts in production */}
                    <div className="flex-1" style={{ minHeight: '320px', width: '100%' }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={barData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.1} />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} />
                                <YAxis axisLine={false} tickLine={false} tickFormatter={(v) => `R$ ${v/1000}k`} />
                                <Tooltip formatter={(v: number) => `R$ ${v.toLocaleString()}`} />
                                <Legend verticalAlign="top" height={36}/>
                                <Bar dataKey="valor" radius={[6, 6, 0, 0]} name="Valor (R$)">
                                    {barData.map((entry, index) => <Cell key={index} fill={entry.fill} />)}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* B) Progresso Rumo ao Equilíbrio */}
                <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col">
                    <div className="flex justify-between items-center mb-6">
                        <h4 className="text-xs font-bold uppercase text-gray-400 flex items-center gap-2">
                           <Activity size={14}/> Progresso Rumo ao Equilíbrio
                        </h4>
                        <button title="Explicar o que este gráfico de progresso mostra" onClick={() => setChartHelp('progresso')} className="text-gray-400 hover:text-brand-red"><HelpCircle size={14}/></button>
                    </div>
                    <div className="flex-1 flex flex-col items-center justify-center p-8">
                        <div className="w-full bg-gray-100 dark:bg-gray-800 h-12 rounded-full overflow-hidden relative shadow-inner">
                            <div 
                                className={`h-full transition-all duration-1000 ${progressPct >= 100 ? 'bg-emerald-500' : progressPct > 80 ? 'bg-amber-500' : 'bg-brand-red'}`} 
                                style={{ width: `${Math.min(100, progressPct)}%` }}
                            ></div>
                            <div className="absolute inset-0 flex items-center justify-center font-black text-sm mix-blend-difference text-white">
                                {progressPct.toFixed(1)}% DA META
                            </div>
                        </div>
                        <div className="mt-8 grid grid-cols-2 w-full gap-4 text-center">
                            <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
                                <span className="text-[10px] uppercase font-bold text-gray-400">Realizado</span>
                                <p className="text-lg font-bold text-gray-900 dark:text-white">R$ {revenue.toLocaleString()}</p>
                            </div>
                            <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
                                <span className="text-[10px] uppercase font-bold text-gray-400">Meta</span>
                                <p className="text-lg font-bold text-gray-900 dark:text-white">R$ {breakEvenR$.toLocaleString(undefined, {maximumFractionDigits: 0})}</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* D) Sensibilidade do Equilíbrio */}
                <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col">
                    <div className="flex justify-between items-center mb-6">
                        <h4 className="text-xs font-bold uppercase text-gray-400 flex items-center gap-2">
                           <TrendingUp size={14}/> Sensibilidade do Equilíbrio
                        </h4>
                        <button title="Explicar o que este gráfico de sensibilidade mostra" onClick={() => setChartHelp('sensibilidade')} className="text-gray-400 hover:text-brand-red"><HelpCircle size={14}/></button>
                    </div>
                    {/* Added explicit style minHeight to fix Recharts in production */}
                    <div className="flex-1" style={{ minHeight: '320px', width: '100%' }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={sensitivityData}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.1} />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} label={{ value: 'Variação % CV', position: 'insideBottom', offset: -5 }} />
                                <YAxis axisLine={false} tickLine={false} tickFormatter={(v) => `R$ ${Math.round(v/1000)}k`} />
                                <Tooltip formatter={(v: number) => `R$ ${v.toLocaleString()}`} />
                                <Legend verticalAlign="top" align="right" height={36}/>
                                <Line type="monotone" dataKey="be" stroke="#D90429" strokeWidth={3} dot={{ r: 6 }} name="Receita Equilíbrio" />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* Part 1: Lançamentos Extras with Categories & Subcategories */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden shadow-xl no-print">
                <div className="p-6 border-b border-gray-200 dark:border-gray-800 flex justify-between items-center bg-gray-50/50 dark:bg-gray-950/50">
                    <h3 className="font-bold text-gray-900 dark:text-white uppercase text-sm">Detalhamento de Gastos Variáveis</h3>
                    <div className="flex gap-2">
                        <button title="Gerenciar as categorias dos lançamentos extras" onClick={() => setIsCatModalOpen(true)} className="p-2 text-gray-400 hover:text-brand-red transition"><Settings size={18}/></button>
                    </div>
                </div>
                
                <div className="p-4 grid grid-cols-2 md:grid-cols-5 gap-3 items-end border-b border-gray-100 dark:border-gray-800">
                    <div>
                        <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Categoria</label>
                        <select 
                            value={newEntry.category} 
                            onChange={e => setNewEntry({...newEntry, category: e.target.value, subcategory: ''})}
                            className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded p-2 text-xs text-gray-900 dark:text-white outline-none"
                        >
                            {customCats.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                        </select>
                    </div>
                    <div className="relative">
                        <div className="flex justify-between items-center mb-1">
                            <label className="text-[10px] uppercase font-bold text-gray-400 block">Subcategoria</label>
                            <button title="Gerenciar as subcategorias dos lançamentos extras" onClick={() => setIsSubModalOpen(true)} className="text-blue-500 hover:text-blue-600 text-[9px] uppercase font-bold">Gerenciar</button>
                        </div>
                        <input 
                            list="subcats-datalist"
                            type="text" 
                            placeholder="Buscar/Digitar..." 
                            value={newEntry.subcategory}
                            onChange={e => setNewEntry({...newEntry, subcategory: e.target.value})}
                            className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded p-2 text-xs text-gray-900 dark:text-white outline-none"
                        />
                        <datalist id="subcats-datalist">
                            {currentSubcatsList.map(s => <option key={s.id} value={s.name} />)}
                        </datalist>
                    </div>
                    <div>
                        <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Data</label>
                        <input 
                            type="date" 
                            value={newEntry.date}
                            onChange={e => setNewEntry({...newEntry, date: e.target.value})}
                            className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded p-2 text-xs text-gray-900 dark:text-white outline-none"
                        />
                    </div>
                    <div>
                        <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Valor (R$)</label>
                        <input 
                            type="number" 
                            value={newEntry.value || ''}
                            onChange={e => setNewEntry({...newEntry, value: parseFloat(e.target.value) || 0})}
                            className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded p-2 text-xs text-gray-900 dark:text-white outline-none"
                        />
                    </div>
                    <button title="Adicionar este lançamento extra à conta do ponto de equilíbrio" 
                        onClick={handleAddEntry}
                        className="bg-brand-red text-white p-2 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-red-700 transition"
                    >
                        <Plus size={16}/> Adicionar
                    </button>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-gray-50 dark:bg-black/20 text-gray-400 text-[10px] uppercase font-bold">
                            <tr>
                                <th className="px-6 py-3">Categoria</th>
                                <th className="px-6 py-3">Subcategoria</th>
                                <th className="px-6 py-3">Data</th>
                                <th className="px-6 py-3 text-right">Valor (R$)</th>
                                <th className="px-6 py-3 w-10"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-xs">
                            {localEntries.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-6 py-12 text-center text-gray-500 italic">Nenhum lançamento para este mês.</td>
                                </tr>
                            )}
                            {[...localEntries].sort((a,b) => b.date.localeCompare(a.date)).map(entry => (
                                <tr key={entry.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                                    <td className="px-6 py-3 flex items-center gap-2">
                                        <span className={`w-2 h-2 rounded-full ${entry.category === 'Compras' ? 'bg-red-500' : entry.category === 'Tx Entrega' ? 'bg-blue-500' : 'bg-pink-500'}`}></span>
                                        <span className="font-bold text-gray-500">{entry.category}</span>
                                    </td>
                                    <td className="px-6 py-3 font-bold text-gray-900 dark:text-white uppercase">{entry.subcategory}</td>
                                    <td className="px-6 py-3 text-gray-500">{entry.date.split('-').reverse().join('/')}</td>
                                    <td className="px-6 py-3 text-right font-mono font-bold">R$ {entry.value.toFixed(2)}</td>
                                    <td className="px-6 py-3">
                                        <button title="Excluir este lançamento extra da lista" onClick={() => setLocalEntries(localEntries.filter(e => e.id !== entry.id))} className="text-gray-400 hover:text-red-500 transition">
                                            <Trash2 size={14}/>
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot className="bg-gray-50 dark:bg-gray-950/50">
                            <tr>
                                <td colSpan={3} className="px-6 py-4 text-right text-[10px] font-black uppercase text-gray-400">Total Lançamentos Extras (Simulação)</td>
                                <td className="px-6 py-4 text-right font-black text-lg text-gray-900 dark:text-white">R$ {dynamicExtras.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</td>
                                <td></td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>

            {/* MODALS */}
            <Modal isOpen={isCatModalOpen} onClose={() => setIsCatModalOpen(false)} title="Gerenciar Categorias">
                <div className="space-y-4">
                    <p className="text-xs text-gray-500">Categorias essenciais para o cálculo (Compras e Tx Entrega) são bloqueadas.</p>
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                        {customCats.map(cat => (
                            <div key={cat.id} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-800 rounded border border-gray-100 dark:border-gray-700">
                                <span className={`text-sm font-bold ${cat.isLocked ? 'text-gray-400' : 'text-gray-700 dark:text-gray-200'}`}>
                                    {cat.name} {cat.isLocked && <Lock size={12} className="inline ml-1 opacity-50"/>}
                                </span>
                                {!cat.isLocked && (
                                    <button title="Excluir esta categoria de lançamentos" 
                                        onClick={() => {
                                            if (localEntries.some(e => e.category === cat.name)) return alert("Categoria possui lançamentos ativos.");
                                            setCustomCats(customCats.filter(c => c.id !== cat.id));
                                        }}
                                        className="text-red-500 hover:bg-red-50 p-1 rounded"
                                    >
                                        <Trash2 size={14}/>
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                    <div className="pt-4 border-t border-gray-100 dark:border-gray-800 flex gap-2">
                        <input id="new-cat-input" type="text" placeholder="Nova categoria..." className="flex-1 p-2 border rounded text-sm dark:bg-gray-800 outline-none focus:border-brand-red" />
                        <button title="Adicionar esta nova categoria à lista" 
                            onClick={() => {
                                const input = document.getElementById('new-cat-input') as HTMLInputElement;
                                if (!input.value) return;
                                setCustomCats([...customCats, { id: Math.random().toString(), name: input.value, isLocked: false }]);
                                input.value = '';
                            }}
                            className="bg-brand-red text-white px-4 py-2 rounded text-xs font-bold uppercase"
                        >
                            Adicionar
                        </button>
                    </div>
                </div>
            </Modal>

            <Modal isOpen={isSubModalOpen} onClose={() => setIsSubModalOpen(false)} title={`Subcategorias: ${newEntry.category}`}>
                <div className="space-y-4">
                    <p className="text-xs text-gray-500">Adicione fornecedores ou prestadores para facilitar o lançamento.</p>
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                        {currentSubcatsList.length === 0 && <p className="text-center py-4 text-gray-400 italic text-xs">Nenhuma subcategoria cadastrada.</p>}
                        {currentSubcatsList.map(sub => (
                            <div key={sub.id} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-800 rounded border border-gray-100 dark:border-gray-700">
                                <span className="text-sm font-bold text-gray-700 dark:text-gray-200">{sub.name}</span>
                                <button title="Excluir esta subcategoria da lista" 
                                    onClick={() => setSubCats(subCats.filter(s => s.id !== sub.id))}
                                    className="text-red-500 hover:bg-red-50 p-1 rounded"
                                >
                                    <Trash2 size={14}/>
                                </button>
                            </div>
                        ))}
                    </div>
                    <div className="pt-4 border-t border-gray-100 dark:border-gray-800 flex gap-2">
                        <input id="new-sub-input" type="text" placeholder="Ex: Fornecedor Carne..." className="flex-1 p-2 border rounded text-sm dark:bg-gray-800 outline-none focus:border-brand-red" />
                        <button title="Adicionar esta nova subcategoria à lista" 
                            onClick={() => {
                                const input = document.getElementById('new-sub-input') as HTMLInputElement;
                                if (!input.value) return;
                                const catObj = customCats.find(c => c.name === newEntry.category);
                                if (catObj) setSubCats([...subCats, { id: Math.random().toString(), name: input.value, categoryId: catObj.id }]);
                                input.value = '';
                            }}
                            className="bg-brand-red text-white px-4 py-2 rounded text-xs font-bold uppercase"
                        >
                            Adicionar
                        </button>
                    </div>
                </div>
            </Modal>

            <ChartHelpModal 
                type={chartHelp} 
                onClose={() => setChartHelp(null)} 
            />
        </div>
    );
};

// HELPER COMPONENTS
const Modal: React.FC<{ isOpen: boolean, onClose: () => void, title: string, children: React.ReactNode }> = ({ isOpen, onClose, title, children }) => {
    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0F172A]/40 backdrop-blur-[2px] p-4 animate-fade-in">
            <div className="bg-white dark:bg-gray-900 w-full max-w-md rounded-xl shadow-2xl overflow-hidden border border-gray-200 dark:border-gray-800">
                <div className="p-4 border-b flex justify-between items-center bg-gray-50 dark:bg-gray-800">
                    <h4 className="font-bold text-sm uppercase text-gray-700 dark:text-white">{title}</h4>
                    <button title="Fechar esta explicação" onClick={onClose} className="text-gray-400 hover:text-gray-900"><X size={20}/></button>
                </div>
                <div className="p-6">
                    {children}
                </div>
            </div>
        </div>
    );
};

const ChartHelpModal: React.FC<{ type: string | null, onClose: () => void }> = ({ type, onClose }) => {
    if (!type) return null;
    
    const contents: Record<string, { title: string, text: string }> = {
        'comparativo': {
            title: 'Comparativo de Receita',
            text: 'Compara sua Receita do Mês com a Receita de Equilíbrio (CF ÷ MC%). Se a barra Faltante for maior que zero, é quanto falta vender para cobrir todos os custos.'
        },
        'progresso': {
            title: 'Progresso Rumo ao Equilíbrio',
            text: 'Mostra a porcentagem do caminho percorrido para atingir a Receita de Equilíbrio. 100% significa que você pagou todas as contas e agora começa a ter lucro real.'
        },
        'composicao': {
            title: 'Composição do Custo Variável',
            text: 'Mostra como seu custo variável se distribui entre componentes do mês. Ideal para identificar onde o dinheiro está saindo (Insumos vs Taxas vs Extras).'
        },
        'sensibilidade': {
            title: 'Sensibilidade do Equilíbrio',
            text: 'Simula como a Receita de Equilíbrio muda quando seu % de custo variável melhora ou piora. Menor % de Custo Variável = Menor Receita de Equilíbrio necessária.'
        }
    };

    return (
        <Modal isOpen={!!type} onClose={onClose} title="Entendendo o Gráfico">
            <div className="space-y-4">
                <h5 className="font-black text-brand-red text-lg uppercase">{contents[type].title}</h5>
                <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">{contents[type].text}</p>
                <div className="pt-4 flex justify-end">
                    <button title="Fechar esta explicação" onClick={onClose} className="bg-brand-red text-white px-6 py-2 rounded font-bold uppercase text-xs">Entendi</button>
                </div>
            </div>
        </Modal>
    );
};

export default BreakEven;
