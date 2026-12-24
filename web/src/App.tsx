import { Navigate, Outlet, Route, Routes } from 'react-router';
import { useAuth } from './auth/AuthContext';
import { AuthProvider } from './auth/AuthProvider';
import { type Role, ROLES } from './auth/roles';
import { DemoProvider } from './demo/DemoProvider';
import { AdminPage } from './pages/AdminPage';
import { BookingPage } from './pages/BookingPage';
import { CodesPage } from './pages/CodesPage';
import { GuestPage } from './pages/GuestPage';
import { KitchenPage } from './pages/KitchenPage';
import { LoginPage } from './pages/LoginPage';
import { MenuPage } from './pages/MenuPage';
import { MessagePage } from './pages/MessagePage';
import { PlatformPage } from './pages/PlatformPage';
import { ReservationPage } from './pages/ReservationPage';
import { ReservationsPage } from './pages/ReservationsPage';
import { StaffPage } from './pages/StaffPage';
import { StatusPage } from './pages/StatusPage';
import { TablesPage } from './pages/TablesPage';
import { WaiterPage } from './pages/WaiterPage';

/** Only decides what to show. The API checks the role again before it sends any data. */
function OnlyFor({ role }: { role: Role }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) {
    return (
      <MessagePage
        title="This page isn’t for your role"
        message={`You are signed in as ${user.name} (${ROLES[user.role].label}).`}
      />
    );
  }
  return <Outlet />;
}

function Home() {
  const { user } = useAuth();
  return <Navigate to={user ? ROLES[user.role].home : '/login'} replace />;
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
        <Route path="/book/:slug" element={<BookingPage />} />
        <Route path="/reservation/:token" element={<ReservationPage />} />
        <Route element={<WithAuth />}>
          <Route index element={<Home />} />
          <Route path="/login" element={<LoginPage />} />
          <Route element={<OnlyFor role="SUPER_ADMIN" />}>
            <Route path="/platform" element={<PlatformPage />} />
          </Route>
          <Route element={<OnlyFor role="RESTAURANT_ADMIN" />}>
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/admin/menu" element={<MenuPage />} />
            <Route path="/admin/tables" element={<TablesPage />} />
            <Route path="/admin/codes" element={<CodesPage />} />
            <Route path="/admin/reservations" element={<ReservationsPage />} />
            <Route path="/admin/staff" element={<StaffPage />} />
          </Route>
          <Route element={<OnlyFor role="WAITER" />}>
            <Route path="/waiter" element={<WaiterPage />} />
          </Route>
          <Route element={<OnlyFor role="KITCHEN" />}>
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
