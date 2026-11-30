import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Wheat, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function LoginPage() {
  const { user, loading, authError, signInWithGoogle } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user && user.emailVerified) {
    return <Navigate to="/encomendas" replace />;
  }

  const handleLogin = async () => {
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <Wheat className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-900">Pão em Ordem</h1>
            <p className="text-xs text-stone-600">
              Gestão operacional de padaria · Cabo Verde
            </p>
          </div>
        </div>

        <p className="text-sm text-stone-700 leading-relaxed mb-6">
          Aceda com a sua conta Google para gerir encomendas, consolidação de produção, guias de
          remessa e entregas em cliente.
        </p>

        {authError && (
          <div
            role="alert"
            className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleLogin}
          disabled={loading || submitting}
          className="w-full min-h-[48px] px-5 py-3 bg-stone-900 hover:bg-stone-800 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
        >
          {submitting || loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>A entrar...</span>
            </>
          ) : (
            <span>Entrar com Google</span>
          )}
        </button>

        <p className="mt-5 text-xs text-stone-500 text-center">
          Os dados são isolados por utilizador autenticado.
        </p>
      </div>
    </div>
  );
}
