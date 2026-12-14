import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense } from "react";
import { I18nProvider, useTranslation } from "@/i18n";
import AuthPage from "./pages/Auth";
import NotFound from "./pages/NotFound";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ThemeProvider } from "@/components/ThemeProvider";
import PublicLanding from "./pages/PublicLanding";
import { AdminPanel } from "@/components/AdminPanel";

// Keep public landing and auth lightweight; load the authenticated app and secondary routes on demand.
const IndexPage = lazy(() => import("./pages/Index"));
const WateringPage = lazy(() => import("./pages/WateringPage"));


const ExplorePage = lazy(() => import("./pages/Explore"));
const PeoplePage = lazy(() => import("./pages/People"));
const MessagesPage = lazy(() => import("./pages/Messages"));
const UserPublicProfilePage = lazy(() => import("./pages/UserPublicProfile"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

const RouteLoading = () => {
  const { language } = useTranslation();
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-live="polite">
      <div className="flex items-center gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--visual-glass)] px-5 py-4 text-sm text-[var(--text-muted)] shadow-lg">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--accent-warm)] border-t-transparent" />
        <span>{language === 'ru' ? 'Загрузка раздела…' : 'Loading section…'}</span>
      </div>
    </div>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <I18nProvider>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} storageKey="orchia-theme">
        <AuthProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <Suspense fallback={<RouteLoading />}>
                <Routes>
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/admin" element={<div className="min-h-screen bg-[#07130f] p-4 text-white sm:p-8"><div className="mx-auto max-w-5xl"><AdminPanel /></div></div>} />
                <Route path="/" element={<PublicLanding />} />
                <Route path="/app" element={<ProtectedRoute><IndexPage /></ProtectedRoute>} />
                <Route path="/collection" element={<ProtectedRoute><IndexPage /></ProtectedRoute>} />
                <Route path="/community" element={<ProtectedRoute><IndexPage /></ProtectedRoute>} />
                <Route path="/marketplace" element={<ProtectedRoute><IndexPage /></ProtectedRoute>} />
                <Route path="/settings" element={<ProtectedRoute><IndexPage /></ProtectedRoute>} />
                <Route path="/watering" element={<ProtectedRoute><WateringPage /></ProtectedRoute>} />
                

                <Route path="/explore" element={<ProtectedRoute><ExplorePage /></ProtectedRoute>} />
                <Route path="/people" element={<ProtectedRoute><PeoplePage /></ProtectedRoute>} />
                <Route path="/messages" element={<ProtectedRoute><MessagesPage /></ProtectedRoute>} />
                <Route path="/exchange" element={<ProtectedRoute><Navigate to="/marketplace" replace /></ProtectedRoute>} />
                <Route path="/u/id/:userId" element={<UserPublicProfilePage />} />
                <Route path="/u/:nickname" element={<UserPublicProfilePage />} />
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </TooltipProvider>
        </AuthProvider>
      </ThemeProvider>
    </I18nProvider>
  </QueryClientProvider>
);

export default App;
