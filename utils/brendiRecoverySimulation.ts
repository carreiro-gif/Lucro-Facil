export interface BrendiRecoverySimulationReport {
  ok?: boolean;
  dryRun?: boolean;
  queue?: {
    eventsSeen?: number;
    distinctOrdersSeen?: number;
    existingOrdersInBatch?: number | null;
    newOrdersInBatch?: number | null;
    queueMayHaveMore?: boolean;
    eventTypes?: Record<string, number>;
  };
  snapshotBefore?: {
    brendiOrders?: {
      count?: number;
      december2026Count?: number;
      december2026TotalSum?: number;
      incompleteZeroTotalCount?: number;
    };
  } | null;
  errors?: Array<{ code?: string; status?: number }>;
  stopReason?: string | null;
}

export const BRENDI_RECOVERY_SIMULATION_BODY = { dryRun: true } as const;

const money = (value: unknown) =>
  (typeof value === 'number' && Number.isFinite(value) ? value : 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const count = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

export function summarizeBrendiRecoverySimulation(report: BrendiRecoverySimulationReport): string[] {
  const queue = report.queue || {};
  const snapshot = report.snapshotBefore?.brendiOrders || {};
  const lines = [
    `Eventos esperando na fila da Brendi (primeira leitura): ${count(queue.eventsSeen)}.`,
    `Pedidos diferentes nessa leitura: ${count(queue.distinctOrdersSeen)}.`,
    `Desses, já estão no sistema: ${count(queue.existingOrdersInBatch)}.`,
    `Desses, ainda não estão no sistema: ${count(queue.newOrdersInBatch)}.`,
    `Registros incompletos de R$ 0,00 hoje no sistema: ${count(snapshot.incompleteZeroTotalCount)}.`,
    `Dezembro/2026 já gravado no sistema: ${count(snapshot.december2026Count)} pedidos, ${money(snapshot.december2026TotalSum)}.`,
  ];
  if (queue.queueMayHaveMore) {
    lines.push('A fila veio cheia: pode haver mais eventos depois dessa primeira leitura.');
  } else {
    lines.push('A fila não veio cheia nessa leitura.');
  }
  lines.push('Simulação concluída: nada foi gravado, apagado ou confirmado para a Brendi.');
  return lines;
}
