import { Routes } from '@angular/router';

import { adminGuard } from './core/guards/admin-guard';
import { AboutPage } from './features/about/about-page/about-page';
import { AdminAccessDeniedPage } from './features/admin/admin-access-denied/admin-access-denied';
import { AdminLoginPage } from './features/admin/admin-login/admin-login';
import { AdminPage } from './features/admin/admin-page/admin-page';
import { MessageComposer } from './features/admin/communications/message-composer/message-composer';
import { AdminOffersPage } from './features/admin/offers/offers-page/offers-page';
import { ContactPage } from './features/contact/contact-page/contact-page';
import { CustomRequirementPage } from './features/custom-requirement/custom-requirement-page/custom-requirement-page';
import { EnquiryForm } from './features/enquiries/enquiry-form/enquiry-form';
import { HomePage } from './features/home/home-page/home-page';
import { PrivacyPolicyPage } from './features/privacy-policy/privacy-policy-page/privacy-policy-page';
import { ProductPage } from './features/products/product-page/product-page';
import { CartPage } from './features/cart/cart-page/cart-page';
import { CategoryPage } from './features/categories/category-page/category-page';
import { CollectionPage } from './features/collections/collection-page/collection-page';
import { ShopPage } from './features/shop/shop-page/shop-page';
import { TermsPage } from './features/terms/terms-page/terms-page';
import { AdminLayout } from './layouts/admin/admin-layout/admin-layout';

export const routes: Routes = [
  {
    path: 'admin/login',
    component: AdminLoginPage,
    title: 'Admin Login | Soft Steps Carpets & Rugs',
  },
  {
    path: 'admin',
    component: AdminLayout,
    children: [
      {
        path: '',
        component: AdminPage,
        canActivate: [adminGuard],
        title: 'Admin Overview',
      },
      {
        path: 'orders',
        loadComponent: () =>
          import('./features/admin/orders/admin-orders-page')
            .then(m => m.AdminOrdersPage),
        canActivate: [adminGuard],
        title: 'Orders & Fulfilment | Soft Steps Admin',
      },
      {
        path: 'requirements/:id',
        loadComponent: () =>
          import('./features/admin/requirements/requirement-detail-page')
            .then(m => m.RequirementDetailPage),
        canActivate: [adminGuard],
        title: 'Custom Requirement Details | Soft Steps',
      },
      {
        path: 'requirements',
        loadComponent: () =>
          import('./features/admin/requirements/requirements-page')
            .then(m => m.RequirementsPage),
        canActivate: [adminGuard],
        title: 'Custom Requirements | Soft Steps',
      },
      {
        path: 'analytics',
        loadComponent: () =>
          import('./features/admin/analytics/visitor-analytics-page')
            .then(m => m.VisitorAnalyticsPage),
        canActivate: [adminGuard],
        title: 'Visitor Analytics | Soft Steps',
      },
      {
        path: 'updates',
        loadComponent: () =>
          import('./features/admin/updates/admin-updates-page')
            .then(m => m.AdminUpdatesPage),
        canActivate: [adminGuard],
        title: 'Admin Updates & Festivals | Soft Steps',
      },
      {
        path: 'communications',
        component: MessageComposer,
        canActivate: [adminGuard],
        title: 'Admin Communications',
      },
      {
        path: 'products',
        loadComponent: () => import('./features/admin/products/products').then(m => m.AdminProducts),
        canActivate: [adminGuard],
        canDeactivate: [(component: import('./features/admin/products/products').AdminProducts) => component.canLeave()],
        data: { mode: 'list' },
        title: 'Product Management | Soft Steps',
      },
      {
        path: 'products/bulk',
        loadComponent: () => import('./features/admin/bulk-products/bulk-products').then(m => m.BulkProducts),
        canActivate: [adminGuard],
        title: 'Excel Bulk Update | Soft Steps',
      },
      {
        path: 'products/new',
        loadComponent: () => import('./features/admin/products/products').then(m => m.AdminProducts),
        canActivate: [adminGuard],
        canDeactivate: [(component: import('./features/admin/products/products').AdminProducts) => component.canLeave()],
        data: { mode: 'new' },
        title: 'Product Management | Soft Steps',
      },
      {
        path: 'products/:id/edit',
        loadComponent: () => import('./features/admin/products/products').then(m => m.AdminProducts),
        canActivate: [adminGuard],
        canDeactivate: [(component: import('./features/admin/products/products').AdminProducts) => component.canLeave()],
        data: { mode: 'edit' },
        title: 'Product Management | Soft Steps',
      },
      {
        path: 'products/:id/preview',
        loadComponent: () => import('./features/admin/products/products').then(m => m.AdminProducts),
        canActivate: [adminGuard],
        canDeactivate: [(component: import('./features/admin/products/products').AdminProducts) => component.canLeave()],
        data: { mode: 'preview' },
        title: 'Product Management | Soft Steps',
      },
      {
        path: 'products/:id/history',
        loadComponent: () => import('./features/admin/products/products').then(m => m.AdminProducts),
        canActivate: [adminGuard],
        canDeactivate: [(component: import('./features/admin/products/products').AdminProducts) => component.canLeave()],
        data: { mode: 'history' },
        title: 'Product Management | Soft Steps',
      },
      {
        path: 'offers',
        component: AdminOffersPage,
        canActivate: [adminGuard],
        title: 'Admin Offers',
      },
      {
        path: 'communication',
        redirectTo: 'communications',
        pathMatch: 'full',
      },
      {
        path: 'access-denied',
        component: AdminAccessDeniedPage,
        title: 'Admin Access Required',
      },
    ],
  },

  {
    path: '',
    component: HomePage,
    title: 'Soft Steps Carpets | Handcrafted Luxury Carpets from India',
  },

  {
    path: 'shop',
    component: ShopPage,
    title: 'Shop | Soft Steps Carpets & Rugs',
  },

  {
    path: 'categories',
    component: CategoryPage,
    title: 'Categories | Soft Steps Carpets & Rugs',
  },

  {
    path: 'categories/:slug',
    component: CategoryPage,
    title: 'Category | Soft Steps Carpets & Rugs',
  },

  {
    path: 'collections',
    component: CollectionPage,
    title: 'Collections | Soft Steps Carpets & Rugs',
  },

  {
    path: 'collections/:slug',
    component: CollectionPage,
    title: 'Collection | Soft Steps Carpets & Rugs',
  },

  {
    path: 'products/:slug',
    component: ProductPage,
    title: 'Product | Soft Steps Carpets & Rugs',
  },

  {
    path: 'cart',
    component: CartPage,
    title: 'Your Cart | Soft Steps Carpets & Rugs',
  },

  {
    path: 'checkout',
    loadComponent: () =>
      import('./features/checkout/checkout-page/checkout-page').then(m => m.CheckoutPage),
    title: 'Checkout | Soft Steps Carpets & Rugs',
  },

  {
    path: 'orders',
    loadComponent: () =>
      import('./features/orders/orders-page/orders-page').then(m => m.OrdersPage),
    title: 'My Orders | Soft Steps Carpets & Rugs',
  },

  {
    path: 'orders/track',
    loadComponent: () =>
      import('./features/orders/order-tracking/order-tracking').then(m => m.OrderTracking),
    title: 'Track Your Order | Soft Steps Carpets & Rugs',
  },

  {
    path: 'orders/:orderId',
    loadComponent: () =>
      import('./features/orders/order-tracking/order-tracking').then(m => m.OrderTracking),
    title: 'Track Your Order | Soft Steps Carpets & Rugs',
  },

  {
    path: 'about',
    component: AboutPage,
    title: 'About Us | Soft Steps Carpets & Rugs',
  },

  {
    path: 'about-us',
    redirectTo: 'about',
    pathMatch: 'full',
  },

  {
    path: 'contact',
    component: ContactPage,
    title: 'Contact Us | Soft Steps Carpets & Rugs',
  },

  {
    path: 'contact-us',
    redirectTo: 'contact',
    pathMatch: 'full',
  },

  {
    path: 'enquiries',
    component: EnquiryForm,
    title: 'Project Enquiry | Soft Steps Carpets & Rugs',
  },

  {
    path: 'custom-requirement',
    component: CustomRequirementPage,
    title: 'Custom & Project Requirements | Soft Steps',
  },

  {
    path: 'privacy-policy',
    component: PrivacyPolicyPage,
    title: 'Privacy Policy | Soft Steps Carpets & Rugs',
  },

  {
    path: 'terms',
    component: TermsPage,
    title: 'Terms & Conditions | Soft Steps Carpets & Rugs',
  },

  {
    path: '**',
    redirectTo: '',
  },
];