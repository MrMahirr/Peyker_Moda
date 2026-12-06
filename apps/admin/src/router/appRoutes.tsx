import { useRoutes, Navigate, useLocation } from 'react-router-dom';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { LoginPage } from '@/features/auth/LoginPage';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { PosLayout } from '@/components/layout/PosLayout';
import { RequireRole } from '@/components/layout/RequireRole';
import { AuthConnectionError } from '@/components/shared/AuthConnectionError';
import { PageLoader } from '@/components/shared/PageLoader';
import { useAuth } from '@/context/AuthContext';
import { lazyPage } from './lazyPage';

const DashboardPage = lazyPage(() => import('@/features/dashboard/DashboardPage'), 'DashboardPage');
const StaffPage = lazyPage(() => import('@/features/staff/StaffPage'), 'StaffPage');
const InventoryPage = lazyPage(() => import('@/features/catalog/InventoryPage'), 'InventoryPage');
const CatalogPage = lazyPage(() => import('@/features/catalog/CatalogPage'), 'CatalogPage');
const AddProductPage = lazyPage(() => import('@/features/catalog/AddProductPage'), 'AddProductPage');
const ProductDetailPage = lazyPage(() => import('@/features/catalog/ProductDetailPage'), 'ProductDetailPage');
const CategoryList = lazyPage(() => import('@/features/catalog/components/CategoryList'), 'CategoryList');
const CollectionList = lazyPage(() => import('@/features/catalog/components/CollectionList'), 'CollectionList');
const CollectionProducts = lazyPage(() => import('@/features/catalog/components/CollectionProducts'), 'CollectionProducts');
const OrderList = lazyPage(() => import('@/features/sales/orders/OrderList'), 'OrderList');
const OrderDetail = lazyPage(() => import('@/features/sales/orders/OrderDetail'), 'OrderDetail');
const CRMPage = lazyPage(() => import('@/features/crm/CRMPage'), 'CRMPage');
const CustomerDetail = lazyPage(() => import('@/features/crm/components/CustomerDetail'), 'CustomerDetail');
const ReturnRequests = lazyPage(() => import('@/features/sales/returns/ReturnRequests'), 'ReturnRequests');
const ReturnApprovals = lazyPage(() => import('@/features/sales/returns/approvals/ReturnApprovals'), 'ReturnApprovals');
const PaymentRefundsPage = lazyPage(() => import('@/features/sales/payments/PaymentRefundsPage'), 'PaymentRefundsPage');
const AccountingPage = lazyPage(() => import('@/features/accounting/AccountingPage'), 'AccountingPage');
const TransactionDetail = lazyPage(() => import('@/features/accounting/cash-flow/TransactionDetail'), 'TransactionDetail');
const CampaignList = lazyPage(() => import('@/features/marketing/campaigns/CampaignList'), 'CampaignList');
const PriceListManager = lazyPage(() => import('@/features/marketing/price-lists/PriceListManager'), 'PriceListManager');
const BulkMessageSender = lazyPage(() => import('@/features/marketing/messaging/BulkMessageSender'), 'BulkMessageSender');
const StoreSettings = lazyPage(() => import('@/features/settings/general/StoreSettings'), 'StoreSettings');
const ReceiptDesigner = lazyPage(() => import('@/features/settings/printer/ReceiptDesigner'), 'ReceiptDesigner');
const UserProfile = lazyPage(() => import('@/features/settings/profile/UserProfile'), 'UserProfile');
const ShippingPage = lazyPage(() => import('@/features/shipping/ShippingPage'), 'ShippingPage');
const SuppliersPage = lazyPage(() => import('@/features/suppliers/SuppliersPage'), 'SuppliersPage');
const ReportsPage = lazyPage(() => import('@/features/reports/ReportsPage'), 'ReportsPage');
const CmsPage = lazyPage(() => import('@/features/cms/CmsPage'), 'CmsPage');
const PosPage = lazyPage(() => import('@/features/pos/PosPage'), 'PosPage');

const RequireAuth = ({ children }: { children: React.ReactElement }) => {
    const {
        isAuthenticated,
        isLoading,
        isRetryingAuth,
        authError,
        authErrorKind,
        retryAfterSeconds,
        retryAuth,
    } = useAuth();
    const location = useLocation();

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-background">
                <PageLoader />
            </div>
        );
    }

    if (authError) {
        return (
            <AuthConnectionError
                message={authError}
                kind={authErrorKind ?? 'connection'}
                retryAfterSeconds={retryAfterSeconds}
                isRetrying={isRetryingAuth}
                onRetry={() => {
                    void retryAuth();
                }}
            />
        );
    }

    if (!isAuthenticated) {
        return <Navigate to="/auth/login" state={{ from: location }} replace />;
    }

    return children;
};

export const AppRoutes = () => {
    return useRoutes([
        {
            path: '/auth',
            element: <AuthLayout />,
            children: [
                { path: 'login', element: <LoginPage /> },
            ],
        },
        {
            path: '/',
            element: (
                <RequireAuth>
                    <AdminLayout />
                </RequireAuth>
            ),
            children: [
                { index: true, element: <DashboardPage /> },
                { path: 'staff', element: <RequireRole allowedRoles={['admin']}><StaffPage /></RequireRole> },
                { path: 'inventory', element: <RequireRole allowedRoles={['admin', 'manager']}><InventoryPage /></RequireRole> },
                { path: 'catalog', element: <RequireRole allowedRoles={['admin', 'manager']}><CatalogPage /></RequireRole> },
                { path: 'catalog/new', element: <RequireRole allowedRoles={['admin', 'manager']}><AddProductPage /></RequireRole> },
                { path: 'catalog/:id/edit', element: <RequireRole allowedRoles={['admin', 'manager']}><AddProductPage /></RequireRole> },
                { path: 'catalog/:id', element: <RequireRole allowedRoles={['admin', 'manager']}><ProductDetailPage /></RequireRole> },
                { path: 'catalog/categories', element: <RequireRole allowedRoles={['admin', 'manager']}><CategoryList /></RequireRole> },
                { path: 'catalog/collections', element: <RequireRole allowedRoles={['admin', 'manager']}><CollectionList /></RequireRole> },
                { path: 'catalog/collections/:id/products', element: <RequireRole allowedRoles={['admin', 'manager']}><CollectionProducts /></RequireRole> },
                {
                    path: 'sales',
                    children: [
                        { path: 'orders', element: <RequireRole allowedRoles={['admin', 'manager', 'staff']}><OrderList /></RequireRole> },
                        { path: 'orders/:id', element: <RequireRole allowedRoles={['admin', 'manager', 'staff']}><OrderDetail /></RequireRole> },
                        { path: 'returns/approvals', element: <RequireRole allowedRoles={['admin', 'manager']}><ReturnApprovals /></RequireRole> },
                        { path: 'payment-refunds', element: <RequireRole allowedRoles={['admin', 'manager']}><PaymentRefundsPage /></RequireRole> },
                    ]
                },
                {
                    path: 'crm',
                    children: [
                        { index: true, element: <RequireRole allowedRoles={['admin', 'manager', 'staff']}><CRMPage /></RequireRole> },
                        { path: ':id', element: <RequireRole allowedRoles={['admin', 'manager', 'staff']}><CustomerDetail /></RequireRole> }
                    ]
                },
                { path: 'returns', element: <RequireRole allowedRoles={['admin', 'manager', 'staff']}><ReturnRequests /></RequireRole> },
                { path: 'accounting', element: <RequireRole allowedRoles={['admin', 'manager']}><AccountingPage /></RequireRole> },
                { path: 'accounting/transactions/:id', element: <RequireRole allowedRoles={['admin', 'manager']}><TransactionDetail /></RequireRole> },
                {
                    path: 'marketing',
                    children: [
                        { path: 'campaigns', element: <RequireRole allowedRoles={['admin', 'manager']}><CampaignList /></RequireRole> },

                        { path: 'price-lists', element: <RequireRole allowedRoles={['admin', 'manager']}><PriceListManager /></RequireRole> },
                        { path: 'bulk-messages', element: <RequireRole allowedRoles={['admin', 'manager']}><BulkMessageSender /></RequireRole> },
                    ]
                },
                {
                    path: 'settings',
                    children: [
                        { path: 'general', element: <RequireRole allowedRoles={['admin']}><StoreSettings /></RequireRole> },
                        { path: 'printer', element: <RequireRole allowedRoles={['admin']}><ReceiptDesigner /></RequireRole> },
                        { path: 'profile', element: <UserProfile /> }, // Everyone can see their profile
                    ]
                },
                // Additional routes mentioned in navigation
                { path: 'shipping', element: <RequireRole allowedRoles={['admin', 'manager']}><ShippingPage /></RequireRole> },
                { path: 'suppliers', element: <RequireRole allowedRoles={['admin', 'manager']}><SuppliersPage /></RequireRole> },
                { path: 'reports', element: <RequireRole allowedRoles={['admin', 'manager']}><ReportsPage /></RequireRole> },
                { path: 'cms', element: <RequireRole allowedRoles={['admin', 'manager']}><CmsPage /></RequireRole> }
            ],
        },
        {
            path: '/pos',
            element: (
                <RequireAuth>
                    <PosLayout />
                </RequireAuth>
            ),
            children: [
                { index: true, element: <PosPage /> }
            ]
        }
    ]);
};
