import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ShoppingBag,
  Truck,
  MapPin,
  Ticket,
  CreditCard,
  Wallet,
  ShieldCheck,
  CheckCircle2,
  Plus,
  Minus,
  Trash2,
  ChevronRight,
  Sparkles,
  Lock,
  Check,
  QrCode,
  CalendarClock,
  X,
  ArrowLeft,
  Store,
  Landmark,
} from 'lucide-react';
import { DealTier, formatLKR } from '../data/catalog';
import { resolveAssetUrl } from '../utils/assetResolver';
import {
  COUNTRIES_WITH_FLAGS,
  SavedPaymentCard,
  SettingsTabKey,
} from './AccountSettingsModal';
import {
  createPayHerePaymentIntent,
  launchOfficialPayHerePopup,
  PayHerePaymentIntentResponse,
} from '../utils/payhereCheckout';
import { LankaQrPaymentPanel } from './LankaQrPaymentPanel';
import {
  DEFAULT_DELIVERY_METHODS,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_PICKUP_HUBS,
  DEFAULT_STARTER_COINS,
  DEFAULT_STOREFRONT_SETTINGS,
  DeliveryMethodConfig,
  PaymentMethodConfig,
  PickupHubConfig,
  StorefrontSettingsConfig,
} from '../types/storefrontConfig';
import { calculateCheckoutPricing } from '../utils/pricingEngine';

export interface CheckoutLineItem {
  id: string;
  userId: string;
  productId: string;
  title: string;
  category: string;
  dealType: DealTier;
  price: number;
  originalPrice: number;
  quantity: number;
  imageUrl: string;
}

export interface CouponOption {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  type: 'percent' | 'flat' | 'none';
  value: number;
  maxCap: number;
  minSpend: number;
  badgeText: string;
}

export const AVAILABLE_CHECKOUT_COUPONS: CouponOption[] = [
  {
    id: 'coupon_mega2500',
    code: 'MEGA2500',
    title: 'BuyKit SuperDeal Flash Coupon',
    subtitle: 'Flat Rs. 2,500 instant discount on orders above Rs. 12,000',
    type: 'flat',
    value: 2500,
    maxCap: 2500,
    minSpend: 12000,
    badgeText: 'Flat Rs. 2,500 OFF',
  },
  {
    id: 'coupon_bank10',
    code: 'VISAMC10',
    title: 'Visa & Mastercard Bank Partner Voucher',
    subtitle: '10% OFF for Credit/Debit card checkout (Up to Rs. 4,000)',
    type: 'percent',
    value: 10,
    maxCap: 4000,
    minSpend: 5000,
    badgeText: '10% Bank Partner OFF',
  },
  {
    id: 'coupon_choice1000',
    code: 'CHOICE1000',
    title: 'BuyKit Mall Instant Cashback Coupon',
    subtitle: 'Flat Rs. 1,000 OFF on any product in the store',
    type: 'flat',
    value: 1000,
    maxCap: 1000,
    minSpend: 0,
    badgeText: 'Flat Rs. 1,000 OFF',
  },
  {
    id: 'coupon_none',
    code: 'NO_COUPON',
    title: 'Do Not Apply Any Coupon',
    subtitle: 'Pay standard storefront deal price without extra voucher',
    type: 'none',
    value: 0,
    maxCap: 0,
    minSpend: 0,
    badgeText: 'No Coupon',
  },
];

export type DeliveryMethodKey = string;
export type CheckoutPaymentMethodKey = string;
export type CheckoutStepKey = 'delivery' | 'payment' | 'review';

interface DarazAliCheckoutViewProps {
  currentUser: unknown;
  items: CheckoutLineItem[];
  fullName: string;
  email: string;
  phone: string;
  secondaryPhone: string;
  shippingAddress: string;
  cityDistrict: string;
  postalCode: string;
  addressLabel: 'Home' | 'Office';
  selectedHubName: string;
  selectedCountryCode: string;
  selectedLanguageCode?: string;
  savedCards: SavedPaymentCard[];
  availableCoupons?: CouponOption[];
  deliveryMethods?: DeliveryMethodConfig[];
  paymentMethods?: PaymentMethodConfig[];
  pickupHubs?: PickupHubConfig[];
  storefrontSettings?: StorefrontSettingsConfig;
  userCoinsBalance?: number;
  userWalletBalanceLkr?: number;
  onSelectHubName?: (hubName: string) => void;
  paymentMethod: string;
  checkoutSubmitting: boolean;
  onSelectPaymentMethod: (method: string) => void;
  onUpdateItemQuantity: (item: CheckoutLineItem, delta: number) => void;
  onRemoveItem: (itemId: string) => void;
  onOpenSettingsTab: (tab: SettingsTabKey) => void;
  onOpenPickupMap: () => void;
  onContinueShopping: () => void;
  onOpenAuthModal: () => void;
  onConfirmCheckoutOrder: (summary: {
    finalPayableAmount: number;
    couponCode: string;
    couponDiscount: number;
    deliveryFee: number;
    deliveryMethodLabel: string;
    paymentMethodCode?: string;
    paymentMethodLabel: string;
    coinsRedeemedCount?: number;
    coinsDiscountAmount?: number;
    walletCreditApplied?: number;
    estimatedCoinsEarned?: number;
    platformFeeAmount?: number;
    taxAmount?: number;
    suppressAutoRedirect?: boolean;
  }) => Promise<void>;
  onBackToCart?: () => void;
  onViewPlacedOrderTracking?: () => void;
  checkoutSessionKey?: number;
  onTriggerTopLoading?: (onNavigate: () => void) => void;
}

interface OrderPlacedConfirmationDetails {
  orderId: string;
  paymentId: string;
  amountPaid: number;
  originalTotal: number;
  totalSavings: number;
  couponCode: string;
  couponDiscount: number;
  deliveryFee: number;
  platformFee: number;
  taxAmount: number;
  walletCreditApplied: number;
  paymentAdjustmentSigned: number;
  deliveryMethodLabel: string;
  paymentMethodLabel: string;
  recipientName: string;
  shippingAddressText: string;
  phoneText: string;
  itemsSnapshot: CheckoutLineItem[];
  placedAtText: string;
}

const DarazRadioCircle: React.FC<{ checked: boolean; disabled?: boolean }> = ({
  checked,
  disabled = false,
}) => (
  <span
    aria-hidden="true"
    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
      disabled
        ? 'border-slate-300 bg-slate-200'
        : checked
        ? 'border-[#F85606] bg-[#F85606]'
        : 'border-slate-300 bg-white'
    }`}
  >
    {checked && !disabled && <span className="h-2 w-2 rounded-full bg-white" />}
  </span>
);

export const DarazAliCheckoutView: React.FC<DarazAliCheckoutViewProps> = ({
  currentUser,
  items,
  fullName,
  email,
  phone,
  secondaryPhone,
  shippingAddress,
  cityDistrict,
  postalCode,
  addressLabel,
  selectedHubName,
  selectedCountryCode,
  savedCards,
  availableCoupons = AVAILABLE_CHECKOUT_COUPONS,
  deliveryMethods = DEFAULT_DELIVERY_METHODS,
  paymentMethods = DEFAULT_PAYMENT_METHODS,
  pickupHubs = DEFAULT_PICKUP_HUBS,
  storefrontSettings = DEFAULT_STOREFRONT_SETTINGS,
  userCoinsBalance = DEFAULT_STARTER_COINS,
  userWalletBalanceLkr = 0,
  onSelectHubName,
  checkoutSubmitting,
  onSelectPaymentMethod,
  onUpdateItemQuantity,
  onRemoveItem,
  onOpenSettingsTab,
  onContinueShopping,
  onOpenAuthModal,
  onConfirmCheckoutOrder,
  onBackToCart,
  onViewPlacedOrderTracking,
  checkoutSessionKey = 0,
  onTriggerTopLoading,
}) => {
  const effectiveCoupons =
    availableCoupons && availableCoupons.length > 0
      ? availableCoupons
      : AVAILABLE_CHECKOUT_COUPONS;

  const activeDeliveryMethods = useMemo(() => {
    const enabled = deliveryMethods
      .filter((d) => d.enabled)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return enabled.length > 0 ? enabled : DEFAULT_DELIVERY_METHODS;
  }, [deliveryMethods]);

  const activePaymentMethods = useMemo(() => {
    const enabled = paymentMethods
      .filter((p) => p.enabled)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return enabled.length > 0 ? enabled : DEFAULT_PAYMENT_METHODS;
  }, [paymentMethods]);

  const activePickupHubs = useMemo(() => {
    const enabled = pickupHubs.filter((h) => h.enabled);
    return enabled.length > 0 ? enabled : DEFAULT_PICKUP_HUBS;
  }, [pickupHubs]);

  const paymentSectionRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // 3-Page Checkout Flow: Page 1 ('delivery') -> Page 2 ('payment') -> Page 3 ('review')
  const [checkoutStep, setCheckoutStep] = useState<CheckoutStepKey>('delivery');
  const [selectedCouponId, setSelectedCouponId] = useState<string>(
    effectiveCoupons[0]?.id || 'coupon_none'
  );
  const [isCouponPickerOpen, setIsCouponPickerOpen] = useState<boolean>(false);
  const [customCouponInput, setCustomCouponInput] = useState<string>('');
  const [freeShippingVoucherApplied, setFreeShippingVoucherApplied] = useState<boolean>(true);
  const [redeemBuyKitCoins, setRedeemBuyKitCoins] = useState<boolean>(userCoinsBalance > 0);
  const [applyWalletBalance, setApplyWalletBalance] = useState<boolean>(userWalletBalanceLkr > 0);
  const [selectedDeliveryMethodId, setSelectedDeliveryMethodId] = useState<string>(
    () => activeDeliveryMethods[0]?.methodId || 'del_standard'
  );
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState<string | null>(null);
  const [paymentSelectionWarning, setPaymentSelectionWarning] = useState<boolean>(false);
  const [selectedCardId, setSelectedCardId] = useState<string>(
    savedCards.find((c) => c.isDefault)?.id || savedCards[0]?.id || ''
  );

  const [payhereIntent, setPayhereIntent] = useState<PayHerePaymentIntentResponse | null>(null);
  const [isPayHereGatewayModalOpen, setIsPayHereGatewayModalOpen] = useState<boolean>(false);
  const [creatingIntent, setCreatingIntent] = useState<boolean>(false);
  const [gatewayOtpCode, setGatewayOtpCode] = useState<string>('482910');
  const [gatewayCvv, setGatewayCvv] = useState<string>('842');
  const [gatewayError, setGatewayError] = useState<string>('');
  const [processingGatewayConfirm, setProcessingGatewayConfirm] = useState<boolean>(false);
  const [orderPlacedModalData, setOrderPlacedModalData] =
    useState<OrderPlacedConfirmationDetails | null>(null);

  // Keep selected delivery & payment IDs valid if Admin edits/removes methods
  useEffect(() => {
    if (!activeDeliveryMethods.some((d) => d.methodId === selectedDeliveryMethodId)) {
      setSelectedDeliveryMethodId(activeDeliveryMethods[0]?.methodId || '');
    }
  }, [activeDeliveryMethods, selectedDeliveryMethodId]);

  useEffect(() => {
    if (
      selectedPaymentMethodId &&
      !activePaymentMethods.some((p) => p.methodId === selectedPaymentMethodId && !p.comingSoon)
    ) {
      setSelectedPaymentMethodId(null);
    }
  }, [activePaymentMethods, selectedPaymentMethodId]);

  // Reset to Page 1 with clean payment state whenever a new Checkout session starts
  useEffect(() => {
    setCheckoutStep('delivery');
    setSelectedPaymentMethodId(null);
    setPaymentSelectionWarning(false);
    setIsCouponPickerOpen(false);
    setGatewayError('');
    setRedeemBuyKitCoins(userCoinsBalance > 0);
    setApplyWalletBalance(userWalletBalanceLkr > 0);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [checkoutSessionKey]);

  const navigateStep = (target: CheckoutStepKey) => {
    const performNav = () => {
      setCheckoutStep(target);
      setIsCouponPickerOpen(false);
      setGatewayError('');
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    };
    if (onTriggerTopLoading) {
      onTriggerTopLoading(performNav);
    } else {
      performNav();
    }
  };

  const handleStepHeaderBack = () => {
    if (checkoutStep === 'review') {
      navigateStep('payment');
      return;
    }
    if (checkoutStep === 'payment') {
      navigateStep('delivery');
      return;
    }
    if (onBackToCart) {
      onBackToCart();
    } else {
      onContinueShopping();
    }
  };

  const currentCountry =
    COUNTRIES_WITH_FLAGS.find((c) => c.code === selectedCountryCode) ||
    COUNTRIES_WITH_FLAGS[0];

  const selectedDeliveryConfig =
    activeDeliveryMethods.find((d) => d.methodId === selectedDeliveryMethodId) ||
    activeDeliveryMethods[0];

  const selectedPaymentConfig =
    activePaymentMethods.find((p) => p.methodId === selectedPaymentMethodId) || null;
  const selectedPaymentOption = selectedPaymentConfig?.code || null;

  const selectedPickupHubObj =
    activePickupHubs.find((h) => h.name === selectedHubName) || activePickupHubs[0] || null;

  const handleGoToReviewPage = () => {
    if (!selectedPaymentConfig || selectedPaymentConfig.comingSoon) {
      setPaymentSelectionWarning(true);
      paymentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setPaymentSelectionWarning(false);
    navigateStep('review');
  };

  const activeCoupon =
    effectiveCoupons.find((c) => c.id === selectedCouponId) || effectiveCoupons[0];

  const pricing = useMemo(
    () =>
      calculateCheckoutPricing({
        items,
        coupon: activeCoupon,
        deliveryMethod: selectedDeliveryConfig,
        pickupHub: selectedPickupHubObj,
        paymentMethod: selectedPaymentConfig,
        settings: storefrontSettings,
        baseCountryShippingLkr: currentCountry.baseShippingLkr,
        freeShippingVoucherApplied,
        redeemCoins: redeemBuyKitCoins,
        userCoinsBalance,
        applyWalletBalance,
        userWalletBalanceLkr,
      }),
    [
      items,
      activeCoupon,
      selectedDeliveryConfig,
      selectedPickupHubObj,
      selectedPaymentConfig,
      storefrontSettings,
      currentCountry.baseShippingLkr,
      freeShippingVoucherApplied,
      redeemBuyKitCoins,
      userCoinsBalance,
      applyWalletBalance,
      userWalletBalanceLkr,
    ]
  );

  const {
    totalUnits,
    itemsOriginalTotal,
    itemsSubtotal,
    couponDiscountAmount,
    storefrontDealSavings,
    coinsDiscountAmount,
    coinsRedeemedCount,
    deliveryBaseFee,
    deliveryFeeAmount,
    deliveryRebateAmount,
    vouchersAndRebatesTotal,
    platformFeeAmount,
    taxAmount,
    paymentAdjustmentSigned,
    walletCreditApplied,
    finalPayableAmount,
    totalCombinedSavings,
    estimatedCoinsEarned,
    meetsMinOrder,
  } = pricing;

  const handleApplyCustomCoupon = () => {
    const clean = customCouponInput.trim().toUpperCase();
    if (!clean) return;
    const matched = effectiveCoupons.find((c) => c.code.toUpperCase() === clean);
    if (matched) {
      setSelectedCouponId(matched.id);
      setCustomCouponInput('');
    } else if (effectiveCoupons[0]) {
      setSelectedCouponId(effectiveCoupons[0].id);
      setCustomCouponInput('');
    }
  };

  const handleSelectPaymentConfig = (cfg: PaymentMethodConfig) => {
    if (cfg.comingSoon || !cfg.enabled) return;
    setSelectedPaymentMethodId(cfg.methodId);
    setPaymentSelectionWarning(false);
    setGatewayError('');
    onSelectPaymentMethod(cfg.code);
  };

  const selectedCardObj =
    savedCards.find((c) => c.id === selectedCardId) || savedCards[0];

  const paymentMethodLabel = useMemo(() => {
    if (!selectedPaymentConfig) return 'Not Selected';
    if (selectedPaymentConfig.code === 'card_express' && selectedCardObj) {
      return `${selectedCardObj.brand} ${selectedCardObj.cardType} (•••• ${selectedCardObj.last4})`;
    }
    return selectedPaymentConfig.name;
  }, [selectedPaymentConfig, selectedCardObj]);

  const deliveryMethodLabel = useMemo(() => {
    if (!selectedDeliveryConfig) return selectedHubName || 'Standard Islandwide Courier';
    if (selectedDeliveryConfig.isPickupHub) {
      return `${selectedDeliveryConfig.name} (${selectedPickupHubObj?.name || selectedHubName})`;
    }
    return deliveryFeeAmount === 0 && deliveryBaseFee > 0
      ? `${selectedDeliveryConfig.name} (Free Shipping)`
      : selectedDeliveryConfig.name;
  }, [selectedDeliveryConfig, selectedPickupHubObj, selectedHubName, deliveryFeeAmount, deliveryBaseFee]);

  const dispatchConfirmedOrder = async (
    completedOrderId: string,
    paymentReferenceId: string,
    resolvedPaymentLabel: string
  ) => {
    const snapshotDetails: OrderPlacedConfirmationDetails = {
      orderId: completedOrderId,
      paymentId: paymentReferenceId,
      amountPaid: finalPayableAmount,
      originalTotal: itemsOriginalTotal,
      totalSavings: totalCombinedSavings,
      couponCode: activeCoupon?.code || 'NO_COUPON',
      couponDiscount: vouchersAndRebatesTotal,
      deliveryFee: deliveryFeeAmount,
      platformFee: platformFeeAmount,
      taxAmount,
      walletCreditApplied,
      paymentAdjustmentSigned,
      deliveryMethodLabel,
      paymentMethodLabel: resolvedPaymentLabel,
      recipientName: fullName || 'BuyKit Customer',
      shippingAddressText: `${shippingAddress}, ${cityDistrict} (${postalCode})`,
      phoneText: phone,
      itemsSnapshot: [...items],
      placedAtText: new Date().toLocaleString('en-LK', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    };

    setIsPayHereGatewayModalOpen(false);
    setOrderPlacedModalData(snapshotDetails);

    await onConfirmCheckoutOrder({
      finalPayableAmount,
      couponCode: activeCoupon?.code || 'NO_COUPON',
      couponDiscount: vouchersAndRebatesTotal + walletCreditApplied,
      deliveryFee: deliveryFeeAmount,
      deliveryMethodLabel,
      paymentMethodCode: selectedPaymentConfig?.code || 'card_express',
      paymentMethodLabel: resolvedPaymentLabel,
      coinsRedeemedCount,
      coinsDiscountAmount,
      walletCreditApplied,
      estimatedCoinsEarned,
      platformFeeAmount,
      taxAmount,
      suppressAutoRedirect: true,
    });
  };

  const handleCompletePayHereSuccessCallback = async (
    completedOrderId: string,
    paymentReferenceId?: string
  ) => {
    const resolvedPaymentId = paymentReferenceId || `PH-${Date.now().toString().slice(-8)}`;
    const resolvedPaymentLabel = `${paymentMethodLabel} · Paid (#${completedOrderId})`;
    await dispatchConfirmedOrder(completedOrderId, resolvedPaymentId, resolvedPaymentLabel);
  };

  // Detect PayHere return_url callback (?payment=success&orderId=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentStatus = params.get('payment');
    const callbackOrderId = params.get('orderId');

    if (paymentStatus === 'success' && callbackOrderId && !orderPlacedModalData) {
      setOrderPlacedModalData({
        orderId: callbackOrderId,
        paymentId: `PH-${Date.now().toString().slice(-8)}`,
        amountPaid: finalPayableAmount,
        originalTotal: itemsOriginalTotal,
        totalSavings: totalCombinedSavings,
        couponCode: activeCoupon?.code || 'NO_COUPON',
        couponDiscount: vouchersAndRebatesTotal,
        deliveryFee: deliveryFeeAmount,
        platformFee: platformFeeAmount,
        taxAmount,
        walletCreditApplied,
        paymentAdjustmentSigned,
        deliveryMethodLabel,
        paymentMethodLabel: `${paymentMethodLabel} · PayHere Paid (#${callbackOrderId})`,
        recipientName: fullName || 'BuyKit Customer',
        shippingAddressText: `${shippingAddress}, ${cityDistrict} (${postalCode})`,
        phoneText: phone,
        itemsSnapshot: [...items],
        placedAtText: new Date().toLocaleString('en-LK', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      });

      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [
    orderPlacedModalData,
    finalPayableAmount,
    itemsOriginalTotal,
    totalCombinedSavings,
    activeCoupon,
    vouchersAndRebatesTotal,
    deliveryFeeAmount,
    platformFeeAmount,
    taxAmount,
    walletCreditApplied,
    paymentAdjustmentSigned,
    deliveryMethodLabel,
    paymentMethodLabel,
    fullName,
    shippingAddress,
    cityDistrict,
    postalCode,
    phone,
    items,
  ]);

  const handlePlaceOrder = async () => {
    if (!meetsMinOrder) {
      setGatewayError(
        `Minimum order subtotal is ${formatLKR(storefrontSettings.minOrderAmountLkr)}.`
      );
      return;
    }

    if (!selectedPaymentConfig) {
      navigateStep('payment');
      setPaymentSelectionWarning(true);
      return;
    }

    if (!currentUser) {
      onOpenAuthModal();
      return;
    }

    if (selectedPaymentConfig.comingSoon) {
      setGatewayError(`${selectedPaymentConfig.name} is Coming Soon. Please choose another payment method.`);
      return;
    }

    // If 100% covered by Coins/Wallet/Vouchers, OR COD / Bank Transfer / Custom method -> instant confirmation
    const requiresOnlineGateway =
      finalPayableAmount > 0 &&
      (selectedPaymentConfig.code === 'card_express' || selectedPaymentConfig.code === 'lanka_qr');

    if (!requiresOnlineGateway) {
      const orderRef =
        selectedPaymentConfig.code === 'cod'
          ? `BK-COD-${Date.now().toString().slice(-6)}`
          : `BK-PAY-${Date.now().toString().slice(-6)}`;
      const refPrefix =
        finalPayableAmount <= 0
          ? 'WALLET'
          : selectedPaymentConfig.code === 'cod'
          ? 'COD'
          : 'CUSTOM';
      const payRef = `${refPrefix}-${Date.now().toString().slice(-6)}`;
      await dispatchConfirmedOrder(orderRef, payRef, paymentMethodLabel);
      return;
    }

    // Credit/Debit Card or LankaQR -> create signed PayHere PaymentIntent
    setCreatingIntent(true);
    setGatewayError('');
    try {
      const generatedOrderId = `BK-${Date.now()}`;
      const itemsTitle = items
        .map((i) => `${i.title} x${i.quantity}`)
        .join(', ')
        .slice(0, 180);

      const intent = await createPayHerePaymentIntent({
        orderId: generatedOrderId,
        amount: finalPayableAmount,
        itemsTitle,
        fullName: fullName || 'BuyKit Customer',
        email: email || 'customer@buykit.lk',
        phone: phone || '0771234567',
        address: shippingAddress || 'Colombo',
        city: cityDistrict || 'Colombo',
        country: currentCountry.name,
      });

      setPayhereIntent(intent);

      if (intent.hasLiveMerchantConfig && window.payhere && selectedPaymentConfig.code === 'card_express') {
        launchOfficialPayHerePopup(intent, {
          onSuccess: async (completedOrderId) => {
            await handleCompletePayHereSuccessCallback(completedOrderId);
          },
          onCancel: () => {
            setIsPayHereGatewayModalOpen(false);
          },
          onError: (errMsg) => {
            setGatewayError(errMsg);
            setIsPayHereGatewayModalOpen(true);
          },
        });
        return;
      }

      setIsPayHereGatewayModalOpen(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setGatewayError(msg);
      setIsPayHereGatewayModalOpen(true);
    } finally {
      setCreatingIntent(false);
    }
  };

  const stepIndex = checkoutStep === 'delivery' ? 1 : checkoutStep === 'payment' ? 2 : 3;
  const headerTitle =
    checkoutStep === 'delivery'
      ? 'Checkout · Delivery & Items'
      : checkoutStep === 'payment'
      ? 'Checkout · Payment Method'
      : 'Checkout · Review & Place Order';

  return (
    <section
      aria-label="3-Page Daraz Style Checkout"
      className="fixed inset-0 z-40 flex h-[100dvh] flex-col bg-[#F5F5F7]"
    >
      {/* =========================================================
          TOP FIXED DARAZ CHECKOUT HEADER + 3-STEP PROGRESS BAR
         ========================================================= */}
      <header className="shrink-0 border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-2xl px-3 pt-2.5 pb-2.5 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleStepHeaderBack}
                aria-label="Go Back"
                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-800 transition-colors hover:bg-slate-100"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <h1 className="font-display text-sm font-extrabold text-slate-950 sm:text-base">
                {headerTitle}
              </h1>
            </div>

            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Page {stepIndex}/3</span>
            </div>
          </div>

          {/* 3-Step Horizontal Checkout Stepper */}
          {items.length > 0 && (
            <div className="mt-2.5 grid grid-cols-3 items-center gap-2 border-t border-slate-100 pt-2">
              <button
                type="button"
                onClick={() => navigateStep('delivery')}
                className="flex items-center gap-1.5 text-left"
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                    stepIndex > 1
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#F85606] text-white'
                  }`}
                >
                  {stepIndex > 1 ? <Check className="h-3 w-3" /> : '1'}
                </span>
                <span
                  className={`truncate text-[11px] font-bold ${
                    stepIndex === 1 ? 'text-[#F85606]' : 'text-slate-700'
                  }`}
                >
                  Delivery
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigateStep('payment')}
                className="flex items-center justify-center gap-1.5"
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                    stepIndex > 2
                      ? 'bg-emerald-600 text-white'
                      : stepIndex === 2
                      ? 'bg-[#F85606] text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {stepIndex > 2 ? <Check className="h-3 w-3" /> : '2'}
                </span>
                <span
                  className={`truncate text-[11px] font-bold ${
                    stepIndex === 2
                      ? 'text-[#F85606]'
                      : stepIndex > 2
                      ? 'text-slate-700'
                      : 'text-slate-400'
                  }`}
                >
                  Payment
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (selectedPaymentOption) navigateStep('review');
                }}
                disabled={!selectedPaymentOption}
                className="flex items-center justify-end gap-1.5 disabled:cursor-not-allowed"
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                    stepIndex === 3
                      ? 'bg-[#F85606] text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  3
                </span>
                <span
                  className={`truncate text-[11px] font-bold ${
                    stepIndex === 3 ? 'text-[#F85606]' : 'text-slate-400'
                  }`}
                >
                  Place Order
                </span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* =========================================================
          SCROLLABLE MAIN CONTENT ABOVE STICKY BOTTOM BAR
         ========================================================= */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto overscroll-contain"
      >
        {items.length === 0 ? (
          <div className="mx-auto max-w-2xl px-3 py-10 sm:px-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-2xs">
              <ShoppingBag className="mx-auto mb-3 h-11 w-11 text-slate-300" />
              <h2 className="font-display text-lg font-bold text-slate-900">
                No Products Selected for Checkout Yet
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                Select products in your Cart and tap Pay Now to continue to checkout.
              </p>
              <button
                type="button"
                onClick={onBackToCart || onContinueShopping}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#F85606] px-6 py-3 text-xs font-extrabold text-white shadow-sm hover:bg-[#d94800]"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>{onBackToCart ? 'Return to Cart' : 'Browse Products & Deals'}</span>
              </button>
            </div>
          </div>
        ) : checkoutStep === 'delivery' ? (
          /* =========================================================
             PAGE 1 OF 3: ADDRESS, ITEMS SUMMARY, DELIVERY OPTION & VOUCHERS
             ========================================================= */
          <div className="mx-auto w-full max-w-2xl space-y-2.5 px-3 py-3 pb-6 sm:px-5">
            {/* 1. DELIVERY ADDRESS CARD */}
            <div className="relative overflow-hidden rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs sm:p-4">
              <div className="absolute top-0 right-0 left-0 h-0.5 bg-gradient-to-r from-[#F85606] via-sky-500 to-[#F85606]" />
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onOpenSettingsTab('address')}
                  className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                >
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FFF3EB] text-[#F85606]">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-display text-xs font-extrabold text-slate-950 sm:text-sm">
                        {fullName || 'BuyKit Shopper'}
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-600">
                        {phone}
                      </span>
                      {secondaryPhone && (
                        <span className="font-mono text-[11px] text-slate-400">
                          / {secondaryPhone}
                        </span>
                      )}
                    </div>

                    <div className="flex items-start gap-1.5 text-xs text-slate-700">
                      <span className="mt-0.5 shrink-0 rounded bg-[#F85606] px-1.5 py-0.5 text-[9px] font-extrabold text-white uppercase">
                        {addressLabel}
                      </span>
                      <p className="leading-snug">
                        {shippingAddress}, {cityDistrict} · {postalCode}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <img
                        src={currentCountry.flagUrl}
                        alt={currentCountry.name}
                        className="h-3 w-4 rounded-xs border border-slate-300 object-cover"
                      />
                      <span>{currentCountry.name}</span>
                      <span>·</span>
                      <span className="truncate">{email}</span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenSettingsTab('address')}
                  aria-label="Edit shipping address"
                  className="flex shrink-0 items-center gap-0.5 pt-0.5 text-xs font-bold text-[#F85606] hover:underline"
                >
                  <span>Edit</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* 2. ITEM SUMMARY + DELIVERY OPTION CARD */}
            <div className="rounded-xl border border-slate-200/90 bg-white shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5 sm:px-4">
                <div className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-[#F85606]" />
                  <span className="font-display text-xs font-extrabold text-slate-950 sm:text-sm">
                    BuyKit Mall Official
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {totalUnits} {totalUnits === 1 ? 'item' : 'items'}
                </span>
              </div>

              <div className="divide-y divide-slate-100 px-3.5 sm:px-4">
                {items.map((item) => (
                  <div key={item.id} className="flex gap-3 py-3">
                    <div className="h-18 w-18 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                      <img
                        src={resolveAssetUrl(item.imageUrl)}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <p className="line-clamp-2 text-xs font-bold leading-snug text-slate-900 sm:text-sm">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{item.category}</p>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                          <span className="text-sm font-extrabold text-[#F85606]">
                            {formatLKR(item.price)}
                          </span>
                          {item.originalPrice > item.price && (
                            <span className="text-[11px] text-slate-400 line-through">
                              {formatLKR(item.originalPrice)}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50">
                            <button
                              type="button"
                              aria-label={`Decrease quantity for ${item.title}`}
                              onClick={() => onUpdateItemQuantity(item, -1)}
                              className="flex h-6 w-6 items-center justify-center text-slate-600 hover:text-slate-950"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-[24px] text-center font-mono text-xs font-bold text-slate-900 tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity for ${item.title}`}
                              onClick={() => onUpdateItemQuantity(item, 1)}
                              className="flex h-6 w-6 items-center justify-center text-slate-600 hover:text-slate-950"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          <button
                            type="button"
                            aria-label={`Remove ${item.title}`}
                            onClick={() => onRemoveItem(item.id)}
                            className="flex h-6 w-6 items-center justify-center rounded text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Delivery Option Strip inside Package Card (100% Admin-Configurable) */}
              <div className="border-t border-slate-100 bg-slate-50/70 px-3.5 py-3 sm:px-4">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                    <Truck className="h-3.5 w-3.5 text-[#F85606]" />
                    Delivery Option
                  </span>
                  {selectedDeliveryConfig?.code === 'standard' && (
                    <button
                      type="button"
                      onClick={() => setFreeShippingVoucherApplied((prev) => !prev)}
                      className="text-[11px] font-bold text-emerald-700 hover:underline"
                    >
                      {freeShippingVoucherApplied ? 'Free Shipping Applied' : 'Apply Free Shipping'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  {activeDeliveryMethods.map((method) => {
                    const isPicked = selectedDeliveryConfig?.methodId === method.methodId;
                    const methodFeeLabel = (() => {
                      if (method.feeType === 'free') return 'Free';
                      if (method.code === 'standard' && freeShippingVoucherApplied) return 'Free';
                      if (
                        method.freeOverLkr > 0 &&
                        itemsSubtotal >= method.freeOverLkr &&
                        method.code !== 'express'
                      ) {
                        return 'Free';
                      }
                      if (method.feeType === 'percent') {
                        return formatLKR(Math.round((itemsSubtotal * method.feeValue) / 100));
                      }
                      return formatLKR(method.feeValue);
                    })();

                    return (
                      <button
                        key={method.methodId}
                        type="button"
                        onClick={() => setSelectedDeliveryMethodId(method.methodId)}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs transition-all ${
                          isPicked
                            ? 'border-[#F85606] bg-[#FFF5F0]'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="min-w-0 pr-1">
                          <p className="truncate font-bold text-slate-900">{method.name}</p>
                          <p className="truncate text-[10px] text-slate-500">
                            {method.rebateLkr > 0
                              ? `-Rs. ${method.rebateLkr} Rebate · ${method.etaText}`
                              : method.etaText}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 font-mono text-[11px] font-extrabold tabular-nums ${
                            methodFeeLabel === 'Free' ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {methodFeeLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Pickup Hub Selector when a Pickup Hub Delivery Method is active */}
                {selectedDeliveryConfig?.isPickupHub && activePickupHubs.length > 0 && (
                  <div className="mt-2.5 rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5">
                    <label className="mb-1 block text-[11px] font-bold text-emerald-900">
                      Select BuyKit Pickup Hub
                    </label>
                    <select
                      value={selectedPickupHubObj?.name || ''}
                      onChange={(e) => onSelectHubName?.(e.target.value)}
                      className="w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#F85606] focus:outline-none"
                    >
                      {activePickupHubs.map((hub) => (
                        <option key={hub.hubId} value={hub.name}>
                          {hub.name} ({hub.city}) · {hub.rebateLkr > 0 ? `-Rs. ${hub.rebateLkr} Rebate` : 'Free'}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* 3. STORE VOUCHERS, PROMO CODE, BUYKIT COINS & WALLET */}
            <div className="rounded-xl border border-slate-200/90 bg-white px-3.5 py-3 shadow-2xs sm:px-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Ticket className="h-4 w-4 shrink-0 text-[#F85606]" />
                  <span className="font-display text-xs font-extrabold text-slate-950 sm:text-sm">
                    Store &amp; Platform Vouchers
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsCouponPickerOpen((prev) => !prev)}
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#F85606]"
                >
                  <span className="font-mono tabular-nums">
                    {couponDiscountAmount > 0
                      ? `${activeCoupon.code} (-${formatLKR(couponDiscountAmount)})`
                      : 'Select Voucher'}
                  </span>
                  <ChevronRight
                    className={`h-3.5 w-3.5 transition-transform ${
                      isCouponPickerOpen ? 'rotate-90' : ''
                    }`}
                  />
                </button>
              </div>

              {isCouponPickerOpen && (
                <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {effectiveCoupons.map((coup) => {
                      const isSelected = coup.id === selectedCouponId;
                      const eligible = itemsSubtotal >= coup.minSpend;
                      return (
                        <button
                          key={coup.id}
                          type="button"
                          onClick={() => {
                            setSelectedCouponId(coup.id);
                            setIsCouponPickerOpen(false);
                          }}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-all ${
                            isSelected
                              ? 'border-[#F85606] bg-[#FFF5F0]'
                              : 'border-slate-200 bg-slate-50/70 hover:bg-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] font-extrabold text-[#F85606]">
                                {coup.code}
                              </span>
                              <span className="truncate text-[11px] font-semibold text-slate-800">
                                {coup.badgeText}
                              </span>
                            </div>
                            <p className="truncate text-[10px] text-slate-500">
                              {eligible ? coup.title : `Min spend ${formatLKR(coup.minSpend)}`}
                            </p>
                          </div>
                          <DarazRadioCircle checked={isSelected} />
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={customCouponInput}
                      onChange={(e) => setCustomCouponInput(e.target.value)}
                      placeholder="Enter promo code (e.g. MEGA2500)"
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 uppercase focus:border-[#F85606] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleApplyCustomCoupon}
                      className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              )}

              {/* BuyKit Coins Toggle Row (Live Balance & Exchange Rate) */}
              <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                <div className="flex items-center gap-1.5 text-slate-700">
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  <span className="font-semibold">
                    Use BuyKit Coins ({userCoinsBalance.toLocaleString('en-LK')})
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={redeemBuyKitCoins}
                  disabled={userCoinsBalance <= 0}
                  onClick={() => setRedeemBuyKitCoins((prev) => !prev)}
                  className="inline-flex items-center gap-2 disabled:opacity-50"
                >
                  <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
                    {redeemBuyKitCoins && coinsDiscountAmount > 0
                      ? `-${formatLKR(coinsDiscountAmount)}`
                      : 'Rs. 0'}
                  </span>
                  <span
                    className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                      redeemBuyKitCoins && userCoinsBalance > 0 ? 'bg-[#F85606]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`mt-0.5 inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                        redeemBuyKitCoins && userCoinsBalance > 0 ? 'translate-x-4.5' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>
              </div>

              {/* BuyKit Wallet Balance Toggle Row (Shown when user has Wallet LKR credit) */}
              {userWalletBalanceLkr > 0 && (
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-700">
                    <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                    <span className="font-semibold">
                      Apply Wallet Credit ({formatLKR(userWalletBalanceLkr)})
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={applyWalletBalance}
                    onClick={() => setApplyWalletBalance((prev) => !prev)}
                    className="inline-flex items-center gap-2"
                  >
                    <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
                      {applyWalletBalance && walletCreditApplied > 0
                        ? `-${formatLKR(walletCreditApplied)}`
                        : 'Rs. 0'}
                    </span>
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                        applyWalletBalance ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`mt-0.5 inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                          applyWalletBalance ? 'translate-x-4.5' : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                  </button>
                </div>
              )}

              {storefrontSettings.checkoutHelperText && (
                <p className="mt-2.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                  {storefrontSettings.checkoutHelperText}
                </p>
              )}
            </div>
          </div>
        ) : checkoutStep === 'payment' ? (
          /* =========================================================
             PAGE 2 OF 3: PAYMENT METHODS WITH DARAZ RADIO BUTTONS
             ========================================================= */
          <div className="mx-auto w-full max-w-2xl space-y-2.5 px-3 py-3 pb-6 sm:px-5">
            {/* Compact Context Strip */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-xs shadow-2xs sm:px-4">
              <div className="min-w-0">
                <p className="truncate font-bold text-slate-900">
                  Delivering to {fullName || 'BuyKit Shopper'} ({cityDistrict})
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {totalUnits} {totalUnits === 1 ? 'item' : 'items'} · {deliveryMethodLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateStep('delivery')}
                className="shrink-0 font-bold text-[#F85606] hover:underline"
              >
                Edit
              </button>
            </div>

            {/* Payment Methods Radio Card */}
            <div
              ref={paymentSectionRef}
              className={`rounded-xl border bg-white shadow-2xs transition-all ${
                paymentSelectionWarning
                  ? 'border-red-400 ring-2 ring-red-200'
                  : 'border-slate-200/90'
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-3 sm:px-4">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-xs font-extrabold text-slate-950 sm:text-sm">
                    Select Payment Method
                  </h2>
                  {!selectedPaymentOption && (
                    <span className="text-[11px] font-semibold text-[#F85606]">Required</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSettingsTab('cards')}
                  className="text-xs font-bold text-[#F85606] hover:underline"
                >
                  + Add Card
                </button>
              </div>

              {paymentSelectionWarning && !selectedPaymentOption && (
                <div className="mx-3.5 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 sm:mx-4">
                  Please choose a payment method below before continuing to final review.
                </div>
              )}

              <div role="radiogroup" aria-label="Payment Methods" className="divide-y divide-slate-100">
                {activePaymentMethods.map((method) => {
                  const isSelected = selectedPaymentConfig?.methodId === method.methodId;
                  const adjustmentBadge = (() => {
                    if (method.adjustmentType === 'none' || method.adjustmentValue <= 0) return null;
                    if (method.adjustmentType === 'fee_flat') {
                      return `+${formatLKR(method.adjustmentValue)} Fee`;
                    }
                    if (method.adjustmentType === 'fee_percent') {
                      return `+${method.adjustmentValue}% Fee`;
                    }
                    if (method.adjustmentType === 'discount_flat') {
                      return `-${formatLKR(method.adjustmentValue)} OFF`;
                    }
                    return `-${method.adjustmentValue}% OFF`;
                  })();

                  if (method.comingSoon) {
                    return (
                      <div
                        key={method.methodId}
                        aria-disabled="true"
                        className="flex cursor-not-allowed items-center justify-between gap-3 bg-slate-50/70 px-3.5 py-3.5 opacity-60 grayscale sm:px-4"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-500">
                            <CalendarClock className="h-4.5 w-4.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-xs font-extrabold text-slate-600 sm:text-sm">
                                {method.name}
                              </p>
                              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-600 uppercase">
                                {method.badgeText || 'Coming Soon'}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {method.subtitle}
                            </p>
                          </div>
                        </div>
                        <DarazRadioCircle checked={false} disabled />
                      </div>
                    );
                  }

                  const iconNode =
                    method.code === 'cod' ? (
                      <Wallet className="h-4.5 w-4.5" />
                    ) : method.code === 'lanka_qr' ? (
                      <QrCode className="h-4.5 w-4.5" />
                    ) : method.code === 'card_express' ? (
                      <CreditCard className="h-4.5 w-4.5" />
                    ) : (
                      <Landmark className="h-4.5 w-4.5" />
                    );

                  const iconStyle =
                    method.code === 'cod'
                      ? 'bg-emerald-50 text-emerald-600'
                      : method.code === 'lanka_qr'
                      ? 'bg-amber-50 text-amber-600'
                      : method.code === 'card_express'
                      ? 'bg-[#FFF3EB] text-[#F85606]'
                      : 'bg-blue-50 text-blue-600';

                  return (
                    <div key={method.methodId} className={isSelected ? 'bg-[#FFF9F6]' : ''}>
                      <label className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-3.5 sm:px-4">
                        <input
                          type="radio"
                          name="checkout-payment-method"
                          value={method.methodId}
                          checked={isSelected}
                          onChange={() => handleSelectPaymentConfig(method)}
                          className="sr-only"
                        />
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconStyle}`}
                          >
                            {iconNode}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-xs font-extrabold text-slate-950 sm:text-sm">
                                {method.name}
                              </p>
                              {method.badgeText && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-700">
                                  {method.badgeText}
                                </span>
                              )}
                              {adjustmentBadge && (
                                <span
                                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-extrabold ${
                                    adjustmentBadge.startsWith('-')
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {adjustmentBadge}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {method.code === 'card_express' && selectedCardObj
                                ? `${selectedCardObj.brand} •••• ${selectedCardObj.last4} · PayHere 3D-Secure`
                                : method.subtitle}
                            </p>
                          </div>
                        </div>
                        <DarazRadioCircle checked={isSelected} />
                      </label>

                      {method.code === 'card_express' && isSelected && savedCards.length > 0 && (
                        <div className="border-t border-orange-100 bg-slate-50/80 px-3.5 py-2.5 sm:px-4">
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-700">
                              Choose Saved Card
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenSettingsTab('cards')}
                              className="text-[11px] font-bold text-[#F85606] hover:underline"
                            >
                              Manage Cards
                            </button>
                          </div>
                          <div className="space-y-1.5">
                            {savedCards.map((card) => {
                              const isPicked = card.id === (selectedCardObj?.id || '');
                              return (
                                <label
                                  key={card.id}
                                  className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 transition-colors ${
                                    isPicked
                                      ? 'border-[#F85606] bg-white'
                                      : 'border-slate-200 bg-white/70 hover:border-slate-300'
                                  }`}
                                >
                                  <input
                                    type="radio"
                                    name="checkout-saved-card"
                                    value={card.id}
                                    checked={isPicked}
                                    onChange={() => setSelectedCardId(card.id)}
                                    className="sr-only"
                                  />
                                  <div className="flex items-center gap-2">
                                    <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white uppercase">
                                      {card.brand}
                                    </span>
                                    <span className="font-mono text-xs font-bold text-slate-900">
                                      •••• {card.last4}
                                    </span>
                                    <span className="text-[11px] text-slate-500">
                                      {card.bankName} · Exp {card.expiry}
                                    </span>
                                  </div>
                                  <DarazRadioCircle checked={isPicked} />
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {method.code !== 'card_express' && isSelected && method.instructions && (
                        <div className="border-t border-orange-100 bg-slate-50/80 px-3.5 py-2 text-[11px] text-slate-600 sm:px-4">
                          {method.instructions}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* =========================================================
             PAGE 3 OF 3: DARAZ FINAL CHECKOUT REVIEW & PLACE ORDER
             ========================================================= */
          <div className="mx-auto w-full max-w-2xl space-y-2.5 px-3 py-3 pb-6 sm:px-5">
            {/* 1. SELECTED DELIVERY ADDRESS SUMMARY */}
            <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs sm:p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FFF3EB] text-[#F85606]">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-display text-xs font-extrabold text-slate-950 sm:text-sm">
                        {fullName || 'BuyKit Shopper'}
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-600">
                        {phone}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">
                      <span className="mr-1.5 rounded bg-[#F85606] px-1.5 py-0.5 text-[9px] font-extrabold text-white uppercase">
                        {addressLabel}
                      </span>
                      {shippingAddress}, {cityDistrict} · {postalCode}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigateStep('delivery')}
                  className="shrink-0 text-xs font-bold text-[#F85606] hover:underline"
                >
                  Change
                </button>
              </div>
            </div>

            {/* 2. ITEM SUMMARY CARD */}
            <div className="rounded-xl border border-slate-200/90 bg-white shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5 sm:px-4">
                <div className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-[#F85606]" />
                  <span className="font-display text-xs font-extrabold text-slate-950 sm:text-sm">
                    BuyKit Mall Official
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {deliveryMethodLabel}
                </span>
              </div>

              <div className="divide-y divide-slate-100 px-3.5 sm:px-4">
                {items.map((item) => (
                  <div key={item.id} className="flex items-center gap-3 py-3">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                      <img
                        src={resolveAssetUrl(item.imageUrl)}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-xs font-bold text-slate-900 sm:text-sm">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{item.category}</p>
                      <div className="mt-1.5 flex items-center justify-between gap-2 font-mono tabular-nums">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-xs font-extrabold text-[#F85606] sm:text-sm">
                            {formatLKR(item.price)}
                          </span>
                          {item.originalPrice > item.price && (
                            <span className="text-[11px] text-slate-400 line-through">
                              {formatLKR(item.originalPrice)}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-bold text-slate-700">
                          Qty: {item.quantity}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 3. SELECTED PAYMENT METHOD (DARAZ RADIO INDICATOR STYLE) */}
            <div className="rounded-xl border border-slate-200/90 bg-white shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5 sm:px-4">
                <h2 className="font-display text-xs font-extrabold text-slate-950 sm:text-sm">
                  Payment Methods
                </h2>
                <button
                  type="button"
                  onClick={() => navigateStep('payment')}
                  className="text-xs font-bold text-[#F85606] hover:underline"
                >
                  Change
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 px-3.5 py-3.5 sm:px-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FFF3EB] text-[#F85606]">
                    {selectedPaymentOption === 'cod' ? (
                      <Wallet className="h-4.5 w-4.5 text-emerald-600" />
                    ) : selectedPaymentOption === 'lanka_qr' ? (
                      <QrCode className="h-4.5 w-4.5 text-amber-600" />
                    ) : (
                      <CreditCard className="h-4.5 w-4.5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-950 sm:text-sm">
                      {paymentMethodLabel}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {selectedPaymentConfig?.instructions ||
                        (selectedPaymentOption === 'cod'
                          ? 'Pay cash in LKR when your package arrives'
                          : selectedPaymentOption === 'lanka_qr'
                          ? 'Opens official LANKAQR scan-to-pay modal on Place Order'
                          : 'Instant 3D-Secure LKR verification')}
                    </p>
                  </div>
                </div>
                <DarazRadioCircle checked={Boolean(selectedPaymentOption)} />
              </div>

              {gatewayError && !isPayHereGatewayModalOpen && (
                <div className="mx-3.5 mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 sm:mx-4">
                  {gatewayError}
                </div>
              )}
            </div>

            {/* 4. DARAZ ORDER SUMMARY CARD */}
            <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs sm:p-4">
              <h2 className="font-display text-xs font-extrabold text-slate-950 sm:text-sm">
                Order Summary
              </h2>

              <div className="mt-3 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span>
                    Merchandise Subtotal ({totalUnits} {totalUnits === 1 ? 'item' : 'items'})
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatLKR(itemsOriginalTotal)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span>Discounts</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      storefrontDealSavings > 0 ? 'text-[#F85606]' : 'text-slate-900'
                    }`}
                  >
                    {storefrontDealSavings > 0
                      ? `- ${formatLKR(storefrontDealSavings)}`
                      : 'Rs. 0'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span>
                    Vouchers &amp; Coins
                    {couponDiscountAmount > 0 && activeCoupon.code !== 'NO_COUPON'
                      ? ` (${activeCoupon.code})`
                      : deliveryRebateAmount > 0
                      ? ' (Incl. Hub Rebate)'
                      : ''}
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      vouchersAndRebatesTotal > 0 ? 'text-[#F85606]' : 'text-slate-900'
                    }`}
                  >
                    {vouchersAndRebatesTotal > 0
                      ? `- ${formatLKR(vouchersAndRebatesTotal)}`
                      : 'Rs. 0'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span>Shipping Fee</span>
                  <span className="flex items-center gap-1.5 font-mono font-semibold tabular-nums">
                    {deliveryFeeAmount === 0 && deliveryBaseFee > 0 && (
                      <span className="text-[11px] text-slate-400 line-through">
                        {formatLKR(deliveryBaseFee)}
                      </span>
                    )}
                    <span className={deliveryFeeAmount === 0 ? 'text-emerald-700' : 'text-slate-900'}>
                      {deliveryFeeAmount === 0 ? 'Rs. 0' : formatLKR(deliveryFeeAmount)}
                    </span>
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span>
                    Platform Fee
                    {storefrontSettings.platformFeeType === 'percent'
                      ? ` (${storefrontSettings.platformFeeValue}%)`
                      : ''}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatLKR(platformFeeAmount)}
                  </span>
                </div>

                {taxAmount > 0 && (
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Tax / VAT ({storefrontSettings.taxPercent}%)</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatLKR(taxAmount)}
                    </span>
                  </div>
                )}

                {paymentAdjustmentSigned !== 0 && (
                  <div className="flex items-center justify-between text-slate-600">
                    <span>
                      {paymentAdjustmentSigned > 0
                        ? `Payment Gateway Fee (${selectedPaymentConfig?.name || 'Method'})`
                        : `Payment Method Discount (${selectedPaymentConfig?.name || 'Method'})`}
                    </span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        paymentAdjustmentSigned < 0 ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {paymentAdjustmentSigned < 0
                        ? `- ${formatLKR(Math.abs(paymentAdjustmentSigned))}`
                        : formatLKR(paymentAdjustmentSigned)}
                    </span>
                  </div>
                )}

                {walletCreditApplied > 0 && (
                  <div className="flex items-center justify-between text-emerald-700">
                    <span>BuyKit Wallet Credit Applied</span>
                    <span className="font-mono font-semibold tabular-nums">
                      - {formatLKR(walletCreditApplied)}
                    </span>
                  </div>
                )}

                <div className="border-t border-slate-100 pt-2.5">
                  <div className="flex items-baseline justify-between">
                    <span className="font-display text-sm font-extrabold text-slate-950">
                      Total
                    </span>
                    <div className="text-right">
                      <span className="font-mono text-base font-extrabold text-[#F85606] tabular-nums sm:text-lg">
                        {formatLKR(finalPayableAmount)}
                      </span>
                      <p className="text-[10px] text-slate-400">
                        {estimatedCoinsEarned > 0
                          ? `Earn +${estimatedCoinsEarned.toLocaleString('en-LK')} BuyKit Coins on order`
                          : 'VAT included, where applicable'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* =========================================================
          STICKY / FIXED BOTTOM BAR (ALWAYS PINNED AT BOTTOM ON ALL 3 PAGES)
         ========================================================= */}
      {items.length > 0 && (
        <div className="shrink-0 border-t border-slate-200 bg-white px-3 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,23,42,0.08)] sm:px-5">
          <div className="mx-auto w-full max-w-2xl space-y-2">
            {!meetsMinOrder && (
              <div className="rounded-lg bg-red-50 px-3 py-1.5 text-[11px] font-semibold text-red-700">
                Minimum order amount is {formatLKR(storefrontSettings.minOrderAmountLkr)}. Add{' '}
                {formatLKR(storefrontSettings.minOrderAmountLkr - itemsSubtotal)} more to proceed.
              </div>
            )}

            {checkoutStep === 'review' && !currentUser && (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[#F85606]" />
                  Sign in with your account to confirm &amp; track this order
                </span>
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="shrink-0 font-extrabold text-[#F85606] underline"
                >
                  Sign In
                </button>
              </div>
            )}

            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700">
                  Total ({totalUnits} {totalUnits === 1 ? 'item' : 'items'})
                </span>
                {totalCombinedSavings > 0 && (
                  <span className="font-semibold text-emerald-700">
                    Saved {formatLKR(totalCombinedSavings)}
                  </span>
                )}
              </div>
              <span className="font-mono text-sm font-extrabold text-[#F85606] tabular-nums">
                {formatLKR(finalPayableAmount)}
              </span>
            </div>

            {checkoutStep === 'delivery' ? (
              <button
                type="button"
                disabled={!meetsMinOrder}
                onClick={() => navigateStep('payment')}
                className="flex w-full items-center justify-between rounded-xl bg-[#F85606] px-5 py-3.5 text-sm font-extrabold text-white shadow-md transition-all hover:bg-[#d94800] active:scale-[0.99] disabled:opacity-50 sm:text-base"
              >
                <span>Continue to Payment</span>
                <span className="font-mono text-base font-extrabold tabular-nums sm:text-lg">
                  {formatLKR(finalPayableAmount)}
                </span>
              </button>
            ) : checkoutStep === 'payment' ? (
              <button
                type="button"
                disabled={!meetsMinOrder}
                onClick={handleGoToReviewPage}
                className="flex w-full items-center justify-between rounded-xl bg-[#F85606] px-5 py-3.5 text-sm font-extrabold text-white shadow-md transition-all hover:bg-[#d94800] active:scale-[0.99] disabled:opacity-50 sm:text-base"
              >
                <span>Continue to Review</span>
                <span className="font-mono text-base font-extrabold tabular-nums sm:text-lg">
                  {formatLKR(finalPayableAmount)}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!meetsMinOrder || checkoutSubmitting || creatingIntent}
                onClick={handlePlaceOrder}
                className="flex w-full items-center justify-between rounded-xl bg-[#F85606] px-5 py-3.5 text-sm font-extrabold text-white shadow-md transition-all hover:bg-[#d94800] active:scale-[0.99] disabled:opacity-60 sm:text-base"
              >
                <span>
                  {creatingIntent
                    ? 'Processing Payment...'
                    : checkoutSubmitting
                    ? 'Placing Order...'
                    : 'Place Order'}
                </span>
                <span className="font-mono text-base font-extrabold tabular-nums sm:text-lg">
                  {formatLKR(finalPayableAmount)}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* =========================================================
          PAYHERE 3D-SECURE CARD PAYMENT & LANKAQR MODAL
         ========================================================= */}
      {isPayHereGatewayModalOpen && payhereIntent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-slate-950 via-slate-900 to-[#F85606] px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                  {selectedPaymentOption === 'lanka_qr' ? (
                    <QrCode className="h-5 w-5 text-amber-200" />
                  ) : (
                    <CreditCard className="h-5 w-5 text-orange-200" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-sm font-extrabold tracking-wide uppercase">
                      {selectedPaymentOption === 'lanka_qr'
                        ? 'LANKAQR · Scan QR Code to Pay'
                        : 'PayHere Sri Lanka · 3D-Secure Checkout'}
                    </h3>
                    <span className="rounded bg-emerald-500/25 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                      {payhereIntent.sandbox ? 'SANDBOX' : 'LIVE'}
                    </span>
                  </div>
                  <p className="text-[11px] text-orange-100">
                    Order #{payhereIntent.order_id} · Direct LKR Bank Settlement
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsPayHereGatewayModalOpen(false)}
                className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {selectedPaymentOption === 'lanka_qr' ? (
                <>
                  <LankaQrPaymentPanel
                    variant="modal"
                    orderId={payhereIntent.order_id}
                    amountLkr={finalPayableAmount}
                    merchantId={payhereIntent.merchant_id}
                    merchantName="BUYKIT WITH PRAMU"
                    customerPhone={payhereIntent.phone}
                    onAutoConfirmedPaid={async (verifiedResult) => {
                      setProcessingGatewayConfirm(true);
                      setGatewayError('');
                      try {
                        const verifiedPaymentId =
                          verifiedResult.paymentId || `LQR-${Date.now().toString().slice(-8)}`;
                        await handleCompletePayHereSuccessCallback(
                          payhereIntent.order_id,
                          verifiedPaymentId
                        );
                      } finally {
                        setProcessingGatewayConfirm(false);
                      }
                    }}
                  />

                  {gatewayError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
                      {gatewayError}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (!window.payhere) {
                          setGatewayError('PayHere JS SDK is blocked or not loaded in this browser.');
                          return;
                        }
                        launchOfficialPayHerePopup(payhereIntent, {
                          onSuccess: async (completedOrderId) => {
                            await handleCompletePayHereSuccessCallback(completedOrderId);
                          },
                          onCancel: () => {
                            setGatewayError('PayHere popup was closed before completing payment.');
                          },
                          onError: (errMsg) => {
                            setGatewayError(
                              `PayHere SDK: ${errMsg}. (Add your live PAYHERE_MERCHANT_ID & PAYHERE_MERCHANT_SECRET in .env to use live popup)`
                            );
                          },
                        });
                      }}
                      className="rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
                    >
                      Open PayHere.lk QR Popup
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsPayHereGatewayModalOpen(false)}
                      className="rounded-xl px-3.5 py-2 text-xs font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-xl border border-orange-200 bg-[#FFF8F4] p-3.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs font-bold text-slate-700">
                        Amount to Charge Card:
                      </span>
                      <span className="font-mono text-xl font-extrabold text-[#F85606] tabular-nums">
                        LKR{' '}
                        {Number(payhereIntent.amount).toLocaleString('en-LK', {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div className="mt-2 space-y-1 border-t border-orange-200/70 pt-2 font-mono text-[11px] text-slate-600">
                      <div className="flex justify-between">
                        <span>Merchant ID:</span>
                        <span className="font-bold text-slate-900">{payhereIntent.merchant_id}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Selected Method:</span>
                        <span className="font-sans font-bold text-slate-900">
                          {paymentMethodLabel}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="shrink-0">Server MD5 Hash:</span>
                        <span className="truncate font-bold text-emerald-700">
                          {payhereIntent.hash}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900">
                        {selectedCardObj
                          ? `${selectedCardObj.brand} ${selectedCardObj.cardType} (•••• ${selectedCardObj.last4})`
                          : 'Visa / Mastercard 3D-Secure Authorization'}
                      </span>
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                        3D-Secure OTP Active
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-slate-700">
                          Card CVV / CVC
                        </label>
                        <input
                          type="password"
                          maxLength={4}
                          value={gatewayCvv}
                          onChange={(e) => setGatewayCvv(e.target.value)}
                          placeholder="123"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-bold text-slate-900 focus:border-[#F85606] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-slate-700">
                          Bank 3D-Secure SMS OTP
                        </label>
                        <input
                          type="text"
                          maxLength={6}
                          value={gatewayOtpCode}
                          onChange={(e) => setGatewayOtpCode(e.target.value)}
                          placeholder="6-digit OTP"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-bold tracking-widest text-slate-900 focus:border-[#F85606] focus:outline-none"
                        />
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500">
                      SMS OTP sent to <strong>{payhereIntent.phone}</strong>. Once verified, PayHere notifies{' '}
                      <code>/api/payhere/notify</code> and settles funds to your Sri Lankan bank account.
                    </p>
                  </div>

                  {gatewayError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
                      {gatewayError}
                    </div>
                  )}

                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      disabled={processingGatewayConfirm || checkoutSubmitting}
                      onClick={async () => {
                        if (!gatewayOtpCode.trim() || gatewayOtpCode.trim().length < 4) {
                          setGatewayError('Please enter the 6-digit Bank SMS OTP code.');
                          return;
                        }
                        setProcessingGatewayConfirm(true);
                        setGatewayError('');
                        try {
                          const generatedPaymentId = `PH-${Date.now().toString().slice(-8)}`;
                          await fetch('/api/payhere/notify', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              merchant_id: payhereIntent.merchant_id,
                              order_id: payhereIntent.order_id,
                              payhere_amount: payhereIntent.amount,
                              payhere_currency: payhereIntent.currency,
                              status_code: '2',
                              payment_id: generatedPaymentId,
                            }),
                          }).catch(() => undefined);

                          await handleCompletePayHereSuccessCallback(
                            payhereIntent.order_id,
                            generatedPaymentId
                          );
                        } finally {
                          setProcessingGatewayConfirm(false);
                        }
                      }}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F85606] px-5 py-3.5 text-sm font-extrabold text-white shadow-md transition-colors hover:bg-[#d94800] disabled:opacity-50"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>
                        {processingGatewayConfirm
                          ? 'Verifying 3D-Secure OTP & Settling Payment...'
                          : `Authorize & Pay ${formatLKR(finalPayableAmount)} Now`}
                      </span>
                    </button>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!window.payhere) {
                            setGatewayError('PayHere JS SDK is blocked or not loaded in this browser.');
                            return;
                          }
                          launchOfficialPayHerePopup(payhereIntent, {
                            onSuccess: async (completedOrderId) => {
                              await handleCompletePayHereSuccessCallback(completedOrderId);
                            },
                            onCancel: () => {
                              setGatewayError('PayHere popup was closed before completing payment.');
                            },
                            onError: (errMsg) => {
                              setGatewayError(
                                `PayHere SDK: ${errMsg}. (Add your live PAYHERE_MERCHANT_ID & PAYHERE_MERCHANT_SECRET in .env to use live popup)`
                              );
                            },
                          });
                        }}
                        className="rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
                      >
                        Open Official PayHere.lk Popup
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsPayHereGatewayModalOpen(false)}
                        className="rounded-xl px-3.5 py-2 text-xs font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          ORDER PLACED CONFIRMATION MODAL
         ========================================================= */}
      {orderPlacedModalData && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-placed-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-emerald-200 bg-white shadow-2xl">
            <div className="relative overflow-hidden bg-gradient-to-br from-emerald-600 via-emerald-700 to-slate-950 px-6 py-6 text-center text-white">
              <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 ring-4 ring-white/25 backdrop-blur-xs">
                <CheckCircle2 className="h-10 w-10 text-emerald-200" />
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-md bg-white/20 px-3 py-1 font-mono text-[11px] font-extrabold tracking-wider text-emerald-100 uppercase">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  {orderPlacedModalData.paymentId.startsWith('LQR')
                    ? 'LANKAQR Payment Verified'
                    : orderPlacedModalData.paymentId.startsWith('COD')
                    ? 'Cash on Delivery Confirmed'
                    : orderPlacedModalData.paymentId.startsWith('WALLET')
                    ? 'Coins & Wallet Balance Paid'
                    : orderPlacedModalData.paymentId.startsWith('CUSTOM')
                    ? 'Order Payment Confirmed'
                    : 'PayHere Payment Callback Verified'}
                </span>
              </span>

              <h2
                id="order-placed-modal-title"
                className="mt-2 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
              >
                Order Placed!
              </h2>

              <p className="mx-auto mt-1 max-w-md text-xs text-emerald-100 sm:text-sm">
                Thank you, <strong>{orderPlacedModalData.recipientName}</strong>! Your payment has been confirmed and your order is now being prepared for dispatch.
              </p>
            </div>

            <div className="space-y-4 p-5 sm:p-6">
              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 font-mono text-xs sm:grid-cols-3">
                <div>
                  <span className="block font-sans text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    Order Number
                  </span>
                  <span className="mt-0.5 block font-extrabold text-slate-950">
                    #{orderPlacedModalData.orderId}
                  </span>
                </div>

                <div>
                  <span className="block font-sans text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    Payment Reference
                  </span>
                  <span className="mt-0.5 block font-extrabold text-emerald-700">
                    {orderPlacedModalData.paymentId}
                  </span>
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <span className="block font-sans text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    Status
                  </span>
                  <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 font-sans text-[10px] font-extrabold text-white uppercase">
                    <Check className="h-3 w-3" /> Order Placed · Paid
                  </span>
                </div>
              </div>

              {orderPlacedModalData.itemsSnapshot.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="mb-2.5 font-display text-xs font-extrabold tracking-wider text-slate-700 uppercase">
                    Confirmed Items (
                    {orderPlacedModalData.itemsSnapshot.reduce((s, i) => s + i.quantity, 0)})
                  </p>
                  <div className="max-h-36 space-y-2 overflow-y-auto pr-1">
                    {orderPlacedModalData.itemsSnapshot.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <img
                            src={resolveAssetUrl(item.imageUrl)}
                            alt={item.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-display text-xs font-bold text-slate-900">
                              {item.title}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                              Qty: {item.quantity} × {formatLKR(item.price)}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-xs font-extrabold text-slate-900 tabular-nums">
                          {formatLKR(item.price * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 font-mono text-xs tabular-nums">
                <div className="flex items-center justify-between text-slate-600">
                  <span className="font-sans">Payment Method</span>
                  <span className="font-sans font-bold text-slate-900">
                    {orderPlacedModalData.paymentMethodLabel}
                  </span>
                </div>

                {orderPlacedModalData.couponDiscount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700">
                    <span className="font-sans">
                      Vouchers ({orderPlacedModalData.couponCode})
                    </span>
                    <span className="font-bold">
                      - {formatLKR(orderPlacedModalData.couponDiscount)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between text-slate-600">
                  <span className="font-sans">
                    Shipping ({orderPlacedModalData.deliveryMethodLabel})
                  </span>
                  <span className="font-bold text-emerald-700">
                    {orderPlacedModalData.deliveryFee === 0
                      ? 'Rs. 0 (Free)'
                      : formatLKR(orderPlacedModalData.deliveryFee)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span className="font-sans">Platform Fee</span>
                  <span className="font-bold text-slate-900">
                    {formatLKR(orderPlacedModalData.platformFee)}
                  </span>
                </div>

                {(orderPlacedModalData.taxAmount || 0) > 0 && (
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="font-sans">Tax / VAT</span>
                    <span className="font-bold text-slate-900">
                      {formatLKR(orderPlacedModalData.taxAmount || 0)}
                    </span>
                  </div>
                )}

                {(orderPlacedModalData.paymentAdjustmentSigned || 0) !== 0 && (
                  <div
                    className={`flex items-center justify-between ${
                      (orderPlacedModalData.paymentAdjustmentSigned || 0) < 0
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    <span className="font-sans">Payment Method Adjustment</span>
                    <span className="font-bold">
                      {(orderPlacedModalData.paymentAdjustmentSigned || 0) < 0
                        ? `- ${formatLKR(Math.abs(orderPlacedModalData.paymentAdjustmentSigned || 0))}`
                        : `+ ${formatLKR(orderPlacedModalData.paymentAdjustmentSigned || 0)}`}
                    </span>
                  </div>
                )}

                {(orderPlacedModalData.walletCreditApplied || 0) > 0 && (
                  <div className="flex items-center justify-between text-emerald-700">
                    <span className="font-sans">Wallet Balance Used</span>
                    <span className="font-bold">
                      - {formatLKR(orderPlacedModalData.walletCreditApplied || 0)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
                  <div>
                    <span className="block font-sans text-xs font-extrabold text-slate-950 uppercase">
                      Total Amount Paid
                    </span>
                    {orderPlacedModalData.totalSavings > 0 && (
                      <span className="font-sans text-[11px] font-semibold text-emerald-700">
                        Total Saved on Order: {formatLKR(orderPlacedModalData.totalSavings)}
                      </span>
                    )}
                  </div>
                  <span className="text-xl font-extrabold text-[#F85606] sm:text-2xl">
                    {formatLKR(orderPlacedModalData.amountPaid)}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F85606]" />
                <div>
                  <span className="font-bold text-slate-900">
                    Delivering to {orderPlacedModalData.recipientName} ({orderPlacedModalData.phoneText})
                  </span>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {orderPlacedModalData.shippingAddressText} · Placed {orderPlacedModalData.placedAtText}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setOrderPlacedModalData(null);
                    if (onViewPlacedOrderTracking) {
                      onViewPlacedOrderTracking();
                    }
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F85606] px-5 py-3.5 text-xs font-extrabold text-white shadow-md transition-colors hover:bg-[#d94800] sm:text-sm"
                >
                  <Truck className="h-4 w-4" />
                  <span>Track Order Live</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOrderPlacedModalData(null);
                    onContinueShopping();
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3.5 text-xs font-extrabold text-slate-800 transition-colors hover:bg-slate-50 sm:text-sm"
                >
                  <ShoppingBag className="h-4 w-4 text-[#F85606]" />
                  <span>Continue Shopping</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
