import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { I18nProvider } from "@/i18n";
import Index from "./pages/Index";
import AdminDiagnostics from "./pages/AdminDiagnostics";
import AuthPage from "./pages/Auth";
import NotFound from "./pages/NotFound";
import Founder from "./pages/Founder";
import WateringPage from "./pages/WateringPage";
import Premium from "./pages/Premium";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { FounderRoute } from "@/components/FounderRoute";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <I18nProvider>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Routes>
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/" element={<ProtectedRoute><Index /></ProtectedRoute>} />
              <Route path="/founder" element={<FounderRoute><Founder /></FounderRoute>} />
              <Route path="/admin/ai-diagnostics" element={<ProtectedRoute><AdminDiagnostics /></ProtectedRoute>} />
              <Route path="/watering" element={<ProtectedRoute><WateringPage /></ProtectedRoute>} />
              <Route path="/premium" element={<ProtectedRoute><Premium /></ProtectedRoute>} />
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </I18nProvider>
  </QueryClientProvider>
);

export default App;