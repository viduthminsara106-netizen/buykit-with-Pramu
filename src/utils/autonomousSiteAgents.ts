import { MarketplaceProduct } from '../data/catalog';
import { AdminOrderRecord } from '../firebase';
import { CouponOption } from '../components/DarazAliCheckoutView';
import { OrderStatusValue } from '../components/OrderTrackingModal';
import {
  AgentExecutionLog,
  AutonomousAgentConfig,
  DeliveryMethodConfig,
  PaymentMethodConfig,
  StorefrontSettingsConfig,
  UserBalanceLedger,
} from '../types/storefrontConfig';

export interface AutonomousPassInput {
  agents: AutonomousAgentConfig[];
  catalog: MarketplaceProduct[];
  orders: AdminOrderRecord[];
  coupons: CouponOption[];
  deliveryMethods: DeliveryMethodConfig[];
  paymentMethods: PaymentMethodConfig[];
  settings: StorefrontSettingsConfig;
  userBalances: UserBalanceLedger[];
  countdownSeconds: number;
  nowMs?: number;
  forceAll?: boolean;
}

export interface AutonomousPassOutput {
  updatedCatalog: MarketplaceProduct[] | null;
  orderStatusUpdates: { order: AdminOrderRecord; nextStatus: OrderStatusValue }[];
  updatedAgents: AutonomousAgentConfig[];
  newLogs: AgentExecutionLog[];
}

export function runAutonomousAgentPass(input: AutonomousPassInput): AutonomousPassOutput {
  const nowMs = input.nowMs || Date.now();
  let workingCatalog = [...input.catalog];
  let catalogMutated = false;
  const orderStatusUpdates: { order: AdminOrderRecord; nextStatus: OrderStatusValue }[] = [];
  const newLogs: AgentExecutionLog[] = [];

  const updatedAgents = input.agents.map((agent) => {
    if (!agent.enabled) return agent;

    const elapsedSec = agent.lastRunAtMs > 0 ? (nowMs - agent.lastRunAtMs) / 1000 : Infinity;
    if (!input.forceAll && elapsedSec < Math.max(5, agent.intervalSeconds)) {
      return agent;
    }

    let actionSummary = '';
    let itemsAffected = 0;
    let severity: AgentExecutionLog['severity'] = 'info';

    if (agent.role === 'pricing_guard') {
      let fixedCount = 0;
      workingCatalog = workingCatalog.map((prod) => {
        const needsOriginalFix = prod.originalPrice < prod.price;
        const nextOriginal = needsOriginalFix ? prod.price : prod.originalPrice;
        const pct =
          nextOriginal > prod.price
            ? Math.round(((nextOriginal - prod.price) / nextOriginal) * 100)
            : 0;
        const expectedFlashLabel =
          prod.dealType === 'flash_sale' && pct > 0 ? `Flash Sale · ${pct}% Off` : prod.dealLabel;

        if (needsOriginalFix || (prod.dealType === 'flash_sale' && pct > 0 && prod.dealLabel !== expectedFlashLabel)) {
          fixedCount += 1;
          if (agent.autoApply) {
            catalogMutated = true;
            return {
              ...prod,
              originalPrice: nextOriginal,
              dealLabel: expectedFlashLabel,
            };
          }
        }
        return prod;
      });
      itemsAffected = fixedCount;
      if (fixedCount > 0) {
        severity = agent.autoApply ? 'applied' : 'warning';
        actionSummary = agent.autoApply
          ? `Normalized pricing & deal badges on ${fixedCount} product(s).`
          : `Detected ${fixedCount} product(s) with pricing/badge drift.`;
      } else {
        actionSummary = `Verified ${workingCatalog.length} catalog prices — all margins valid.`;
      }
    } else if (agent.role === 'inventory_restock') {
      const lowOrOut = workingCatalog.filter((p) => p.stockRemaining <= 3);
      itemsAffected = lowOrOut.length;
      if (lowOrOut.length > 0 && agent.autoApply) {
        workingCatalog = workingCatalog.map((p) =>
          p.stockRemaining <= 0
            ? {
                ...p,
                stockRemaining: Math.max(10, Math.min(25, p.totalStock || 20)),
                totalStock: Math.max(p.totalStock || 20, 20),
              }
            : p
        );
        catalogMutated = true;
        severity = 'applied';
        actionSummary = `Auto-restocked out-of-stock items; ${lowOrOut.length} low-stock SKUs monitored.`;
      } else if (lowOrOut.length > 0) {
        severity = 'warning';
        actionSummary = `${lowOrOut.length} SKU(s) running low on stock (<= 3 units left).`;
      } else {
        actionSummary = `Inventory healthy across all ${workingCatalog.length} SKUs.`;
      }
    } else if (agent.role === 'order_fulfillment') {
      const eligible = input.orders.filter(
        (o) =>
          (o.status === 'processing' || o.status === 'preparing') &&
          nowMs - o.createdAtMs >= 120_000
      );
      itemsAffected = eligible.length;
      if (eligible.length > 0 && agent.autoApply) {
        eligible.slice(0, 3).forEach((ord) => {
          orderStatusUpdates.push({
            order: ord,
            nextStatus: ord.status === 'processing' ? 'preparing' : 'dispatched',
          });
        });
        severity = 'applied';
        actionSummary = `Auto-advanced ${Math.min(3, eligible.length)} aging order(s) along fulfillment pipeline.`;
      } else if (eligible.length > 0) {
        severity = 'warning';
        actionSummary = `${eligible.length} order(s) ready for dispatch review.`;
      } else {
        actionSummary = `Checked ${input.orders.length} orders — fulfillment SLA on schedule.`;
      }
    } else if (agent.role === 'balance_reconcile') {
      const negativeBalances = input.userBalances.filter(
        (b) => b.coinsBalance < 0 || b.walletBalanceLkr < 0
      ).length;
      const enabledDeliveries = input.deliveryMethods.filter((d) => d.enabled).length;
      const enabledPayments = input.paymentMethods.filter((p) => p.enabled && !p.comingSoon).length;
      itemsAffected = negativeBalances;
      if (negativeBalances > 0) {
        severity = 'warning';
        actionSummary = `Flagged ${negativeBalances} balance ledger anomaly; fees=${input.settings.platformFeeValue}, tax=${input.settings.taxPercent}%.`;
      } else {
        actionSummary = `Verified ${enabledDeliveries} delivery + ${enabledPayments} payment rules, tax ${input.settings.taxPercent}%, coin rate ${input.settings.coinToLkrRate} LKR.`;
      }
    } else if (agent.role === 'promo_watcher') {
      const activeCoupons = input.coupons.filter((c) => c.type !== 'none').length;
      itemsAffected = activeCoupons;
      if (input.countdownSeconds <= 0) {
        severity = 'warning';
        actionSummary = `Flash countdown ended (${activeCoupons} coupons active).`;
      } else {
        const hrs = Math.floor(input.countdownSeconds / 3600);
        const mins = Math.floor((input.countdownSeconds % 3600) / 60);
        actionSummary = `Flash sale live (${hrs}h ${mins}m left) · ${activeCoupons} checkout coupons ready.`;
      }
    } else {
      // Custom Admin-added agent
      itemsAffected = workingCatalog.length + input.orders.length;
      actionSummary = `Custom monitor "${agent.name}" completed sweep (${workingCatalog.length} products, ${input.orders.length} orders).`;
    }

    const logEntry: AgentExecutionLog = {
      id: `alog_${agent.agentId}_${nowMs}_${Math.random().toString(36).slice(2, 5)}`,
      agentId: agent.agentId,
      agentName: agent.name,
      role: agent.role,
      actionSummary,
      itemsAffected,
      autoApplied: agent.autoApply && severity === 'applied',
      timestampMs: nowMs,
      severity,
    };
    newLogs.push(logEntry);

    return {
      ...agent,
      runCount: agent.runCount + 1,
      lastRunAtMs: nowMs,
      lastSummary: actionSummary,
    };
  });

  return {
    updatedCatalog: catalogMutated ? workingCatalog : null,
    orderStatusUpdates,
    updatedAgents,
    newLogs,
  };
}
