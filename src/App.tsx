import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { lazy, Suspense } from "react";
import { I18nProvider } from "@/i18n";
import Index from "./pages/Index";
import AuthPage from "./pages/Auth";
import NotFound from "./pages/NotFound";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ThemeProvider } from "@/components/ThemeProvider";
import PublicLanding from "./pages/PublicLanding";

// Lazy-load heavy, non-critical routes so they don't inflate the initial bundle.
// Index (main app) and Auth (entry) stay in the critical chunk.
const WateringPage = lazy(() => import("./pages/WateringPage"));


const ExplorePage = lazy(() => import("./pages/Explore"));
const PeoplePage = lazy(() => import("./pages/People"));
const MessagesPage = lazy(() => import("./pages/Messages"));
const UserPublicProfilePage = lazy(() => import("./pages/UserPublicProfile"));
const ExchangePage = lazy(() => import("./pages/Exchange"));

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <I18nProvider>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} storageKey="orchia-theme">
        <AuthProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <Suspense fallback={null}>
                <Routes>
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/" element={<PublicLanding />} />
                <Route path="/app" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                <Route path="/collection" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                <Route path="/community" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                <Route path="/marketplace" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                <Route path="/settings" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                <Route path="/watering" element={<ProtectedRoute><WateringPage /></ProtectedRoute>} />
                

                <Route path="/explore" element={<ProtectedRoute><ExplorePage /></ProtectedRoute>} />
                <Route path="/people" element={<ProtectedRoute><PeoplePage /></ProtectedRoute>} />
                <Route path="/messages" element={<ProtectedRoute><MessagesPage /></ProtectedRoute>} />
                <Route path="/exchange" element={<ProtectedRoute><ExchangePage /></ProtectedRoute>} />
                <Route path="/u/:nickname" element={<ProtectedRoute><UserPublicProfilePage /></ProtectedRoute>} />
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
