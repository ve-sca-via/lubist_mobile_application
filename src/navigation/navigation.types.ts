import type { NavigatorScreenParams } from '@react-navigation/native';

import type { Booking } from '@/services/api/hooks/useBookingAPI';

export type AppRole = 'admin' | 'rm' | 'client';

export type RootStackParamList = {
  Auth: undefined;
  Client: undefined;
};

export type SalonRouteData = {
  badge?: string;
  category?: string;
  chips?: string[];
  distance?: string;
  heroImage?: string;
  id: string;
  location: string;
  name: string;
  rating: string;
  reviewCount?: number;
};

export type AuthStackParamList = {
  SignIn: undefined;
  OtpVerify: {
    phone: string;
    countryCode: string;
    verificationId: string;
    // 'login' = existing verified customer, 'signup' = new number (account created after OTP)
    mode: 'login' | 'signup';
    customerName?: string;
  };
  Signup: {
    phone: string;
    countryCode: string;
    // Issued by /auth/signup/phone/verify-otp; proves the phone was just verified.
    verificationToken: string;
  };
  EmailLogin: undefined;
  // Email-only signup (no phone OTP). Reachable from EmailLogin; the phone-first
  // track uses `Signup`, which requires a phone verification token.
  EmailSignup: undefined;
  ForgotPassword: undefined;
};

export type ClientTabParamList = {
  Home: undefined;
  // Discover can be opened plain (all salons) or pre-filtered from the home screen:
  //  - initialQuery: seed the search box (e.g. from the home search bar)
  //  - businessType: restrict the listing to one business_type (e.g. 'spa')
  //  - nearby: show salons near a coordinate instead of the full catalogue
  //  - title: heading/label override for the active filter
  Discover:
    | {
        initialQuery?: string;
        businessType?: string;
        nearby?: { lat: number; lon: number; radius?: number };
        title?: string;
      }
    | undefined;
  Bookings: undefined;
  // Launcher tab (labelled "Cart"): pressing it pushes the product Cart stack
  // screen rather than rendering its own screen, so the cart keeps its
  // pushed/back UX. Named distinctly from the stack's `Cart` route to avoid
  // duplicate-route-name ambiguity when navigating.
  CartTab: undefined;
  Shopping: undefined;
};

export type ClientStackParamList = {
  Tabs: NavigatorScreenParams<ClientTabParamList> | undefined;
  Profile: undefined;
  // Saved salons/products. Opened from the Home heart icon (was a bottom tab).
  Saved: undefined;
  SalonDetails: {
    salon?: SalonRouteData;
  };
  SalonServices: {
    salonId: string;
    salonName?: string;
  };
  SelectTime: {
    salonId: string;
    salonName?: string;
  };
  Checkout: {
    salonId: string;
    salonName?: string;
    bookingDate: string;
    timeSlots: string[];
  };
  BookingConfirmed: {
    booking: Booking;
  };
  ProductCatalog: {
    category?: string;
    search?: string;
    brand?: string;
  };
  ProductDetail: {
    productId?: string;
    /** Banner links from the web shop name products by slug. */
    slug?: string;
    productName?: string;
  };
  Cart: undefined;
  // Address and payment for the product cart. `Checkout` above is for bookings.
  ProductCheckout: undefined;
  OrderPlaced: {
    orderId: string;
  };
  ServiceCart: undefined;
  MyReviews: undefined;
  // Product order history (Profile -> My Orders) and one order's detail.
  MyOrders: undefined;
  OrderDetail: {
    orderId: string;
    // Shown in the header while the order loads.
    orderNumber?: string;
  };
  Offers: undefined;
  // In-app notification inbox (home bell, and taps whose target this build doesn't know).
  Notifications: undefined;
  WebPage: {
    title: string;
    // Path on the web app (e.g. "/privacy-policy") or an absolute URL.
    path: string;
  };
};

