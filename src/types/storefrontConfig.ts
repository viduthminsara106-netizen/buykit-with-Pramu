import { resolveAssetUrl } from '../utils/assetResolver';

export interface StorefrontSettingsConfig {
  settingId: string;
  brandName: string;
  brandSubtitle: string;
  announcementEnabled: boolean;
  announcementText: string;
  heroSectionTitle: string;
  cartHelperText: string;
  checkoutHelperText: string;
  supportPhone: string;
  supportEmail: string;
  footerCopyrightText: string;
  platformFeeType: 'flat' | 'percent';
  platformFeeValue: number;
  taxPercent: number;
  coinToLkrRate: number;
  maxCoinRedeemPercent: number;
  coinEarnRatePercent: number;
  minOrderAmountLkr: number;
  freeShippingThresholdLkr: number;
  autoAgentEnabled: boolean;
  autoAgentTickSeconds: number;
}

export interface DeliveryMethodConfig {
  methodId: string;
  code: string;
  name: string;
  etaText: string;
  description: string;
  feeType: 'flat' | 'free' | 'percent';
  feeValue: number;
  freeOverLkr: number;
  rebateLkr: number;
  badgeText: string;
  isPickupHub: boolean;
  enabled: boolean;
  sortOrder: number;
}

export type PaymentAdjustmentType =
  | 'none'
  | 'fee_flat'
  | 'fee_percent'
  | 'discount_flat'
  | 'discount_percent';

export interface PaymentMethodConfig {
  methodId: string;
  code: string;
  name: string;
  subtitle: string;
  badgeText: string;
  instructions: string;
  adjustmentType: PaymentAdjustmentType;
  adjustmentValue: number;
  enabled: boolean;
  comingSoon: boolean;
  sortOrder: number;
}

export interface StorefrontCategoryConfig {
  categoryId: string;
  name: string;
  imageUrl: string;
  enabled: boolean;
  sortOrder: number;
}

export interface PickupHubConfig {
  hubId: string;
  name: string;
  city: string;
  address: string;
  hours: string;
  rebateLkr: number;
  enabled: boolean;
}

export type AutonomousAgentRole =
  | 'pricing_guard'
  | 'inventory_restock'
  | 'order_fulfillment'
  | 'balance_reconcile'
  | 'promo_watcher'
  | 'custom';

export interface AutonomousAgentConfig {
  agentId: string;
  name: string;
  role: AutonomousAgentRole;
  description: string;
  enabled: boolean;
  autoApply: boolean;
  intervalSeconds: number;
  runCount: number;
  lastRunAtMs: number;
  lastSummary: string;
}

export interface AgentExecutionLog {
  id: string;
  agentId: string;
  agentName: string;
  role: AutonomousAgentRole;
  actionSummary: string;
  itemsAffected: number;
  autoApplied: boolean;
  timestampMs: number;
  severity: 'info' | 'applied' | 'warning';
}

export interface UserBalanceLedger {
  userId: string;
  email: string;
  displayName: string;
  coinsBalance: number;
  walletBalanceLkr: number;
}

export type RegistrationPerkType =
  | 'coupon_discount'
  | 'starter_coins'
  | 'free_shipping'
  | 'custom_gift';

export interface RegistrationPerkConfig {
  perkId: string;
  title: string;
  badgeText: string;
  description: string;
  perkType: RegistrationPerkType;
  couponCode: string;
  discountType: 'flat' | 'percent';
  discountValue: number;
  minSpend: number;
  maxCap: number;
  bonusCoins: number;
  enabled: boolean;
  sortOrder: number;
}

export const DEFAULT_REGISTRATION_PERKS: RegistrationPerkConfig[] = [];

export const DEFAULT_STARTER_COINS = 1250;

export const DEFAULT_STOREFRONT_SETTINGS: StorefrontSettingsConfig = {
  settingId: 'main',
  brandName: 'buykit with pramu',
  brandSubtitle: '',
  announcementEnabled: true,
  announcementText:
    'Islandwide Express Delivery · LANKAQR & PayHere 3D-Secure · BuyKit Choice Deals',
  heroSectionTitle: 'SuperDeals & Flash Offers',
  cartHelperText: 'Coupons, BuyKit Coins & Wallet Credits applied cleanly at Checkout',
  checkoutHelperText: '100% Buyer Protection · Real-Time Waybill Tracking & PDF Invoice',
  supportPhone: '+94 11 234 5678',
  supportEmail: 'support@buykit.lk',
  footerCopyrightText: 'buykit with pramu · Sri Lanka Global Choice Marketplace',
  platformFeeType: 'flat',
  platformFeeValue: 29,
  taxPercent: 0,
  coinToLkrRate: 1,
  maxCoinRedeemPercent: 10,
  coinEarnRatePercent: 2,
  minOrderAmountLkr: 0,
  freeShippingThresholdLkr: 15000,
  autoAgentEnabled: true,
  autoAgentTickSeconds: 20,
};

export const DEFAULT_DELIVERY_METHODS: DeliveryMethodConfig[] = [
  {
    methodId: 'del_standard',
    code: 'standard',
    name: 'Standard Courier',
    etaText: '2–4 days',
    description: 'Reliable islandwide doorstep courier delivery',
    feeType: 'flat',
    feeValue: 350,
    freeOverLkr: 15000,
    rebateLkr: 0,
    badgeText: 'Islandwide',
    isPickupHub: false,
    enabled: true,
    sortOrder: 1,
  },
  {
    methodId: 'del_express',
    code: 'express',
    name: 'Priority 24h',
    etaText: 'Next-day dispatch',
    description: 'Guaranteed priority dispatch from Colombo Central Hub',
    feeType: 'flat',
    feeValue: 450,
    freeOverLkr: 0,
    rebateLkr: 0,
    badgeText: 'Fastest',
    isPickupHub: false,
    enabled: true,
    sortOrder: 2,
  },
  {
    methodId: 'del_pickup_hub',
    code: 'pickup_hub',
    name: 'Pickup Hub',
    etaText: 'Same-day ready',
    description: 'Collect at any BuyKit Locker & save Rs. 150 instantly',
    feeType: 'free',
    feeValue: 0,
    freeOverLkr: 0,
    rebateLkr: 150,
    badgeText: '-Rs. 150 Rebate',
    isPickupHub: true,
    enabled: true,
    sortOrder: 3,
  },
];

export const DEFAULT_PAYMENT_METHODS: PaymentMethodConfig[] = [
  {
    methodId: 'pay_card_express',
    code: 'card_express',
    name: 'Credit / Debit Card',
    subtitle: 'Instant 3D-Secure Visa / Mastercard LKR payment',
    badgeText: 'VISA / MC',
    instructions: 'Verified via PayHere 3D-Secure Gateway',
    adjustmentType: 'none',
    adjustmentValue: 0,
    enabled: true,
    comingSoon: false,
    sortOrder: 1,
  },
  {
    methodId: 'pay_cod',
    code: 'cod',
    name: 'Cash on Delivery',
    subtitle: 'Pay in LKR cash when your package arrives',
    badgeText: 'COD',
    instructions: 'Please keep exact LKR cash ready at delivery',
    adjustmentType: 'none',
    adjustmentValue: 0,
    enabled: true,
    comingSoon: false,
    sortOrder: 2,
  },
  {
    methodId: 'pay_lanka_qr',
    code: 'lanka_qr',
    name: 'LankaQR / Bank App Scan',
    subtitle: "BOC, People's, Sampath, Q+, Solo, FriMi or Genie",
    badgeText: 'LANKAQR',
    instructions: 'Scan the generated LANKAQR code using any Sri Lankan banking app',
    adjustmentType: 'none',
    adjustmentValue: 0,
    enabled: true,
    comingSoon: false,
    sortOrder: 3,
  },
  {
    methodId: 'pay_koko_installments',
    code: 'koko_installments',
    name: 'Koko / BuyKit PayLater (3x 0%)',
    subtitle: '3x interest-free installments coming soon',
    badgeText: 'Coming Soon',
    instructions: '3 monthly 0% interest installments',
    adjustmentType: 'none',
    adjustmentValue: 0,
    enabled: true,
    comingSoon: true,
    sortOrder: 4,
  },
];

export const DEFAULT_STOREFRONT_CATEGORIES: StorefrontCategoryConfig[] = [
  {
    categoryId: 'cat_audio_headphones',
    name: 'Audio & Headphones',
    imageUrl: resolveAssetUrl('/src/assets/images/product_audio_headphones_1794121197272.jpg'),
    enabled: true,
    sortOrder: 1,
  },
  {
    categoryId: 'cat_smartwatches',
    name: 'Smartwatches & Wearables',
    imageUrl: resolveAssetUrl('/src/assets/images/product_smartwatch_pro_1794121197679.jpg'),
    enabled: true,
    sortOrder: 2,
  },
  {
    categoryId: 'cat_cameras_drones',
    name: 'Cameras & Drones',
    imageUrl: resolveAssetUrl('/src/assets/images/product_camera_drone_1794121198906.jpg'),
    enabled: true,
    sortOrder: 3,
  },
  {
    categoryId: 'cat_computer_office',
    name: 'Computer & Office',
    imageUrl: resolveAssetUrl('/src/assets/images/product_powerbank_charger_1794123346828.jpg'),
    enabled: true,
    sortOrder: 4,
  },
  {
    categoryId: 'cat_home_lifestyle',
    name: 'Home & Lifestyle',
    imageUrl: resolveAssetUrl('/src/assets/images/product_espresso_maker_1794123345741.jpg'),
    enabled: true,
    sortOrder: 5,
  },
  {
    categoryId: 'cat_mobile_gaming',
    name: 'Mobile & Gaming Gear',
    imageUrl: resolveAssetUrl('/src/assets/images/product_gaming_controller_1794123345268.jpg'),
    enabled: true,
    sortOrder: 6,
  },
];

export const DEFAULT_PICKUP_HUBS: PickupHubConfig[] = [
  {
    hubId: 'hub_colombo_03',
    name: 'Colombo 03 Liberty Plaza Locker Hub',
    city: 'Colombo',
    address: 'Ground Floor Atrium, R.A. De Mel Mawatha, Colombo 03',
    hours: '8:30 AM – 9:30 PM Daily',
    rebateLkr: 150,
    enabled: true,
  },
  {
    hubId: 'hub_kandy_cc',
    name: 'Kandy City Centre Express Point',
    city: 'Kandy',
    address: 'Level 2 Service Counter, Dalada Veediya, Kandy',
    hours: '9:00 AM – 8:30 PM Daily',
    rebateLkr: 150,
    enabled: true,
  },
  {
    hubId: 'hub_galle_fort',
    name: 'Galle Wakwella Road Smart Hub',
    city: 'Galle',
    address: 'No. 48 Wakwella Road, Galle 80000',
    hours: '9:00 AM – 7:30 PM Daily',
    rebateLkr: 150,
    enabled: true,
  },
  {
    hubId: 'hub_negombo_beach',
    name: 'Negombo Main Street Collection Locker',
    city: 'Negombo',
    address: 'No. 112 Main Street, Negombo',
    hours: '9:00 AM – 8:00 PM Daily',
    rebateLkr: 150,
    enabled: true,
  },
];

export const DEFAULT_AUTONOMOUS_AGENTS: AutonomousAgentConfig[] = [
  {
    agentId: 'agent_pricing_guard',
    name: 'Pricing & Margin Guard Agent',
    role: 'pricing_guard',
    description:
      'Monitors catalog originalPrice, salePrice, and deal labels continuously to ensure discount tags and deal savings remain accurate.',
    enabled: true,
    autoApply: true,
    intervalSeconds: 20,
    runCount: 0,
    lastRunAtMs: 0,
    lastSummary: 'Standing by for next pricing consistency scan.',
  },
  {
    agentId: 'agent_inventory_restock',
    name: 'Inventory & Restock Agent',
    role: 'inventory_restock',
    description:
      'Watches SKU inventory levels across all departments, flags low-stock items, and auto-replenishes eligible items when enabled.',
    enabled: true,
    autoApply: false,
    intervalSeconds: 30,
    runCount: 0,
    lastRunAtMs: 0,
    lastSummary: 'Monitoring stock levels across marketplace SKUs.',
  },
  {
    agentId: 'agent_order_fulfillment',
    name: 'Auto-Fulfillment Courier Agent',
    role: 'order_fulfillment',
    description:
      'Monitors active customer orders and auto-advances eligible preparing orders into dispatch stages with live tracking updates.',
    enabled: true,
    autoApply: false,
    intervalSeconds: 30,
    runCount: 0,
    lastRunAtMs: 0,
    lastSummary: 'Monitoring pending dispatch queue.',
  },
  {
    agentId: 'agent_balance_reconcile',
    name: 'Balance & Fee Reconciliation Agent',
    role: 'balance_reconcile',
    description:
      'Audits platform fee rates, tax rules, coin exchange ratios, and user Coin/Wallet balances so checkout totals remain exact.',
    enabled: true,
    autoApply: true,
    intervalSeconds: 25,
    runCount: 0,
    lastRunAtMs: 0,
    lastSummary: 'All pricing rules and coin balances verified.',
  },
  {
    agentId: 'agent_promo_watcher',
    name: 'Promo & Countdown Watcher Agent',
    role: 'promo_watcher',
    description:
      'Monitors flash sale timers, store coupon rules, and announcement bar copy to keep campaigns active and synchronized.',
    enabled: true,
    autoApply: true,
    intervalSeconds: 20,
    runCount: 0,
    lastRunAtMs: 0,
    lastSummary: 'Flash timer & active coupons healthy.',
  },
];
