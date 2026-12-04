import { CouponOption } from '../components/DarazAliCheckoutView';
import {
  DeliveryMethodConfig,
  PaymentMethodConfig,
  PickupHubConfig,
  StorefrontSettingsConfig,
} from '../types/storefrontConfig';

export interface PricingLineItemInput {
  price: number;
  originalPrice: number;
  quantity: number;
}

export interface CheckoutPricingInput {
  items: PricingLineItemInput[];
  coupon?: CouponOption | null;
  deliveryMethod?: DeliveryMethodConfig | null;
  pickupHub?: PickupHubConfig | null;
  paymentMethod?: PaymentMethodConfig | null;
  settings: StorefrontSettingsConfig;
  baseCountryShippingLkr: number;
  freeShippingVoucherApplied: boolean;
  redeemCoins: boolean;
  userCoinsBalance: number;
  applyWalletBalance: boolean;
  userWalletBalanceLkr: number;
}

export interface CheckoutPricingResult {
  totalUnits: number;
  itemsOriginalTotal: number;
  itemsSubtotal: number;
  storefrontDealSavings: number;
  couponDiscountAmount: number;
  coinsRedeemedCount: number;
  coinsDiscountAmount: number;
  deliveryBaseFee: number;
  deliveryFeeAmount: number;
  deliveryRebateAmount: number;
  vouchersAndRebatesTotal: number;
  platformFeeAmount: number;
  taxAmount: number;
  paymentAdjustmentSigned: number; // positive = surcharge fee, negative = payment discount
  walletCreditApplied: number;
  preWalletTotal: number;
  finalPayableAmount: number;
  totalCombinedSavings: number;
  estimatedCoinsEarned: number;
  meetsMinOrder: boolean;
}

export function calculateCheckoutPricing(input: CheckoutPricingInput): CheckoutPricingResult {
  const {
    items,
    coupon,
    deliveryMethod,
    pickupHub,
    paymentMethod,
    settings,
    baseCountryShippingLkr,
    freeShippingVoucherApplied,
    redeemCoins,
    userCoinsBalance,
    applyWalletBalance,
    userWalletBalanceLkr,
  } = input;

  const totalUnits = items.reduce((sum, i) => sum + Math.max(0, i.quantity), 0);
  const itemsSubtotal = Math.max(
    0,
    Math.round(items.reduce((sum, i) => sum + Math.max(0, i.price) * Math.max(0, i.quantity), 0))
  );
  const itemsOriginalTotal = Math.max(
    itemsSubtotal,
    Math.round(
      items.reduce(
        (sum, i) => sum + Math.max(i.originalPrice, i.price, 0) * Math.max(0, i.quantity),
        0
      )
    )
  );
  const storefrontDealSavings = Math.max(0, itemsOriginalTotal - itemsSubtotal);

  if (itemsSubtotal <= 0) {
    return {
      totalUnits,
      itemsOriginalTotal: 0,
      itemsSubtotal: 0,
      storefrontDealSavings: 0,
      couponDiscountAmount: 0,
      coinsRedeemedCount: 0,
      coinsDiscountAmount: 0,
      deliveryBaseFee: 0,
      deliveryFeeAmount: 0,
      deliveryRebateAmount: 0,
      vouchersAndRebatesTotal: 0,
      platformFeeAmount: 0,
      taxAmount: 0,
      paymentAdjustmentSigned: 0,
      walletCreditApplied: 0,
      preWalletTotal: 0,
      finalPayableAmount: 0,
      totalCombinedSavings: 0,
      estimatedCoinsEarned: 0,
      meetsMinOrder: true,
    };
  }

  // 1. Coupon Discount
  let couponDiscountAmount = 0;
  if (coupon && coupon.type !== 'none' && itemsSubtotal >= (coupon.minSpend || 0)) {
    if (coupon.type === 'flat') {
      couponDiscountAmount = Math.min(Math.round(itemsSubtotal * 0.8), Math.max(0, coupon.value));
    } else if (coupon.type === 'percent') {
      const raw = Math.round((itemsSubtotal * Math.max(0, coupon.value)) / 100);
      couponDiscountAmount = coupon.maxCap > 0 ? Math.min(coupon.maxCap, raw) : raw;
    }
  }

  // 2. BuyKit Coins Redemption (live rate & live max % from Admin Settings)
  const coinRate = Math.max(0.01, settings.coinToLkrRate || 1);
  const maxCoinsPct = Math.min(100, Math.max(0, settings.maxCoinRedeemPercent ?? 10));
  let coinsDiscountAmount = 0;
  let coinsRedeemedCount = 0;
  if (redeemCoins && userCoinsBalance > 0 && maxCoinsPct > 0) {
    const maxAllowedLkr = Math.round((itemsSubtotal * maxCoinsPct) / 100);
    const availableUserLkr = Math.floor(userCoinsBalance * coinRate);
    coinsDiscountAmount = Math.max(
      0,
      Math.min(maxAllowedLkr, availableUserLkr, itemsSubtotal - couponDiscountAmount)
    );
    coinsRedeemedCount = Math.min(
      userCoinsBalance,
      Math.ceil(coinsDiscountAmount / coinRate)
    );
  }

  // 3. Delivery Fee & Pickup Hub Rebate
  let deliveryBaseFee = Math.max(0, Math.round(baseCountryShippingLkr));
  let deliveryRebateAmount = 0;

  if (deliveryMethod) {
    if (deliveryMethod.feeType === 'free') {
      deliveryBaseFee = 0;
    } else if (deliveryMethod.feeType === 'percent') {
      deliveryBaseFee = Math.round((itemsSubtotal * Math.max(0, deliveryMethod.feeValue)) / 100);
    } else {
      deliveryBaseFee = Math.max(0, Math.round(deliveryMethod.feeValue));
    }

    if (deliveryMethod.isPickupHub) {
      deliveryRebateAmount = Math.max(
        0,
        Math.round(pickupHub?.rebateLkr ?? deliveryMethod.rebateLkr ?? 0)
      );
    } else if (deliveryMethod.rebateLkr > 0) {
      deliveryRebateAmount = Math.round(deliveryMethod.rebateLkr);
    }
  }

  const thresholdToUse =
    deliveryMethod && deliveryMethod.freeOverLkr > 0
      ? deliveryMethod.freeOverLkr
      : settings.freeShippingThresholdLkr;

  const qualifiesForAutoFreeShipping =
    thresholdToUse > 0 &&
    itemsSubtotal >= thresholdToUse &&
    deliveryMethod?.code !== 'express';

  const qualifiesFreeVoucher =
    deliveryMethod?.code === 'standard' && freeShippingVoucherApplied;

  const deliveryFeeAmount =
    deliveryMethod?.feeType === 'free' || qualifiesForAutoFreeShipping || qualifiesFreeVoucher
      ? 0
      : deliveryBaseFee;

  // 4. Combine Vouchers + Coins + Delivery Rebate (never exceed merchandise subtotal)
  const vouchersAndRebatesTotal = Math.min(
    itemsSubtotal,
    couponDiscountAmount + coinsDiscountAmount + deliveryRebateAmount
  );

  // 5. Platform Fee (flat LKR or % of net subtotal)
  const netMerchandise = Math.max(0, itemsSubtotal - vouchersAndRebatesTotal);
  const platformFeeAmount =
    settings.platformFeeType === 'percent'
      ? Math.round((netMerchandise * Math.max(0, settings.platformFeeValue)) / 100)
      : Math.max(0, Math.round(settings.platformFeeValue));

  // 6. Tax / VAT
  const taxAmount =
    settings.taxPercent > 0
      ? Math.round((netMerchandise * Math.max(0, settings.taxPercent)) / 100)
      : 0;

  // 7. Payment Method Fee / Discount Adjustment
  const prePaymentTotal = netMerchandise + deliveryFeeAmount + platformFeeAmount + taxAmount;
  let paymentAdjustmentSigned = 0;
  if (paymentMethod && paymentMethod.adjustmentType !== 'none' && paymentMethod.adjustmentValue > 0) {
    if (paymentMethod.adjustmentType === 'fee_flat') {
      paymentAdjustmentSigned = Math.round(paymentMethod.adjustmentValue);
    } else if (paymentMethod.adjustmentType === 'fee_percent') {
      paymentAdjustmentSigned = Math.round(
        (prePaymentTotal * paymentMethod.adjustmentValue) / 100
      );
    } else if (paymentMethod.adjustmentType === 'discount_flat') {
      paymentAdjustmentSigned = -Math.min(prePaymentTotal, Math.round(paymentMethod.adjustmentValue));
    } else if (paymentMethod.adjustmentType === 'discount_percent') {
      paymentAdjustmentSigned = -Math.min(
        prePaymentTotal,
        Math.round((prePaymentTotal * paymentMethod.adjustmentValue) / 100)
      );
    }
  }

  const preWalletTotal = Math.max(0, prePaymentTotal + paymentAdjustmentSigned);

  // 8. Wallet LKR Credit
  const walletCreditApplied =
    applyWalletBalance && userWalletBalanceLkr > 0
      ? Math.min(preWalletTotal, Math.round(userWalletBalanceLkr))
      : 0;

  const finalPayableAmount = Math.max(0, preWalletTotal - walletCreditApplied);

  const paymentDiscountAbs = paymentAdjustmentSigned < 0 ? Math.abs(paymentAdjustmentSigned) : 0;
  const shippingSaved = Math.max(0, deliveryBaseFee - deliveryFeeAmount);
  const totalCombinedSavings =
    storefrontDealSavings +
    vouchersAndRebatesTotal +
    paymentDiscountAbs +
    shippingSaved +
    walletCreditApplied;

  const earnPct = Math.min(100, Math.max(0, settings.coinEarnRatePercent ?? 2));
  const estimatedCoinsEarned =
    finalPayableAmount > 0 && earnPct > 0
      ? Math.max(1, Math.round(((finalPayableAmount * earnPct) / 100) / coinRate))
      : 0;

  const meetsMinOrder =
    settings.minOrderAmountLkr <= 0 || itemsSubtotal >= settings.minOrderAmountLkr;

  return {
    totalUnits,
    itemsOriginalTotal,
    itemsSubtotal,
    storefrontDealSavings,
    couponDiscountAmount,
    coinsRedeemedCount,
    coinsDiscountAmount,
    deliveryBaseFee,
    deliveryFeeAmount,
    deliveryRebateAmount,
    vouchersAndRebatesTotal,
    platformFeeAmount,
    taxAmount,
    paymentAdjustmentSigned,
    walletCreditApplied,
    preWalletTotal,
    finalPayableAmount,
    totalCombinedSavings,
    estimatedCoinsEarned,
    meetsMinOrder,
  };
}
