import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './contexts/AuthContext';
import { ClientsPage } from './pages/ClientsPage';
import { DeliveryNotesPage } from './pages/DeliveryNotesPage';
import { LoginPage } from './pages/LoginPage';
import { MorePage } from './pages/MorePage';
import { OrdersPage } from './pages/OrdersPage';
import { DeliveriesPlaceholderPage } from './pages/PlaceholderPages';
import { ProductionPage } from './pages/ProductionPage';
import { ProductsPage } from './pages/ProductsPage';

function ProtectedShell({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/encomendas"
              element={
                <ProtectedShell>
                  <OrdersPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/producao"
              element={
                <ProtectedShell>
                  <ProductionPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/guias"
              element={
                <ProtectedShell>
                  <DeliveryNotesPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/entregas"
              element={
                <ProtectedShell>
                  <DeliveriesPlaceholderPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/mais"
              element={
                <ProtectedShell>
                  <MorePage />
                </ProtectedShell>
              }
            />
            <Route
              path="/mais/clientes"
              element={
                <ProtectedShell>
                  <ClientsPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/mais/produtos"
              element={
                <ProtectedShell>
                  <ProductsPage />
                </ProtectedShell>
              }
            />

            <Route path="/" element={<Navigate to="/encomendas" replace />} />
            <Route path="*" element={<Navigate to="/encomendas" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
