import { Navigate, Outlet, Route, Routes } from 'react-router';
import { useAuth } from './auth/AuthContext';
import { AuthProvider } from './auth/AuthProvider';
import { type Role, ROLES } from './auth/roles';
import { DemoProvider } from './demo/DemoProvider';
import { LandingPage } from './landing/LandingPage';
import { AdminPage } from './pages/AdminPage';
import { BillingPage } from './pages/BillingPage';
import { BookingPage } from './pages/BookingPage';
import { CodesPage } from './pages/CodesPage';
import { GuestPage } from './pages/GuestPage';
import { KitchenPage } from './pages/KitchenPage';
import { LoginPage } from './pages/LoginPage';
import { MenuPage } from './pages/MenuPage';
import { MessagePage } from './pages/MessagePage';
import { PlatformPage } from './pages/PlatformPage';
import { ReceiptPage } from './pages/ReceiptPage';
import { ReportsPage } from './pages/ReportsPage';
import { ReservationPage } from './pages/ReservationPage';
import { ReservationsPage } from './pages/ReservationsPage';
import { RestaurantPage } from './pages/RestaurantPage';
import { ReviewsPage } from './pages/ReviewsPage';
import { RoomPage } from './pages/RoomPage';
import { RoomsPage } from './pages/RoomsPage';
import { StaffPage } from './pages/StaffPage';
import { StatusPage } from './pages/StatusPage';
import { StayPage } from './pages/StayPage';
import { StaysPage } from './pages/StaysPage';
import { TablesPage } from './pages/TablesPage';
import { WaiterPage } from './pages/WaiterPage';

/** Only decides what to show. The API checks the role again before it sends any data. */
function OnlyFor({ roles }: { roles: Role[] }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) {
    return (
      <MessagePage
        title="This page isn’t for your role"
        message={`You are signed in as ${user.name} (${ROLES[user.role].label}).`}
      />
    );
  }
  return <Outlet />;
}

function WithAuth() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}

export function App() {
  return (
    <DemoProvider>
      <Routes>
        {/* Must work even when the API does not, so it stays outside sign-in. */}
        <Route path="/status" element={<StatusPage />} />
        <Route path="/t/:token" element={<GuestPage />} />
        <Route path="/room/:token" element={<RoomPage />} />
        <Route path="/r/:slug" element={<RestaurantPage />} />
        <Route path="/book/:slug" element={<BookingPage />} />
        <Route path="/reservation/:token" element={<ReservationPage />} />
        <Route path="/stays" element={<StaysPage />} />
        <Route path="/stay/:token" element={<StayPage />} />
        <Route element={<WithAuth />}>
          <Route index element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route element={<OnlyFor roles={['SUPER_ADMIN']} />}>
            <Route path="/platform" element={<PlatformPage />} />
          </Route>
          <Route element={<OnlyFor roles={['RESTAURANT_ADMIN']} />}>
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/admin/menu" element={<MenuPage />} />
            <Route path="/admin/tables" element={<TablesPage />} />
            <Route path="/admin/codes" element={<CodesPage />} />
            <Route path="/admin/reservations" element={<ReservationsPage />} />
            <Route path="/admin/rooms" element={<RoomsPage />} />
            <Route path="/admin/reviews" element={<ReviewsPage />} />
            <Route path="/admin/staff" element={<StaffPage />} />
            <Route path="/admin/billing" element={<BillingPage />} />
            <Route path="/admin/reports" element={<ReportsPage />} />
          </Route>
          <Route element={<OnlyFor roles={['WAITER', 'RESTAURANT_ADMIN']} />}>
            <Route path="/receipt/:id" element={<ReceiptPage />} />
          </Route>
          <Route element={<OnlyFor roles={['WAITER']} />}>
            <Route path="/waiter" element={<WaiterPage />} />
          </Route>
          <Route element={<OnlyFor roles={['KITCHEN']} />}>
            <Route path="/kitchen" element={<KitchenPage />} />
          </Route>
          <Route
            path="*"
            element={
              <MessagePage
                title="Page not found"
                message="This address doesn’t lead anywhere in DineFlow."
              />
            }
          />
        </Route>
      </Routes>
    </DemoProvider>
  );
}
