import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Package,
  Truck,
  Clock,
  Heart,
  Star,
  Ticket,
  Flame,
  RotateCcw,
  MessageSquare,
  MapPin,
  CreditCard,
  Scale,
  Settings,
  Search,
  Check,
  Copy,
  FileDown,
  Store,
  ChevronDown,
  ChevronUp,
  ShoppingBag,
  Bolt,
  Share2,
  Trash2,
  ShieldCheck,
  Wallet,
  Coins,
  Plus,
  Bell,
  Building2,
  Phone,
  Mail,
  User as UserIcon,
  PenLine,
  Send,
  ChevronRight,
  Globe,
  Languages,
} from 'lucide-react';
import {
  db,
  doc,
  setDoc,
  deleteDoc,
  serverTimestamp,
  handleFirestoreError,
  OperationType,
  sanitizeId,
  ensureUserProfileDocument,
  VALIDATION_LIMITS,
  User,
} from '../firebase';
import { MarketplaceProduct, DealTier, formatLKR } from '../data/catalog';
import { PickupHubConfig } from '../types/storefrontConfig';
import { CouponOption } from './DarazAliCheckoutView';
import {
  TrackableOrder,
  OrderInvoiceLineItem,
  ORDER_TRACKING_STAGES,
  getStageLabelFromStatus,
  mapOrderStatusToStageIndex,
} from './OrderTrackingModal';
import {
  FirestoreProductReview,
  FirestoreProductQuestion,
  FirestoreQuestionAnswer,
} from './ProductReviewsAndQaSection';
import {
  COUNTRIES_WITH_FLAGS,
  LANGUAGES_LIST,
  SavedPaymentCard,
} from './AccountSettingsModal';
import {
  downloadOrderInvoicePdf,
  loadOrderInvoiceMetadata,
} from '../utils/invoicePdfGenerator';
import { resolveAssetUrl } from '../utils/assetResolver';
import {
  DEFAULT_CARRIER_NAME,
  lookupRealTrackingRecord,
  resolveOrderTrackingNumber,
  validateTrackingNumber,
} from '../utils/trackingSystem';

export type AccountSubPage =
  | 'overview'
  | 'orders_all'
  | 'orders_to_pay'
  | 'orders_paid'
  | 'track_order'
  | 'orders_shipped'
  | 'coupons'
  | 'new_deals'
  | 'to_review'
  | 'returns'
  | 'wishlist'
  | 'footprints'
  | 'my_reviews'
  | 'addresses'
  | 'country_language'
  | 'cards'
  | 'compare'
  | 'settings';

export interface AccountWishlistItem {
  id: string;
  userId: string;
  productId: string;
  title: string;
  category: string;
  dealType: DealTier;
  price: number;
  originalPrice: number;
  imageUrl: string;
}

export interface ReturnRequestRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  reason: string;
  notes: string;
  requestedAtMs: number;
  status: 'Submitted · Under Review' | 'Approved';
}

interface ResolvedOrderCardItem {
  productId?: string;
  title: string;
  quantity: number;
  unitPrice: number;
  imageUrl?: string;
  category?: string;
  catalogProduct?: MarketplaceProduct;
}

export interface AccountSubPageViewProps {
  activeSubPage: Exclude<AccountSubPage, 'overview'>;
  onSelectSubPage: (page: AccountSubPage) => void;
  currentUser: User | null;
  newUserDealClaimed: boolean;
  orders: TrackableOrder[];
  wishlistItems: AccountWishlistItem[];
  recentlyViewedProducts: MarketplaceProduct[];
  catalog: MarketplaceProduct[];
  userReviews: FirestoreProductReview[];
  userQuestions: FirestoreProductQuestion[];
  allAnswers: FirestoreQuestionAnswer[];
  availableCoupons: CouponOption[];
  registrationPerks?: import('../types/storefrontConfig').RegistrationPerkConfig[];
  pickupHubs: PickupHubConfig[];
  selectedHubName: string;
  onSelectHubName: (hubName: string) => void;
  comparedProducts: MarketplaceProduct[];
  onAddToCompare: (product: MarketplaceProduct) => void;
  onRemoveFromCompare: (productId: string) => void;
  onClearCompare: () => void;
  fullName: string;
  userEmail: string;
  phone: string;
  secondaryPhone: string;
  shippingAddress: string;
  cityDistrict: string;
  postalCode: string;
  addressLabel: 'Home' | 'Office';
  onUpdateFullName: (v: string) => void;
  onUpdateEmail: (v: string) => void;
  onUpdatePhone: (v: string) => void;
  onUpdateSecondaryPhone: (v: string) => void;
  onUpdateShippingAddress: (v: string) => void;
  onUpdateCityDistrict: (v: string) => void;
  onUpdatePostalCode: (v: string) => void;
  onUpdateAddressLabel: (v: 'Home' | 'Office') => void;
  onSaveAddressToFirestore: () => Promise<void>;
  selectedCountryCode: string;
  selectedLanguageCode: string;
  onUpdateCountryCode: (code: string) => void;
  onUpdateLanguageCode: (code: string) => void;
  savedCards: SavedPaymentCard[];
  onAddCard: (card: SavedPaymentCard) => void;
  onRemoveCard: (cardId: string) => void;
  onSetDefaultCard: (cardId: string) => void;
  userCoinsBalance: number;
  userWalletBalanceLkr: number;
  isAdmin: boolean;
  unreadAdminNotificationCount: number;
  onOpenAdminStudio?: () => void;
  onOpenAuthModal: () => void;
  onSignOut: () => void;
  onClaimNewUserVoucher: () => void;
  onOpenTrackingModal: (order: TrackableOrder) => void;
  onOpenDemoTrackingModal: () => void;
  onCancelOrder: (order: TrackableOrder) => void;
  onOpenProductDetails: (product: MarketplaceProduct) => void;
  onShareProduct?: (product: MarketplaceProduct, e?: React.MouseEvent) => void;
  onAddToCart: (product: MarketplaceProduct, qty: number) => void;
  onBuyNow: (product: MarketplaceProduct, qty: number) => void;
  onToggleWishlist: (product: MarketplaceProduct, e?: React.MouseEvent) => void;
  onRemoveWishlistItem: (itemId: string, title: string) => void;
  onClearRecentlyViewed: () => void;
  isProductWishlisted: (productId: string) => boolean;
  getEffectivePrice: (product: MarketplaceProduct) => number;
  onNavigateTab: (tab: 'home' | 'shop' | 'buykit' | 'cart' | 'account') => void;
  onOpenNotificationCenter?: () => void;
  onReviewSubmitted?: (info: {
    productId: string;
    productTitle: string;
    rating: number;
    comment: string;
  }) => void;
  onRequestOrderReturn?: (info: {
    order: TrackableOrder;
    reason: string;
    notes: string;
  }) => void;
  onShowToast: (msg: string) => void;
}

export function isToPayOrder(o: TrackableOrder): boolean {
  if (o.status === 'cancelled' || o.status === 'delivered') return false;
  const pm = (o.paymentMethod || '').toLowerCase();
  return pm === 'cod' || pm.includes('cod') || pm.includes('cash');
}

export function isPaidOrder(o: TrackableOrder): boolean {
  if (o.status === 'cancelled') return false;
  return !isToPayOrder(o) || o.status === 'delivered';
}

export function isShippedOrder(o: TrackableOrder): boolean {
  return o.status === 'dispatched' || o.status === 'in_transit' || o.status === 'shipped';
}

const SUB_PAGE_META: Record<
  Exclude<AccountSubPage, 'overview'>,
  { title: string; subtitle: string; icon: React.ReactNode }
> = {
  orders_all: {
    title: 'All Orders',
    subtitle: 'Complete purchase history, waybill tracking & PDF invoices',
    icon: <Package className="h-4 w-4 text-[#F85606]" />,
  },
  orders_to_pay: {
    title: 'To Pay Orders',
    subtitle: 'Cash on Delivery orders awaiting doorstep settlement',
    icon: <Wallet className="h-4 w-4 text-[#F85606]" />,
  },
  orders_paid: {
    title: 'Paid Orders',
    subtitle: 'Prepaid Card, Digital Wallet & completed purchases',
    icon: <CreditCard className="h-4 w-4 text-emerald-600" />,
  },
  track_order: {
    title: 'Track Order & Live Shipment Lookup',
    subtitle: 'Real-time BuyKit Express stage timeline & waybill verification',
    icon: <MapPin className="h-4 w-4 text-[#F85606]" />,
  },
  orders_shipped: {
    title: 'Shipped & In-Transit Orders',
    subtitle: 'Dispatched parcels currently moving across Sri Lanka hubs',
    icon: <Truck className="h-4 w-4 text-blue-600" />,
  },
  coupons: {
    title: 'Coupons, Vouchers & Coins Wallet',
    subtitle: 'Active store promo codes, welcome perks & LKR wallet balance',
    icon: <Ticket className="h-4 w-4 text-amber-600" />,
  },
  new_deals: {
    title: 'New Deals & Flash Offers',
    subtitle: 'New User exclusive prices, Flash Sales & Choice bundles',
    icon: <Flame className="h-4 w-4 text-rose-600" />,
  },
  to_review: {
    title: 'To Review · Delivered Orders',
    subtitle: 'Rate delivered items & publish verified buyer reviews',
    icon: <Star className="h-4 w-4 text-emerald-600" />,
  },
  returns: {
    title: 'Returns, Refunds & Cancellations',
    subtitle: '7-day Buyer Protection return requests & cancelled orders',
    icon: <RotateCcw className="h-4 w-4 text-rose-600" />,
  },
  wishlist: {
    title: 'My Wishlist',
    subtitle: 'Saved products with instant price & stock monitoring',
    icon: <Heart className="h-4 w-4 fill-rose-500 text-rose-500" />,
  },
  footprints: {
    title: 'Recently Viewed Footprints',
    subtitle: 'Browse history synced while you shop',
    icon: <Clock className="h-4 w-4 text-amber-600" />,
  },
  my_reviews: {
    title: 'My Reviews & Q&A',
    subtitle: 'Reviews you published & answers to your product questions',
    icon: <MessageSquare className="h-4 w-4 text-blue-600" />,
  },
  addresses: {
    title: 'Delivery Addresses & Pickup Hubs',
    subtitle: 'Manage Sri Lanka shipping details & islandwide collection hubs',
    icon: <MapPin className="h-4 w-4 text-emerald-600" />,
  },
  country_language: {
    title: 'Country, Currency & Language',
    subtitle: 'Select delivery country, shipping zone & interface language',
    icon: <Globe className="h-4 w-4 text-[#F85606]" />,
  },
  cards: {
    title: 'Saved Cards & Payment Wallet',
    subtitle: 'Manage Visa / Mastercard / Amex cards & LKR Wallet credit',
    icon: <CreditCard className="h-4 w-4 text-[#F85606]" />,
  },
  compare: {
    title: 'Compare Products Side-by-Side',
    subtitle: 'Specs, pricing, discounts & stock comparison up to 3 items',
    icon: <Scale className="h-4 w-4 text-[#F85606]" />,
  },
  settings: {
    title: 'Account Settings & Preferences',
    subtitle: 'Profile details, security, notifications & quick preferences',
    icon: <Settings className="h-4 w-4 text-[#F85606]" />,
  },
};

export const AccountSubPageView: React.FC<AccountSubPageViewProps> = ({
  activeSubPage,
  onSelectSubPage,
  currentUser,
  newUserDealClaimed,
  orders,
  wishlistItems,
  recentlyViewedProducts,
  catalog,
  userReviews,
  userQuestions,
  allAnswers,
  availableCoupons,
  registrationPerks = [],
  pickupHubs,
  selectedHubName,
  onSelectHubName,
  comparedProducts,
  onAddToCompare,
  onRemoveFromCompare,
  onClearCompare,
  fullName,
  userEmail,
  phone,
  secondaryPhone,
  shippingAddress,
  cityDistrict,
  postalCode,
  addressLabel,
  onUpdateFullName,
  onUpdateEmail,
  onUpdatePhone,
  onUpdateSecondaryPhone,
  onUpdateShippingAddress,
  onUpdateCityDistrict,
  onUpdatePostalCode,
  onUpdateAddressLabel,
  onSaveAddressToFirestore,
  selectedCountryCode,
  selectedLanguageCode,
  onUpdateCountryCode,
  onUpdateLanguageCode,
  savedCards,
  onAddCard,
  onRemoveCard,
  onSetDefaultCard,
  userCoinsBalance,
  userWalletBalanceLkr,
  isAdmin,
  unreadAdminNotificationCount,
  onOpenAdminStudio,
  onOpenAuthModal,
  onSignOut,
  onClaimNewUserVoucher,
  onOpenTrackingModal,
  onOpenDemoTrackingModal,
  onCancelOrder,
  onOpenProductDetails,
  onShareProduct,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onRemoveWishlistItem,
  onClearRecentlyViewed,
  isProductWishlisted,
  getEffectivePrice,
  onNavigateTab,
  onOpenNotificationCenter,
  onReviewSubmitted,
  onRequestOrderReturn,
  onShowToast,
}) => {
  const [trackingInput, setTrackingInput] = useState('');
  const [trackingLookupMessage, setTrackingLookupMessage] = useState<{
    type: 'error' | 'info';
    text: string;
  } | null>(null);
  const [selectedTrackingOrderId, setSelectedTrackingOrderId] = useState<string>(
    orders[0]?.id || ''
  );
  const [copiedTrackingId, setCopiedTrackingId] = useState<string | null>(null);
  const [copiedCouponCode, setCopiedCouponCode] = useState<string | null>(null);
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});

  // Wishlist search/filter
  const [wishlistSearch, setWishlistSearch] = useState('');
  const [wishlistInStockOnly, setWishlistInStockOnly] = useState(false);

  // Deals filter
  const [dealsFilter, setDealsFilter] = useState<'all' | 'new_user' | 'flash_sale' | 'choice_bundle'>(
    'all'
  );

  // My Reviews vs Q&A tab
  const [reviewsTab, setReviewsTab] = useState<'reviews' | 'questions'>('reviews');
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);

  // Inline Review Composer for "To Review"
  const [reviewComposerKey, setReviewComposerKey] = useState<string | null>(null);
  const [composerRating, setComposerRating] = useState<number>(5);
  const [composerComment, setComposerComment] = useState<string>('');
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);

  // Return Request State
  const [returnTargetOrderId, setReturnTargetOrderId] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState<string>('Damaged or defective item');
  const [returnNotes, setReturnNotes] = useState<string>('');
  const [returnRequests, setReturnRequests] = useState<ReturnRequestRecord[]>(() => {
    try {
      const raw = window.localStorage.getItem('buykit_return_requests_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Address / Profile saving
  const [savingAddress, setSavingAddress] = useState(false);

  // New Card Form State
  const [cardHolderName, setCardHolderName] = useState(fullName || 'BuyKit Shopper');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardType, setCardType] = useState<'Credit' | 'Debit'>('Debit');
  const [cardMakeDefault, setCardMakeDefault] = useState(true);

  const meta = SUB_PAGE_META[activeSubPage];
  const currentCountry =
    COUNTRIES_WITH_FLAGS.find((c) => c.code === selectedCountryCode) || COUNTRIES_WITH_FLAGS[0];
  const currentLanguage =
    LANGUAGES_LIST.find((l) => l.code === selectedLanguageCode) || LANGUAGES_LIST[0];

  const handleCopyTracking = (orderId: string, code: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedTrackingId(orderId);
    onShowToast(`Copied tracking number ${code}`);
    window.setTimeout(() => {
      setCopiedTrackingId((prev) => (prev === orderId ? null : prev));
    }, 1800);
  };

  const handleCopyCoupon = (code: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCouponCode(code);
    onShowToast(`Copied coupon code "${code}" — apply it in Checkout!`);
    window.setTimeout(() => {
      setCopiedCouponCode((prev) => (prev === code ? null : prev));
    }, 1800);
  };

  const resolveOrderCardItems = (ord: TrackableOrder): ResolvedOrderCardItem[] => {
    const storedMeta = loadOrderInvoiceMetadata(ord.id, ord.orderNumber);
    const sourceItems: OrderInvoiceLineItem[] =
      ord.invoiceItems && ord.invoiceItems.length > 0
        ? ord.invoiceItems
        : storedMeta?.items && storedMeta.items.length > 0
        ? storedMeta.items
        : [];

    if (sourceItems.length > 0) {
      return sourceItems.map((item) => {
        const matchedCatalog = catalog.find(
          (p) =>
            (item.productId && p.id === item.productId) ||
            p.title.toLowerCase() === item.title.toLowerCase() ||
            p.title.toLowerCase().includes(item.title.toLowerCase().slice(0, 20))
        );
        return {
          productId: item.productId || matchedCatalog?.id,
          title: item.title,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          imageUrl: item.imageUrl || matchedCatalog?.imageUrl,
          category: item.category || matchedCatalog?.category,
          catalogProduct: matchedCatalog,
        };
      });
    }

    const segments = ord.summaryTitle
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (segments.length === 0) {
      return [
        {
          title: ord.summaryTitle || 'BuyKit Marketplace Order',
          quantity: Math.max(1, ord.itemCount || 1),
          unitPrice: Math.round(ord.totalAmount / Math.max(1, ord.itemCount || 1)),
        },
      ];
    }

    const totalUnits = segments.reduce((acc, seg) => {
      const m = seg.match(/^(\d+)\s*x\s+/i);
      return acc + (m ? Math.max(1, parseInt(m[1], 10)) : 1);
    }, 0);

    return segments.map((seg) => {
      const match = seg.match(/^(\d+)\s*x\s+(.+)$/i);
      const qty = match ? Math.max(1, parseInt(match[1], 10) || 1) : 1;
      const cleanTitle = match ? match[2].trim() : seg;
      const matchedCatalog = catalog.find(
        (p) =>
          p.title.toLowerCase() === cleanTitle.toLowerCase() ||
          p.title.toLowerCase().includes(cleanTitle.toLowerCase().slice(0, 18)) ||
          cleanTitle.toLowerCase().includes(p.title.toLowerCase().slice(0, 18))
      );
      return {
        productId: matchedCatalog?.id,
        title: cleanTitle,
        quantity: qty,
        unitPrice: matchedCatalog
          ? getEffectivePrice(matchedCatalog)
          : Math.round(ord.totalAmount / Math.max(1, totalUnits)),
        imageUrl: matchedCatalog?.imageUrl,
        category: matchedCatalog?.category,
        catalogProduct: matchedCatalog,
      };
    });
  };

  const formatOrderDate = (timestampMs?: number) => {
    if (!timestampMs) return 'Recent Order';
    return new Date(timestampMs).toLocaleString('en-LK', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderDarazStatusText = (status: TrackableOrder['status']) => {
    switch (status) {
      case 'processing':
      case 'preparing':
        return { label: 'To Ship · Preparing', colorClass: 'text-[#F85606]' };
      case 'dispatched':
        return { label: 'Dispatched · Express', colorClass: 'text-blue-600' };
      case 'in_transit':
      case 'shipped':
        return { label: 'In Transit · On the Way', colorClass: 'text-blue-700' };
      case 'delivered':
        return { label: 'Delivered', colorClass: 'text-emerald-700' };
      case 'cancelled':
        return { label: 'Cancelled', colorClass: 'text-red-600' };
      default:
        return { label: getStageLabelFromStatus(status), colorClass: 'text-slate-700' };
    }
  };

  const handleTrackingLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = trackingInput.trim();
    if (!raw) {
      setTrackingLookupMessage({
        type: 'info',
        text: 'Enter a Tracking Number (e.g. BKEX-LK-261123-482917-5) or Order # to track.',
      });
      return;
    }
    const normalized = raw.toUpperCase().replace(/^#/, '');
    const matchedOrder = orders.find((ord) => {
      const ordTracking = resolveOrderTrackingNumber(ord).toUpperCase();
      return ordTracking === normalized || ord.orderNumber.toUpperCase() === normalized;
    });
    if (matchedOrder) {
      setTrackingLookupMessage(null);
      setSelectedTrackingOrderId(matchedOrder.id);
      onOpenTrackingModal({
        ...matchedOrder,
        trackingNumber: resolveOrderTrackingNumber(matchedOrder),
      });
      return;
    }
    const registryRecord = lookupRealTrackingRecord(normalized);
    if (registryRecord) {
      setTrackingLookupMessage(null);
      onOpenTrackingModal({
        id: registryRecord.orderId,
        userId: currentUser?.uid || 'guest_shopper',
        orderNumber: registryRecord.orderNumber,
        trackingNumber: registryRecord.trackingNumber,
        summaryTitle: registryRecord.summaryTitle,
        itemCount: registryRecord.itemCount,
        totalAmount: registryRecord.totalAmount,
        paymentMethod: registryRecord.paymentMethod,
        pickupHubName: registryRecord.destinationHub,
        status: registryRecord.status,
        createdAtMs: registryRecord.createdAtMs,
      });
      return;
    }
    const check = validateTrackingNumber(normalized);
    if (check.isValid) {
      setTrackingLookupMessage({
        type: 'info',
        text: `Waybill ${check.normalizedCode} has a valid ${check.carrierName} checksum (${
          check.dispatchDateFormatted || 'verified'
        }), but no matching order was found in this account.`,
      });
    } else {
      setTrackingLookupMessage({
        type: 'error',
        text:
          check.reason ||
          `No shipment found for "${raw}". Check your Tracking Number or Order #.`,
      });
    }
  };

  const handleSubmitQuickReview = async (
    e: React.FormEvent,
    product: MarketplaceProduct
  ) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuthModal();
      return;
    }
    const cleanComment = composerComment.trim().slice(0, VALIDATION_LIMITS.MAX_REVIEW_COMMENT);
    if (!cleanComment) {
      onShowToast('Please write your review comment before submitting.');
      return;
    }
    setSubmittingReview(true);
    const reviewId = sanitizeId(`rev_${product.id}_${Date.now()}`);
    const reviewPath = `product_reviews/${reviewId}`;
    try {
      await ensureUserProfileDocument(currentUser);
      await setDoc(doc(db, 'product_reviews', reviewId), {
        reviewId,
        productId: sanitizeId(product.id),
        userId: currentUser.uid,
        userName: (
          currentUser.displayName ||
          currentUser.email?.split('@')[0] ||
          'BuyKit Shopper'
        ).slice(0, VALIDATION_LIMITS.MAX_DISPLAY_NAME),
        userPhotoUrl: (currentUser.photoURL || '').slice(0, VALIDATION_LIMITS.MAX_PHOTO_URL),
        rating: Math.min(5, Math.max(1, Math.round(composerRating))),
        comment: cleanComment,
        imageUrl: '',
        videoUrl: '',
        voiceUrl: '',
        verifiedPurchase: true,
        visibility: 'public',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const savedRating = Math.min(5, Math.max(1, Math.round(composerRating)));
      setComposerComment('');
      setComposerRating(5);
      setReviewComposerKey(null);
      onReviewSubmitted?.({
        productId: product.id,
        productTitle: product.title,
        rating: savedRating,
        comment: cleanComment,
      });
      onShowToast(`Published your ${savedRating}★ review for "${product.title}"!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, reviewPath);
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteUserReview = async (reviewId: string) => {
    if (!currentUser) return;
    setDeletingReviewId(reviewId);
    try {
      await deleteDoc(doc(db, 'product_reviews', reviewId));
      onShowToast('Deleted your review.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `product_reviews/${reviewId}`);
    } finally {
      setDeletingReviewId(null);
    }
  };

  const handleSaveAddressForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAddress(true);
    try {
      await onSaveAddressToFirestore();
    } finally {
      setSavingAddress(false);
    }
  };

  const handleAddNewCardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = cardNumber.replace(/\D/g, '');
    if (digits.length < 12) {
      onShowToast('Enter at least 12 digits for your Credit / Debit card number.');
      return;
    }
    const cleanExpiry = cardExpiry.trim() || '12/28';
    const brand: SavedPaymentCard['brand'] = digits.startsWith('4')
      ? 'Visa'
      : digits.startsWith('5') || digits.startsWith('2')
      ? 'Mastercard'
      : 'Amex';
    const newCard: SavedPaymentCard = {
      id: `card_${Date.now()}`,
      brand,
      cardType,
      holderName: cardHolderName.trim() || fullName || 'BuyKit Shopper',
      last4: digits.slice(-4),
      expiry: cleanExpiry,
      bankName: brand === 'Visa' ? 'Commercial Bank LK' : brand === 'Mastercard' ? 'Sampath Bank LK' : 'Nations Trust Bank',
      isDefault: cardMakeDefault,
    };
    onAddCard(newCard);
    setCardNumber('');
    setCardExpiry('');
  };

  const handleSubmitReturnRequest = (e: React.FormEvent, ord: TrackableOrder) => {
    e.preventDefault();
    const nextRecord: ReturnRequestRecord = {
      id: `ret_${ord.id}_${Date.now()}`,
      orderId: ord.id,
      orderNumber: ord.orderNumber,
      reason: returnReason,
      notes: returnNotes.trim() || 'Requested 7-day Buyer Protection return.',
      requestedAtMs: Date.now(),
      status: 'Submitted · Under Review',
    };
    const nextList = [nextRecord, ...returnRequests];
    setReturnRequests(nextList);
    try {
      window.localStorage.setItem('buykit_return_requests_v1', JSON.stringify(nextList));
    } catch {
      // ignore
    }
    onRequestOrderReturn?.({
      order: ord,
      reason: nextRecord.reason,
      notes: nextRecord.notes,
    });
    setReturnTargetOrderId(null);
    setReturnNotes('');
  };

  // Filtered order subsets for Order pages
  const filteredPageOrders = useMemo(() => {
    if (activeSubPage === 'orders_to_pay') return orders.filter(isToPayOrder);
    if (activeSubPage === 'orders_paid') return orders.filter(isPaidOrder);
    if (activeSubPage === 'orders_shipped') return orders.filter(isShippedOrder);
    if (activeSubPage === 'to_review') return orders.filter((o) => o.status === 'delivered');
    if (activeSubPage === 'returns') return orders.filter((o) => o.status === 'cancelled');
    return orders;
  }, [activeSubPage, orders]);

  const isOrderListPage =
    activeSubPage === 'orders_all' ||
    activeSubPage === 'orders_to_pay' ||
    activeSubPage === 'orders_paid' ||
    activeSubPage === 'orders_shipped';

  const renderOrderCard = (ord: TrackableOrder, mode: 'standard' | 'to_review' | 'returns' = 'standard') => {
    const trackingCode = resolveOrderTrackingNumber(ord);
    const stageIdx = mapOrderStatusToStageIndex(ord.status);
    const stagePercent =
      ord.status === 'cancelled' ? 0 : ORDER_TRACKING_STAGES[stageIdx]?.progressPercent || 25;
    const statusDisplay = renderDarazStatusText(ord.status);
    const storedMeta = loadOrderInvoiceMetadata(ord.id, ord.orderNumber);
    const resolvedItems = resolveOrderCardItems(ord);
    const isExpanded = Boolean(expandedOrderIds[ord.id]);
    const visibleItems = isExpanded ? resolvedItems : resolvedItems.slice(0, 3);
    const hiddenCount = Math.max(0, resolvedItems.length - 3);
    const appliedCoupon =
      ord.couponCode && ord.couponCode !== 'NO_COUPON'
        ? ord.couponCode
        : storedMeta?.couponCode && storedMeta.couponCode !== 'NO_COUPON'
        ? storedMeta.couponCode
        : null;
    const isCodPending = isToPayOrder(ord);
    const existingReturn = returnRequests.find((r) => r.orderId === ord.id);

    return (
      <article
        key={ord.id}
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white transition-colors hover:border-orange-300"
      >
        {/* Top Store & Order Status Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Store className="h-4 w-4 shrink-0 text-[#F85606]" />
              <span className="font-display font-bold text-slate-900">BuyKit Mall</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="font-mono font-bold text-slate-700 tabular-nums">
                #{ord.orderNumber}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-slate-500">{formatOrderDate(ord.createdAtMs)}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-right">
            <div>
              <span className={`block text-xs font-bold ${statusDisplay.colorClass}`}>
                {statusDisplay.label}
              </span>
              {ord.status !== 'cancelled' && (
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {stagePercent}% complete
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Waybill Tracking Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#FFFDFB] px-4 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Truck className="h-3.5 w-3.5 text-[#F85606]" />
            <span className="text-slate-500">Waybill:</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">{trackingCode}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-slate-600">{ord.pickupHubName}</span>
          </div>

          <button
            type="button"
            onClick={() => handleCopyTracking(ord.id, trackingCode)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-[#F85606] hover:text-[#F85606]"
          >
            {copiedTrackingId === ord.id ? (
              <>
                <Check className="h-3 w-3 text-emerald-600" />
                <span className="text-emerald-700">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy Tracking</span>
              </>
            )}
          </button>
        </div>

        {/* Itemized Products List */}
        <div className="divide-y divide-slate-100 px-4">
          {visibleItems.map((item, idx) => {
            const composerId = `${ord.id}_${idx}`;
            const alreadyReviewed = item.catalogProduct
              ? userReviews.find((r) => r.productId === sanitizeId(item.catalogProduct!.id))
              : undefined;

            return (
              <div key={`${ord.id}-item-${idx}`} className="py-3">
                <div className="flex items-center gap-3.5">
                  <div
                    onClick={() => {
                      if (item.catalogProduct) onOpenProductDetails(item.catalogProduct);
                    }}
                    className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 ${
                      item.catalogProduct ? 'cursor-pointer' : ''
                    }`}
                  >
                    {item.imageUrl ? (
                      <img
                        src={resolveAssetUrl(item.imageUrl)}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-300">
                        <Package className="h-5 w-5" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3
                      onClick={() => {
                        if (item.catalogProduct) onOpenProductDetails(item.catalogProduct);
                      }}
                      className={`line-clamp-2 text-xs font-bold text-slate-900 sm:text-sm ${
                        item.catalogProduct ? 'cursor-pointer hover:text-[#F85606]' : ''
                      }`}
                    >
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {item.category || DEFAULT_CARRIER_NAME}
                    </p>
                  </div>

                  <div className="shrink-0 text-right font-mono tabular-nums">
                    <p className="text-xs font-extrabold text-slate-900 sm:text-sm">
                      {formatLKR(item.unitPrice)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">Qty × {item.quantity}</p>
                  </div>
                </div>

                {/* To Review Action Strip */}
                {mode === 'to_review' && item.catalogProduct && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                    {alreadyReviewed ? (
                      <div className="flex items-center gap-2 text-xs text-emerald-700">
                        <Check className="h-3.5 w-3.5" />
                        <span className="font-semibold">
                          Reviewed ({'★'.repeat(alreadyReviewed.rating)} {alreadyReviewed.rating}/5)
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="line-clamp-1 text-slate-600">{alreadyReviewed.comment}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-600">
                        Delivered item ready for your verified rating & review
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (!currentUser) {
                          onOpenAuthModal();
                          return;
                        }
                        setReviewComposerKey(reviewComposerKey === composerId ? null : composerId);
                        setComposerRating(5);
                        setComposerComment('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#F85606] px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#d94800] whitespace-nowrap shrink-0"
                    >
                      <PenLine className="h-3 w-3" />
                      <span>
                        {reviewComposerKey === composerId
                          ? 'Close Form'
                          : alreadyReviewed
                          ? 'Add Another Review'
                          : 'Write Review ★'}
                      </span>
                    </button>
                  </div>
                )}

                {/* Inline Review Composer */}
                {mode === 'to_review' &&
                  item.catalogProduct &&
                  reviewComposerKey === composerId && (
                    <form
                      onSubmit={(e) => handleSubmitQuickReview(e, item.catalogProduct!)}
                      className="mt-2.5 space-y-2.5 rounded-xl border border-orange-200 bg-[#FFF8F4] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          Rate "{item.title}"
                        </span>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setComposerRating(star)}
                              className={`rounded-md p-1 transition-transform hover:scale-110 ${
                                star <= composerRating ? 'text-amber-500' : 'text-slate-300'
                              }`}
                              aria-label={`${star} stars`}
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  star <= composerRating ? 'fill-amber-400' : ''
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        required
                        value={composerComment}
                        onChange={(e) => setComposerComment(e.target.value)}
                        placeholder="Share delivery experience, build quality, and value for money..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#F85606] focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReviewComposerKey(null)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={submittingReview}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F85606] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#d94800] disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" />
                          <span>{submittingReview ? 'Publishing...' : 'Publish Review'}</span>
                        </button>
                      </div>
                    </form>
                  )}
              </div>
            );
          })}

          {hiddenCount > 0 && (
            <div className="py-2 text-center">
              <button
                type="button"
                onClick={() =>
                  setExpandedOrderIds((prev) => ({
                    ...prev,
                    [ord.id]: !prev[ord.id],
                  }))
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#F85606]"
              >
                {isExpanded ? (
                  <>
                    <span>Show fewer items</span>
                    <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    <span>
                      +{hiddenCount} more {hiddenCount === 1 ? 'item' : 'items'}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Footer Totals & Actions */}
        <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono tabular-nums">
                {ord.itemCount} {ord.itemCount === 1 ? 'item' : 'items'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-slate-800">
                {isCodPending ? 'Cash on Delivery (Due on Delivery)' : 'Paid'}
              </span>
              {appliedCoupon && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-bold text-emerald-700">
                    Coupon: {appliedCoupon}
                  </span>
                </>
              )}
              {existingReturn && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-amber-700">
                    Return: {existingReturn.status}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-baseline gap-1.5">
              <span className="text-xs text-slate-500">
                {isCodPending ? 'Pay on Delivery:' : 'Order Total:'}
              </span>
              <span className="font-mono text-base font-extrabold text-[#F85606] tabular-nums">
                {formatLKR(ord.totalAmount)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() =>
                downloadOrderInvoicePdf(
                  { ...ord, trackingNumber: trackingCode },
                  {
                    customerName:
                      fullName ||
                      currentUser?.displayName ||
                      currentUser?.email?.split('@')[0] ||
                      'BuyKit Shopper',
                    customerEmail: userEmail || currentUser?.email || undefined,
                    customerPhone: phone || undefined,
                    shippingAddress: shippingAddress
                      ? `${shippingAddress}${cityDistrict ? `, ${cityDistrict}` : ''}${
                          postalCode ? ` (${postalCode})` : ''
                        }`
                      : selectedHubName,
                  }
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#F85606] hover:text-[#F85606] whitespace-nowrap shrink-0"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Invoice PDF</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenTrackingModal({ ...ord, trackingNumber: trackingCode })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F85606] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#d94800] whitespace-nowrap shrink-0"
            >
              <Truck className="h-3.5 w-3.5" />
              <span>Track Order</span>
            </button>

            {resolvedItems[0]?.catalogProduct &&
              resolvedItems[0].catalogProduct.stockRemaining > 0 && (
                <button
                  type="button"
                  onClick={() => onAddToCart(resolvedItems[0].catalogProduct!, 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-[#FFF5F0] px-3 py-1.5 text-xs font-semibold text-[#F85606] transition-colors hover:bg-[#F85606] hover:text-white whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>Buy Again</span>
                </button>
              )}

            {(ord.status === 'processing' || ord.status === 'preparing') && (
              <button
                type="button"
                onClick={() => onCancelOrder(ord)}
                className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 whitespace-nowrap shrink-0"
              >
                Cancel Order
              </button>
            )}

            {mode === 'returns' && ord.status === 'delivered' && !existingReturn && (
              <button
                type="button"
                onClick={() =>
                  setReturnTargetOrderId(returnTargetOrderId === ord.id ? null : ord.id)
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Request Return</span>
              </button>
            )}
          </div>

          {/* Return Request Form */}
          {mode === 'returns' && returnTargetOrderId === ord.id && (
            <form
              onSubmit={(e) => handleSubmitReturnRequest(e, ord)}
              className="mt-2 space-y-2.5 rounded-xl border border-rose-200 bg-white p-3.5"
            >
              <p className="text-xs font-bold text-slate-900">
                Submit 7-Day Return / Refund Request for #{ord.orderNumber}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  <option value="Damaged or defective item">Damaged or defective item</option>
                  <option value="Wrong product or variant delivered">
                    Wrong product or variant delivered
                  </option>
                  <option value="Missing accessories or parts">
                    Missing accessories or parts
                  </option>
                  <option value="Changed mind within 7 days">Changed mind within 7 days</option>
                </select>
                <input
                  type="text"
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  placeholder="Optional pickup notes or condition details..."
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReturnTargetOrderId(null)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                >
                  Submit Return Request
                </button>
              </div>
            </form>
          )}
        </div>
      </article>
    );
  };

  const renderProductCard = (
    prod: MarketplaceProduct,
    extraAction?: React.ReactNode
  ) => {
    const effectivePrice = getEffectivePrice(prod);
    const isSaved = isProductWishlisted(prod.id);
    const isInStock = prod.stockRemaining > 0;
    const discountPct =
      prod.originalPrice > effectivePrice
        ? Math.round(((prod.originalPrice - effectivePrice) / prod.originalPrice) * 100)
        : 0;

    return (
      <div
        key={prod.id}
        className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white transition-all hover:border-[#F85606] hover:shadow-sm"
      >
        <div>
          <div
            onClick={() => onOpenProductDetails(prod)}
            className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden bg-slate-50"
          >
            <img
              src={resolveAssetUrl(prod.imageUrl)}
              alt={prod.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            {discountPct > 0 && (
              <span className="absolute bottom-2 left-2 rounded bg-[#F85606] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                -{discountPct}%
              </span>
            )}
            <div className="absolute top-2 right-2 flex items-center gap-1">
              {onShareProduct && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onShareProduct(prod, e);
                  }}
                  aria-label={`Share ${prod.title}`}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-xs hover:bg-[#F85606] hover:text-white"
                >
                  <Share2 className="h-3.5 w-3.5" />
                </button>
              )}
              {extraAction || (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleWishlist(prod, e);
                  }}
                  aria-label="Toggle Wishlist"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-slate-500 shadow-xs hover:bg-rose-50 hover:text-rose-500"
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${isSaved ? 'fill-rose-500 text-rose-500' : ''}`}
                  />
                </button>
              )}
            </div>
          </div>

          <div className="p-3 pb-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold">
              <span className={isInStock ? 'text-emerald-700' : 'text-red-600'}>
                {isInStock ? 'In Stock' : 'Out of Stock'}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="truncate text-slate-500">{prod.category}</span>
            </div>

            <h3
              onClick={() => onOpenProductDetails(prod)}
              className="mt-1 line-clamp-2 min-h-[2.25rem] cursor-pointer text-xs font-semibold leading-snug text-slate-900 hover:text-[#F85606]"
            >
              {prod.title}
            </h3>

            <div className="mt-1.5 flex items-baseline gap-1.5 font-mono tabular-nums">
              <span className="text-sm font-extrabold text-[#F85606]">
                {formatLKR(effectivePrice)}
              </span>
              {prod.originalPrice > effectivePrice && (
                <span className="text-[10px] text-slate-400 line-through">
                  {formatLKR(prod.originalPrice)}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 border-t border-slate-100 p-2.5 pt-2">
          <button
            type="button"
            disabled={!isInStock}
            onClick={() => onAddToCart(prod, 1)}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#FFB800] px-2 py-1.5 text-[11px] font-bold text-slate-950 transition-colors hover:bg-[#e5a600] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
          >
            <ShoppingBag className="h-3 w-3" />
            <span>Add Cart</span>
          </button>
          <button
            type="button"
            disabled={!isInStock}
            onClick={() => onBuyNow(prod, 1)}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#F85606] px-2 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#d94800] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
          >
            <Bolt className="h-3 w-3" />
            <span>Buy Now</span>
          </button>
        </div>
      </div>
    );
  };

  const selectedTrackingOrder =
    orders.find((o) => o.id === selectedTrackingOrderId) || orders[0] || null;

  return (
    <motion.section
      key={activeSubPage}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-6xl space-y-4"
    >
      {/* =========================================================
          DEDICATED SUB-PAGE TOP NAVIGATION HEADER
         ========================================================= */}
      <div className="sticky top-[68px] z-20 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-xs backdrop-blur-xs sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => {
                onSelectSubPage('overview');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 transition-colors hover:border-[#F85606] hover:bg-[#FFF5F0] hover:text-[#F85606] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Account</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <button
                  type="button"
                  onClick={() => onSelectSubPage('overview')}
                  className="hover:text-[#F85606]"
                >
                  My Account
                </button>
                <span aria-hidden="true">/</span>
                <span className="truncate font-semibold text-[#F85606]">{meta.title}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-2">
                {meta.icon}
                <h1 className="truncate font-display text-base font-extrabold text-slate-950 sm:text-lg">
                  {meta.title}
                </h1>
              </div>
            </div>
          </div>

          {/* Right Quick Actions */}
          <div className="flex items-center gap-2">
            {isOrderListPage && (
              <button
                type="button"
                onClick={() => onSelectSubPage('track_order')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-[#FFF5F0] px-3 py-1.5 text-xs font-bold text-[#F85606] hover:bg-[#F85606] hover:text-white whitespace-nowrap shrink-0"
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>Track Package</span>
              </button>
            )}
            {activeSubPage === 'footprints' && recentlyViewedProducts.length > 0 && (
              <button
                type="button"
                onClick={onClearRecentlyViewed}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear History</span>
              </button>
            )}
            {activeSubPage === 'compare' && comparedProducts.length > 0 && (
              <button
                type="button"
                onClick={onClearCompare}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Compare</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateTab('shop')}
              className="inline-flex items-center gap-1 rounded-lg bg-[#F85606] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#d94800] whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Shop</span>
            </button>
          </div>
        </div>
        <p className="mt-1.5 text-xs text-slate-500">{meta.subtitle}</p>
      </div>

      {/* =========================================================
          PAGE: ORDERS (ALL / TO PAY / PAID / SHIPPED)
         ========================================================= */}
      {isOrderListPage && (
        <div className="space-y-4">
          {/* Quick Order Stage Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-2">
            {(
              [
                { id: 'orders_all', label: `All (${orders.length})` },
                {
                  id: 'orders_to_pay',
                  label: `To Pay (${orders.filter(isToPayOrder).length})`,
                },
                {
                  id: 'orders_paid',
                  label: `Paid (${orders.filter(isPaidOrder).length})`,
                },
                {
                  id: 'orders_shipped',
                  label: `Shipped (${orders.filter(isShippedOrder).length})`,
                },
                {
                  id: 'to_review',
                  label: `To Review (${orders.filter((o) => o.status === 'delivered').length})`,
                },
                {
                  id: 'returns',
                  label: `Returns (${orders.filter((o) => o.status === 'cancelled').length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectSubPage(tab.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  activeSubPage === tab.id
                    ? 'bg-[#F85606] text-white'
                    : 'bg-slate-50 text-slate-700 hover:bg-orange-50 hover:text-[#F85606]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeSubPage === 'orders_to_pay' && filteredPageOrders.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-orange-200 bg-[#FFF8F4] px-4 py-3 text-xs">
              <div className="flex items-center gap-2 text-slate-800">
                <Wallet className="h-4 w-4 text-[#F85606]" />
                <span>
                  Total Cash on Delivery Amount Due Upon Arrival:{' '}
                  <strong className="font-mono text-sm font-extrabold text-[#F85606]">
                    {formatLKR(
                      filteredPageOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0)
                    )}
                  </strong>
                </span>
              </div>
              <span className="text-[11px] font-semibold text-slate-600">
                Inspect package at doorstep before paying courier
              </span>
            </div>
          )}

          {/* Tracking Search Bar */}
          <form
            onSubmit={handleTrackingLookup}
            className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={trackingInput}
                onChange={(e) => {
                  setTrackingInput(e.target.value);
                  if (trackingLookupMessage) setTrackingLookupMessage(null);
                }}
                placeholder="Search by Tracking Number (BKEX-LK-...) or Order #"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 font-mono text-xs text-slate-900 placeholder:font-sans focus:border-[#F85606] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F85606] px-4 py-2 text-xs font-bold text-white hover:bg-[#d94800] whitespace-nowrap shrink-0"
            >
              <Truck className="h-3.5 w-3.5" />
              <span>Track Order</span>
            </button>
          </form>

          {trackingLookupMessage && (
            <div
              className={`rounded-xl px-4 py-2.5 text-xs ${
                trackingLookupMessage.type === 'error'
                  ? 'bg-red-50 text-red-700'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {trackingLookupMessage.text}
            </div>
          )}

          {filteredPageOrders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <Package className="mx-auto mb-2.5 h-10 w-10 text-slate-300" />
              <p className="font-display text-base font-bold text-slate-900">
                No orders found in {meta.title}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Orders matching this status will appear here automatically with live tracking and PDF invoices.
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateTab('shop')}
                  className="rounded-xl bg-[#F85606] px-4 py-2 text-xs font-bold text-white hover:bg-[#d94800]"
                >
                  Browse Products
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSubPage('orders_all')}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[#F85606]"
                >
                  View All Orders
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredPageOrders.map((ord) => renderOrderCard(ord, 'standard'))}
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          PAGE: TRACK ORDER & LIVE SHIPMENT LOOKUP
         ========================================================= */}
      {activeSubPage === 'track_order' && (
        <div className="space-y-4">
          <form
            onSubmit={handleTrackingLookup}
            className="rounded-2xl border border-orange-200 bg-white p-4 sm:p-5"
          >
            <h2 className="font-display text-sm font-bold text-slate-950">
              Waybill & Order Tracking Lookup
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Enter your BuyKit Express tracking code or order number to verify courier stages in real time.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={trackingInput}
                  onChange={(e) => {
                    setTrackingInput(e.target.value);
                    if (trackingLookupMessage) setTrackingLookupMessage(null);
                  }}
                  placeholder="e.g. BKEX-LK-261123-482917-5 or Order #BK..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pr-3 pl-9 font-mono text-xs text-slate-900 placeholder:font-sans focus:border-[#F85606] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F85606] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#d94800] whitespace-nowrap shrink-0"
              >
                <MapPin className="h-4 w-4" />
                <span>Verify & Track</span>
              </button>
              <button
                type="button"
                onClick={onOpenDemoTrackingModal}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:border-[#F85606] hover:text-[#F85606] whitespace-nowrap shrink-0"
              >
                <Truck className="h-4 w-4" />
                <span>Sample Timeline</span>
              </button>
            </div>
            {trackingLookupMessage && (
              <div
                className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs ${
                  trackingLookupMessage.type === 'error'
                    ? 'bg-red-50 text-red-700'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {trackingLookupMessage.text}
              </div>
            )}
          </form>

          {selectedTrackingOrder ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              {(() => {
                const trackCode = resolveOrderTrackingNumber(selectedTrackingOrder);
                const stageIdx = mapOrderStatusToStageIndex(selectedTrackingOrder.status);
                const stagePct =
                  selectedTrackingOrder.status === 'cancelled'
                    ? 0
                    : ORDER_TRACKING_STAGES[stageIdx]?.progressPercent || 25;

                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-500">
                          Active Shipment · Order #{selectedTrackingOrder.orderNumber}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-extrabold text-[#F85606] tabular-nums">
                            {trackCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyTracking(selectedTrackingOrder.id, trackCode)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:border-[#F85606]"
                          >
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenTrackingModal({
                            ...selectedTrackingOrder,
                            trackingNumber: trackCode,
                          })
                        }
                        className="rounded-xl bg-[#F85606] px-4 py-2 text-xs font-bold text-white hover:bg-[#d94800]"
                      >
                        Open Detailed Map & Receipt
                      </button>
                    </div>

                    {/* Progress Bar */}
                    <div className="mt-4">
                      <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-800">
                          {getStageLabelFromStatus(selectedTrackingOrder.status)}
                        </span>
                        <span className="font-mono text-[#F85606] tabular-nums">{stagePct}%</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          style={{ width: `${stagePct}%` }}
                          className="h-full rounded-full bg-gradient-to-r from-[#F85606] to-emerald-500 transition-all"
                        />
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        {ORDER_TRACKING_STAGES.map((stage, idx) => {
                          const done =
                            selectedTrackingOrder.status !== 'cancelled' && idx <= stageIdx;
                          return (
                            <div
                              key={stage.key}
                              className={`rounded-xl border p-3 text-xs ${
                                done
                                  ? 'border-orange-200 bg-[#FFF8F4] text-slate-900'
                                  : 'border-slate-100 bg-slate-50 text-slate-400'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-mono text-[10px] font-bold">
                                  0{idx + 1}
                                </span>
                                {done && <Check className="h-3.5 w-3.5 text-[#F85606]" />}
                              </div>
                              <p className="mt-1 font-bold">{stage.label}</p>
                              <p className="mt-0.5 text-[11px] opacity-80">{stage.description}</p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <Truck className="mx-auto mb-2 h-9 w-9 text-slate-300" />
              <p className="text-sm font-bold text-slate-800">No placed orders to track yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Use the Sample Timeline button above or enter a waybill code to preview live shipment stages.
              </p>
            </div>
          )}

          {orders.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Select an Order to Inspect Shipment ({orders.length})
              </h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {orders.map((ord) => {
                  const isSelected = selectedTrackingOrder?.id === ord.id;
                  const code = resolveOrderTrackingNumber(ord);
                  const st = renderDarazStatusText(ord.status);
                  return (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => setSelectedTrackingOrderId(ord.id)}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-all ${
                        isSelected
                          ? 'border-[#F85606] bg-[#FFF8F4]'
                          : 'border-slate-200 bg-white hover:border-orange-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-slate-900">
                          #{ord.orderNumber} · {ord.summaryTitle}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                          {code}
                        </p>
                      </div>
                      <span className={`shrink-0 text-[11px] font-bold ${st.colorClass}`}>
                        {st.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          PAGE: COUPONS, VOUCHERS & COINS WALLET
         ========================================================= */}
      {activeSubPage === 'coupons' && (
        <div className="space-y-4">
          {/* Wallet & Coins Balances */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-800">BuyKit Coins Balance</span>
                <Coins className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-slate-950 tabular-nums">
                {userCoinsBalance.toLocaleString('en-LK')} Coins
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Redeemable at Checkout · Worth up to {formatLKR(userCoinsBalance)}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-800">Wallet Credit Balance</span>
                <Wallet className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-slate-950 tabular-nums">
                {formatLKR(userWalletBalanceLkr)}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Instant deduction available on any checkout order
              </p>
            </div>

            <div className="rounded-2xl border border-orange-200 bg-gradient-to-br from-[#FFF5F0] to-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#F85606]">Active Store Vouchers</span>
                <Ticket className="h-4 w-4 text-[#F85606]" />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-slate-950 tabular-nums">
                {availableCoupons.length}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Apply promo codes directly inside Checkout
              </p>
            </div>
          </div>

          {registrationPerks.length > 0 && (
            <div className="rounded-2xl border border-orange-200 bg-gradient-to-r from-[#FFF6F0] to-white p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-bold text-slate-950">
                    Welcome &amp; Registration Perks ({registrationPerks.length})
                  </h2>
                  <p className="text-xs text-slate-600">
                    Active welcome rewards configured by store administration
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClaimNewUserVoucher}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold text-white transition-colors ${
                    newUserDealClaimed
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-[#F85606] hover:bg-[#d94800]'
                  }`}
                >
                  {newUserDealClaimed ? 'Perks Active ✓' : 'Activate Welcome Perks'}
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {registrationPerks.map((perk) => (
                  <div
                    key={perk.perkId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-orange-200 bg-white p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-extrabold text-[#F85606]">
                        {perk.badgeText || perk.perkType}
                      </p>
                      <p className="text-xs font-bold text-slate-900">{perk.title}</p>
                      {perk.description && (
                        <p className="text-[11px] text-slate-500">{perk.description}</p>
                      )}
                    </div>
                    {perk.couponCode && (
                      <button
                        type="button"
                        onClick={() => handleCopyCoupon(perk.couponCode)}
                        className="shrink-0 rounded-lg border border-orange-200 bg-[#FFF5F0] px-2.5 py-1 font-mono text-[11px] font-bold text-[#F85606]"
                      >
                        {perk.couponCode}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live Store Coupons Grid */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="mb-3.5 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-950">
                Available Store Vouchers ({availableCoupons.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('cart')}
                className="text-xs font-bold text-[#F85606] hover:underline"
              >
                Go to Cart & Apply →
              </button>
            </div>

            {availableCoupons.length === 0 ? (
              <p className="text-xs text-slate-500">
                No active promo codes right now. Your BuyKit Coins and Wallet credits still apply at Checkout!
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {availableCoupons.map((coupon) => (
                  <div
                    key={coupon.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-orange-200 bg-[#FFFDFB] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-[#F85606]">
                          {coupon.code}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-xs font-bold text-emerald-700">
                          {coupon.badgeText}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-bold text-slate-900">{coupon.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{coupon.subtitle}</p>
                      {coupon.minSpend > 0 && (
                        <p className="mt-1 font-mono text-[11px] text-slate-500">
                          Min spend: {formatLKR(coupon.minSpend)}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyCoupon(coupon.code)}
                        className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white px-3 py-1.5 text-xs font-bold text-[#F85606] hover:bg-[#FFF5F0] whitespace-nowrap"
                      >
                        {copiedCouponCode === coupon.code ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span className="text-emerald-700">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy Code</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigateTab('shop')}
                        className="rounded-lg bg-[#F85606] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#d94800] whitespace-nowrap"
                      >
                        Use Now
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================
          PAGE: NEW DEALS & FLASH OFFERS
         ========================================================= */}
      {activeSubPage === 'new_deals' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Hot Deals' },
                  { id: 'new_user', label: 'New User Exclusives' },
                  { id: 'flash_sale', label: 'Flash Sales' },
                  { id: 'choice_bundle', label: 'Choice Bundles' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDealsFilter(t.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    dealsFilter === t.id
                      ? 'bg-[#F85606] text-white'
                      : 'bg-slate-50 text-slate-700 hover:bg-orange-50 hover:text-[#F85606]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('buykit')}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#F85606] hover:underline"
            >
              <span>Open Full BuyKit Mall</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {catalog
              .filter((p) => (dealsFilter === 'all' ? p.dealType !== 'standard' : p.dealType === dealsFilter))
              .map((prod) => renderProductCard(prod))}
          </div>
        </div>
      )}

      {/* =========================================================
          PAGE: TO REVIEW (DELIVERED ORDERS WITH DIRECT REVIEW WRITER)
         ========================================================= */}
      {activeSubPage === 'to_review' && (
        <div className="space-y-4">
          {filteredPageOrders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <Star className="mx-auto mb-2.5 h-10 w-10 text-slate-300" />
              <p className="font-display text-base font-bold text-slate-900">
                No delivered orders waiting for review
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Once an order reaches Delivered status, you can rate every item right here and view past reviews in My Reviews.
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectSubPage('orders_all')}
                  className="rounded-xl bg-[#F85606] px-4 py-2 text-xs font-bold text-white hover:bg-[#d94800]"
                >
                  Check All Orders
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSubPage('my_reviews')}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[#F85606]"
                >
                  View Published Reviews ({userReviews.length})
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredPageOrders.map((ord) => renderOrderCard(ord, 'to_review'))}
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          PAGE: RETURNS, REFUNDS & CANCELLATIONS
         ========================================================= */}
      {activeSubPage === 'returns' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950">
            <div className="flex items-center gap-2 font-bold">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>BuyKit Buyer Protection · 7-Day Free Return & Refund Guarantee</span>
            </div>
            <p className="mt-1 text-emerald-800">
              Cancel processing orders immediately or submit a 7-day return request for any delivered item.
            </p>
          </div>

          {returnRequests.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h2 className="font-display text-sm font-bold text-slate-950">
                Submitted Return Requests ({returnRequests.length})
              </h2>
              <div className="mt-3 space-y-2">
                {returnRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900">
                        Order #{req.orderNumber}
                      </span>
                      <span aria-hidden="true" className="mx-1.5 text-slate-400">
                        ·
                      </span>
                      <span className="font-semibold text-slate-800">{req.reason}</span>
                      <p className="mt-0.5 text-[11px] text-slate-600">{req.notes}</p>
                    </div>
                    <span className="font-bold text-amber-700">{req.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Eligible Orders for Return or Cancellation */}
          {orders.filter(
            (o) =>
              o.status === 'cancelled' ||
              o.status === 'delivered' ||
              o.status === 'processing' ||
              o.status === 'preparing'
          ).length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <RotateCcw className="mx-auto mb-2.5 h-10 w-10 text-slate-300" />
              <p className="font-display text-base font-bold text-slate-900">
                No returns or cancellations
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Any cancelled orders or delivered orders eligible for 7-day return appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {orders
                .filter(
                  (o) =>
                    o.status === 'cancelled' ||
                    o.status === 'delivered' ||
                    o.status === 'processing' ||
                    o.status === 'preparing'
                )
                .map((ord) => renderOrderCard(ord, 'returns'))}
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          PAGE: MY WISHLIST
         ========================================================= */}
      {activeSubPage === 'wishlist' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={wishlistSearch}
                onChange={(e) => setWishlistSearch(e.target.value)}
                placeholder="Search saved wishlist items..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 focus:border-[#F85606] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setWishlistInStockOnly((p) => !p)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                wishlistInStockOnly
                  ? 'border-[#F85606] bg-[#FFF5F0] text-[#F85606]'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              {wishlistInStockOnly ? 'Showing In Stock Only' : 'Filter: In Stock'}
            </button>
          </div>

          {wishlistItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <Heart className="mx-auto mb-2.5 h-10 w-10 text-slate-300" />
              <p className="font-display text-base font-bold text-slate-900">
                Your Wishlist is empty
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Tap the heart icon on any product to save it here for quick access.
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('shop')}
                className="mt-4 rounded-xl bg-[#F85606] px-5 py-2 text-xs font-bold text-white hover:bg-[#d94800]"
              >
                Explore Products
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {wishlistItems
                .filter((w) => {
                  if (
                    wishlistSearch.trim() &&
                    !w.title.toLowerCase().includes(wishlistSearch.trim().toLowerCase())
                  ) {
                    return false;
                  }
                  const mp = catalog.find(
                    (p) =>
                      p.id === w.productId || p.id.replace(/[^a-zA-Z0-9_-]/g, '_') === w.id
                  );
                  if (wishlistInStockOnly && mp && mp.stockRemaining <= 0) return false;
                  return true;
                })
                .map((wishItem) => {
                  const matchedProduct = catalog.find(
                    (p) =>
                      p.id === wishItem.productId ||
                      p.id.replace(/[^a-zA-Z0-9_-]/g, '_') === wishItem.id
                  );
                  const fallbackProduct: MarketplaceProduct = matchedProduct || {
                    id: wishItem.productId,
                    title: wishItem.title,
                    tagline: '',
                    category: wishItem.category,
                    dealType: wishItem.dealType,
                    dealLabel: 'Saved Item',
                    price: wishItem.price,
                    originalPrice: wishItem.originalPrice,
                    newUserPrice: wishItem.price,
                    rating: 4.8,
                    soldCount: 100,
                    stockRemaining: 10,
                    totalStock: 50,
                    freeShipping: true,
                    codEligible: true,
                    storeName: 'BuyKit Official Store',
                    imageUrl: wishItem.imageUrl,
                    specs: [],
                    description: '',
                  };

                  return renderProductCard(
                    fallbackProduct,
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveWishlistItem(wishItem.id, wishItem.title);
                      }}
                      aria-label="Remove from Wishlist"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-rose-500 shadow-xs hover:bg-rose-50"
                    >
                      <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
                    </button>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          PAGE: RECENTLY VIEWED FOOTPRINTS
         ========================================================= */}
      {activeSubPage === 'footprints' && (
        <div className="space-y-4">
          {recentlyViewedProducts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <Clock className="mx-auto mb-2.5 h-10 w-10 text-slate-300" />
              <p className="font-display text-base font-bold text-slate-900">
                No recently viewed products yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Any product details you open while browsing appear here automatically.
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('home')}
                className="mt-4 rounded-xl bg-[#F85606] px-5 py-2 text-xs font-bold text-white hover:bg-[#d94800]"
              >
                Browse Storefront
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {recentlyViewedProducts.map((prod) => renderProductCard(prod))}
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          PAGE: MY REVIEWS & Q&A
         ========================================================= */}
      {activeSubPage === 'my_reviews' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReviewsTab('reviews')}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                  reviewsTab === 'reviews'
                    ? 'bg-[#F85606] text-white'
                    : 'bg-slate-50 text-slate-700 hover:bg-orange-50'
                }`}
              >
                My Reviews ({userReviews.length})
              </button>
              <button
                type="button"
                onClick={() => setReviewsTab('questions')}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                  reviewsTab === 'questions'
                    ? 'bg-[#F85606] text-white'
                    : 'bg-slate-50 text-slate-700 hover:bg-orange-50'
                }`}
              >
                My Questions & Answers ({userQuestions.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => onSelectSubPage('to_review')}
              className="rounded-xl border border-orange-200 bg-[#FFF5F0] px-3.5 py-2 text-xs font-bold text-[#F85606] hover:bg-[#F85606] hover:text-white"
            >
              Review Delivered Orders →
            </button>
          </div>

          {reviewsTab === 'reviews' ? (
            userReviews.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
                <MessageSquare className="mx-auto mb-2.5 h-10 w-10 text-slate-300" />
                <p className="font-display text-base font-bold text-slate-900">
                  You have not published any reviews yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Open any product or go to "To Review" to share your 5-star review.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {userReviews.map((rev) => {
                  const matchedProd = catalog.find(
                    (p) => sanitizeId(p.id) === rev.productId || p.id === rev.productId
                  );
                  return (
                    <div
                      key={rev.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-start"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        {matchedProd && (
                          <img
                            src={resolveAssetUrl(matchedProd.imageUrl)}
                            alt={matchedProd.title}
                            referrerPolicy="no-referrer"
                            onClick={() => onOpenProductDetails(matchedProd)}
                            className="h-14 w-14 shrink-0 cursor-pointer rounded-xl border border-slate-200 object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-amber-500">
                              {'★'.repeat(rev.rating)} ({rev.rating}/5)
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <button
                              type="button"
                              onClick={() => matchedProd && onOpenProductDetails(matchedProd)}
                              className="truncate font-bold text-slate-900 hover:text-[#F85606]"
                            >
                              {matchedProd?.title || rev.productId}
                            </button>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                            {rev.comment}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {matchedProd && (
                          <button
                            type="button"
                            onClick={() => onOpenProductDetails(matchedProd)}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#F85606] hover:text-[#F85606]"
                          >
                            View Product
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={deletingReviewId === rev.id}
                          onClick={() => handleDeleteUserReview(rev.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : userQuestions.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <MessageSquare className="mx-auto mb-2.5 h-10 w-10 text-slate-300" />
              <p className="font-display text-base font-bold text-slate-900">
                No product questions asked yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Ask questions on any product page and seller answers will appear right here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {userQuestions.map((q) => {
                const matchedProd = catalog.find(
                  (p) => sanitizeId(p.id) === q.productId || p.id === q.productId
                );
                const answersForQ = allAnswers.filter((a) => a.questionId === q.questionId);
                return (
                  <div
                    key={q.id}
                    className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => matchedProd && onOpenProductDetails(matchedProd)}
                        className="font-bold text-[#F85606] hover:underline"
                      >
                        {matchedProd?.title || q.productId}
                      </button>
                      <span className="text-[11px] text-slate-400">
                        {answersForQ.length > 0
                          ? `${answersForQ.length} Answer${answersForQ.length > 1 ? 's' : ''}`
                          : 'Awaiting seller answer'}
                      </span>
                    </div>
                    <p className="font-semibold text-slate-900">Q: {q.questionText}</p>
                    {answersForQ.map((ans) => (
                      <div
                        key={ans.id}
                        className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-emerald-950"
                      >
                        <p className="font-bold text-emerald-800">{ans.userName}</p>
                        <p className="mt-0.5">{ans.answerText}</p>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          PAGE: DELIVERY ADDRESSES & PICKUP HUBS
         ========================================================= */}
      {activeSubPage === 'addresses' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={handleSaveAddressForm}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#F85606]" />
                <h2 className="font-display text-sm font-bold text-slate-950">
                  Default Sri Lanka Delivery Address
                </h2>
              </div>
              <span className="text-xs font-semibold text-slate-500">
                {currentCountry.name}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Street Address, House No. & Landmark
                </label>
                <input
                  type="text"
                  required
                  value={shippingAddress}
                  onChange={(e) => onUpdateShippingAddress(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:border-[#F85606] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  City / District
                </label>
                <input
                  type="text"
                  required
                  value={cityDistrict}
                  onChange={(e) => onUpdateCityDistrict(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:border-[#F85606] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Postal / ZIP Code
                </label>
                <input
                  type="text"
                  required
                  value={postalCode}
                  onChange={(e) => onUpdatePostalCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-[#F85606] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Primary Mobile
                </label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => onUpdatePhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-[#F85606] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Secondary / WhatsApp
                </label>
                <input
                  type="text"
                  value={secondaryPhone}
                  onChange={(e) => onUpdateSecondaryPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-[#F85606] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#F85606]" />
                <span className="text-xs font-bold text-slate-700">Address Type:</span>
                {(['Home', 'Office'] as const).map((lbl) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => onUpdateAddressLabel(lbl)}
                    className={`rounded-lg px-3 py-1 text-xs font-bold ${
                      addressLabel === lbl
                        ? 'bg-[#F85606] text-white'
                        : 'border border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={savingAddress}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F85606] px-5 py-2 text-xs font-bold text-white hover:bg-[#d94800] disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{savingAddress ? 'Saving...' : 'Save Address'}</span>
              </button>
            </div>
          </form>

          {/* Islandwide Pickup Hubs Directory */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
            <h2 className="font-display text-sm font-bold text-slate-950">
              BuyKit Islandwide Pickup Hubs ({pickupHubs.filter((h) => h.enabled).length})
            </h2>
            <p className="text-xs text-slate-500">
              Choose your preferred collection hub for self-pickup discounts at Checkout.
            </p>
            <div className="space-y-2.5">
              {pickupHubs
                .filter((h) => h.enabled)
                .map((hub) => {
                  const active = selectedHubName === hub.name;
                  return (
                    <button
                      key={hub.hubId}
                      type="button"
                      onClick={() => {
                        onSelectHubName(hub.name);
                        onShowToast(`Selected pickup hub: ${hub.name}`);
                      }}
                      className={`w-full rounded-xl border p-3.5 text-left transition-all ${
                        active
                          ? 'border-[#F85606] bg-[#FFF8F4]'
                          : 'border-slate-200 bg-slate-50/60 hover:border-orange-300 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">{hub.name}</span>
                        {active ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F85606]">
                            <Check className="h-3.5 w-3.5" />
                            Active Hub
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            {hub.rebateLkr > 0
                              ? `Save ${formatLKR(hub.rebateLkr)}`
                              : 'Select Hub'}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600">
                        {hub.city} · {hub.address}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">Hours: {hub.hours}</p>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          PAGE: COUNTRY, CURRENCY & LANGUAGE
         ========================================================= */}
      {activeSubPage === 'country_language' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#F85606]" />
                <h2 className="font-display text-sm font-bold text-slate-950">
                  Shipping Country & Delivery Zone
                </h2>
              </div>
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <img
                  src={currentCountry.flagUrl}
                  alt={currentCountry.name}
                  referrerPolicy="no-referrer"
                  className="h-4 w-6 rounded-xs object-cover"
                />
                <span>
                  {currentCountry.name} ({currentCountry.currency})
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
              {COUNTRIES_WITH_FLAGS.map((c) => {
                const isSelected = c.code === selectedCountryCode;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => onUpdateCountryCode(c.code)}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${
                      isSelected
                        ? 'border-[#F85606] bg-[#FFF8F4]'
                        : 'border-slate-200 bg-white hover:border-orange-300'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <img
                        src={c.flagUrl}
                        alt={c.name}
                        referrerPolicy="no-referrer"
                        className="h-5 w-8 shrink-0 rounded border border-slate-200 object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-slate-900">{c.name}</p>
                        <p className="truncate text-[10px] text-slate-500">
                          {c.shippingZone} · Base {formatLKR(c.baseShippingLkr)}
                        </p>
                      </div>
                    </div>
                    {isSelected && <Check className="h-4 w-4 shrink-0 text-[#F85606]" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center gap-2">
              <Languages className="h-4 w-4 text-[#F85606]" />
              <h2 className="font-display text-sm font-bold text-slate-950">
                Display Language ({currentLanguage.nativeLabel})
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
              {LANGUAGES_LIST.map((lang) => {
                const isSelected = lang.code === selectedLanguageCode;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => onUpdateLanguageCode(lang.code)}
                    className={`flex items-center justify-between rounded-xl border p-3 text-left transition-all ${
                      isSelected
                        ? 'border-[#F85606] bg-[#FFF8F4]'
                        : 'border-slate-200 bg-white hover:border-orange-300'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900">{lang.nativeLabel}</p>
                      <p className="text-[11px] text-slate-500">{lang.label}</p>
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-[#F85606]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          PAGE: SAVED CARDS & PAYMENT WALLET
         ========================================================= */}
      {activeSubPage === 'cards' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-sm font-bold text-slate-950">
                Saved Credit & Debit Cards ({savedCards.length})
              </h2>
              <span className="font-mono text-xs font-bold text-emerald-700">
                Wallet: {formatLKR(userWalletBalanceLkr)} · {userCoinsBalance.toLocaleString('en-LK')}{' '}
                Coins
              </span>
            </div>

            {savedCards.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No saved cards yet. Add a Visa, Mastercard, or Amex card on the right.
              </p>
            ) : (
              <div className="space-y-2.5">
                {savedCards.map((card) => (
                  <div
                    key={card.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${
                      card.isDefault
                        ? 'border-[#F85606] bg-[#FFF8F4]'
                        : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-14 items-center justify-center rounded-lg bg-slate-900 font-mono text-[11px] font-extrabold text-white">
                        {card.brand}
                      </div>
                      <div>
                        <p className="font-mono text-xs font-bold text-slate-900">
                          {card.brand} {card.cardType} · •••• {card.last4}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {card.holderName} · Expires {card.expiry}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {card.isDefault ? (
                        <span className="text-xs font-bold text-[#F85606]">Default Card</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSetDefaultCard(card.id)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[#F85606]"
                        >
                          Set Default
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveCard(card.id)}
                        className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleAddNewCardSubmit}
            className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5"
          >
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Plus className="h-4 w-4 text-[#F85606]" />
              <h2 className="font-display text-sm font-bold text-slate-950">
                Add New Payment Card
              </h2>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Cardholder Name
              </label>
              <input
                type="text"
                required
                value={cardHolderName}
                onChange={(e) => setCardHolderName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Card Number</label>
              <input
                type="text"
                required
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value)}
                placeholder="4532 •••• •••• 1120"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Expiry (MM/YY)
                </label>
                <input
                  type="text"
                  required
                  value={cardExpiry}
                  onChange={(e) => setCardExpiry(e.target.value)}
                  placeholder="08/28"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Card Type</label>
                <select
                  value={cardType}
                  onChange={(e) => setCardType(e.target.value as 'Credit' | 'Debit')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  <option value="Debit">Debit Card</option>
                  <option value="Credit">Credit Card</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={cardMakeDefault}
                onChange={(e) => setCardMakeDefault(e.target.checked)}
                className="rounded accent-[#F85606]"
              />
              <span>Set as default checkout card</span>
            </label>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#F85606] py-2.5 text-xs font-bold text-white hover:bg-[#d94800]"
            >
              Add Card to Wallet
            </button>
          </form>
        </div>
      )}

      {/* =========================================================
          PAGE: COMPARE PRODUCTS SIDE-BY-SIDE
         ========================================================= */}
      {activeSubPage === 'compare' && (
        <div className="space-y-4">
          {comparedProducts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <Scale className="mx-auto mb-2.5 h-10 w-10 text-slate-300" />
              <p className="font-display text-base font-bold text-slate-900">
                No products in your Compare Board yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Select up to 3 products below to compare LKR prices, discounts, specs, and delivery terms side-by-side.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50">
                    <th className="w-40 p-4 font-bold text-slate-600">Attribute</th>
                    {comparedProducts.map((p) => (
                      <th key={p.id} className="p-4 align-top">
                        <div className="flex items-start justify-between gap-2">
                          <img
                            src={resolveAssetUrl(p.imageUrl)}
                            alt={p.title}
                            referrerPolicy="no-referrer"
                            onClick={() => onOpenProductDetails(p)}
                            className="h-20 w-24 cursor-pointer rounded-xl border border-slate-200 object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => onRemoveFromCompare(p.id)}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-500 hover:border-red-300 hover:text-red-600"
                          >
                            Remove
                          </button>
                        </div>
                        <p
                          onClick={() => onOpenProductDetails(p)}
                          className="mt-2 line-clamp-2 cursor-pointer font-bold text-slate-900 hover:text-[#F85606]"
                        >
                          {p.title}
                        </p>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="p-3.5 font-bold text-slate-600">Effective Price</td>
                    {comparedProducts.map((p) => (
                      <td key={p.id} className="p-3.5 font-mono text-sm font-extrabold text-[#F85606]">
                        {formatLKR(getEffectivePrice(p))}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3.5 font-bold text-slate-600">Original Price</td>
                    {comparedProducts.map((p) => (
                      <td key={p.id} className="p-3.5 font-mono text-slate-500 line-through">
                        {formatLKR(p.originalPrice)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3.5 font-bold text-slate-600">Rating & Sold</td>
                    {comparedProducts.map((p) => (
                      <td key={p.id} className="p-3.5 font-mono text-slate-800">
                        ★ {p.rating} · {p.soldCount.toLocaleString()} sold
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3.5 font-bold text-slate-600">Stock & Shipping</td>
                    {comparedProducts.map((p) => (
                      <td key={p.id} className="p-3.5 text-slate-700">
                        {p.stockRemaining > 0 ? `${p.stockRemaining} in stock` : 'Out of Stock'} ·{' '}
                        {p.freeShipping ? 'Free Delivery' : 'Express Shipping'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3.5 font-bold text-slate-600">Actions</td>
                    {comparedProducts.map((p) => (
                      <td key={p.id} className="p-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={p.stockRemaining <= 0}
                            onClick={() => onAddToCart(p, 1)}
                            className="rounded-lg bg-[#FFB800] px-3 py-1.5 text-[11px] font-bold text-slate-950 disabled:opacity-45"
                          >
                            Add Cart
                          </button>
                          <button
                            type="button"
                            disabled={p.stockRemaining <= 0}
                            onClick={() => onBuyNow(p, 1)}
                            className="rounded-lg bg-[#F85606] px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-45"
                          >
                            Buy Now
                          </button>
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Quick Add to Compare Picker */}
          {comparedProducts.length < 3 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="font-display text-sm font-bold text-slate-950">
                Add Products to Compare ({comparedProducts.length}/3)
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {catalog
                  .filter((p) => !comparedProducts.some((cp) => cp.id === p.id))
                  .slice(0, 6)
                  .map((prod) => (
                    <div
                      key={prod.id}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 p-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <img
                          src={resolveAssetUrl(prod.imageUrl)}
                          alt={prod.title}
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900">{prod.title}</p>
                          <p className="font-mono text-[11px] font-bold text-[#F85606]">
                            {formatLKR(getEffectivePrice(prod))}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddToCompare(prod)}
                        className="shrink-0 rounded-lg border border-orange-200 bg-[#FFF5F0] px-2.5 py-1.5 text-[11px] font-bold text-[#F85606] hover:bg-[#F85606] hover:text-white"
                      >
                        + Compare
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          PAGE: ACCOUNT SETTINGS & PREFERENCES
         ========================================================= */}
      {activeSubPage === 'settings' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={handleSaveAddressForm}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserIcon className="h-4 w-4 text-[#F85606]" />
                <h2 className="font-display text-sm font-bold text-slate-950">
                  Personal Profile & Contact Details
                </h2>
              </div>
              {currentUser ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="text-xs font-bold text-red-600 hover:underline"
                >
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="text-xs font-bold text-[#F85606] hover:underline"
                >
                  Sign In / Register
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                  <UserIcon className="h-3.5 w-3.5 text-[#F85606]" />
                  <span>Full Name</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => onUpdateFullName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                  <Mail className="h-3.5 w-3.5 text-[#F85606]" />
                  <span>Email Address</span>
                </label>
                <input
                  type="email"
                  required
                  value={userEmail}
                  onChange={(e) => onUpdateEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                  <Phone className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Primary Mobile</span>
                </label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => onUpdatePhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                  <Phone className="h-3.5 w-3.5 text-blue-600" />
                  <span>Secondary / WhatsApp</span>
                </label>
                <input
                  type="text"
                  value={secondaryPhone}
                  onChange={(e) => onUpdateSecondaryPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-3">
              <button
                type="submit"
                disabled={savingAddress}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F85606] px-5 py-2 text-xs font-bold text-white hover:bg-[#d94800] disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{savingAddress ? 'Saving...' : 'Save Profile Settings'}</span>
              </button>
            </div>
          </form>

          {/* Settings Quick Links */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
            <h2 className="font-display text-sm font-bold text-slate-950">
              All Account Sections
            </h2>

            {[
              {
                label: 'Delivery Addresses & Pickup Hubs',
                sub: shippingAddress || selectedHubName,
                page: 'addresses' as const,
                icon: <MapPin className="h-4 w-4 text-emerald-600" />,
              },
              {
                label: 'Country, Currency & Language',
                sub: `${currentCountry.name} · ${currentLanguage.nativeLabel}`,
                page: 'country_language' as const,
                icon: <Globe className="h-4 w-4 text-[#F85606]" />,
              },
              {
                label: 'Saved Cards & Payment Wallet',
                sub: `${savedCards.length} saved cards · ${formatLKR(userWalletBalanceLkr)}`,
                page: 'cards' as const,
                icon: <CreditCard className="h-4 w-4 text-[#F85606]" />,
              },
              {
                label: 'Coupons & BuyKit Coins',
                sub: `${availableCoupons.length} store vouchers · ${userCoinsBalance} Coins`,
                page: 'coupons' as const,
                icon: <Ticket className="h-4 w-4 text-amber-600" />,
              },
            ].map((row) => (
              <button
                key={row.page}
                type="button"
                onClick={() => onSelectSubPage(row.page)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition-colors hover:border-[#F85606] hover:bg-white"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {row.icon}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900">{row.label}</p>
                    <p className="truncate text-[11px] text-slate-500">{row.sub}</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            ))}

            {onOpenNotificationCenter && (
              <button
                type="button"
                onClick={onOpenNotificationCenter}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition-colors hover:border-[#F85606] hover:bg-white"
              >
                <div className="flex items-center gap-2.5">
                  <Bell className="h-4 w-4 text-[#F85606]" />
                  <div>
                    <p className="text-xs font-bold text-slate-900">Notification Inbox</p>
                    <p className="text-[11px] text-slate-500">Order & promo alerts</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>
            )}

            {isAdmin && onOpenAdminStudio && (
              <button
                type="button"
                onClick={onOpenAdminStudio}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-amber-300 bg-slate-950 p-3 text-left text-white hover:bg-slate-900"
              >
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-amber-400" />
                  <div>
                    <p className="text-xs font-bold text-amber-300">Open Full Admin Dashboard</p>
                    <p className="text-[11px] text-slate-300">
                      Manage site config, agents, orders & prices
                    </p>
                  </div>
                </div>
                {unreadAdminNotificationCount > 0 && (
                  <span className="rounded-full bg-red-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                    {unreadAdminNotificationCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </motion.section>
  );
};
