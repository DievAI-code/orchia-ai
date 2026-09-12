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
import { FounderRoute } from "@/components/FounderRoute";
import { ThemeProvider } from "@/components/ThemeProvider";

// Lazy-load heavy, non-critical routes so they don't inflate the initial bundle.
// Index (main app) and Auth (entry) stay in the critical chunk.
const AdminDiagnostics = lazy(() => import("./pages/AdminDiagnostics"));
const Founder = lazy(() => import("./pages/Founder"));
const WateringPage = lazy(() => import("./pages/WateringPage"));


const ExplorePage = lazy(() => import("./pages/Explore"));
const MessagesPage = lazy(() => import("./pages/Messages"));
const UserPublicProfilePage = lazy(() => import("./pages/UserPublicProfile"));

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
                <Route path="/" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                <Route path="/collection" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                <Route path="/community" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                <Route path="/marketplace" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                <Route path="/settings" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                <Route path="/founder" element={<FounderRoute><Founder /></FounderRoute>} />
                <Route path="/admin/ai-diagnostics" element={<FounderRoute><AdminDiagnostics /></FounderRoute>} />
                <Route path="/watering" element={<ProtectedRoute><WateringPage /></ProtectedRoute>} />
                

                <Route path="/explore" element={<ProtectedRoute><ExplorePage /></ProtectedRoute>} />
                <Route path="/messages" element={<ProtectedRoute><MessagesPage /></ProtectedRoute>} />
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
