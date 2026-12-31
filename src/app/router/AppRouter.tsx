import { Navigate, Route, BrowserRouter as Router, Routes } from 'react-router';
import { MainContainer } from '../containers/MainContainer';
import { AssetDetailContainer, AssetsContainer, GoalsContainer } from '@/features/wealth';
import { DashboardContainer } from '@/features/dashboard';
import { ExpensesContainer } from '@/features/expense';
import { PlanContainer, PlanService } from '@/features/plan';
import { LogsContainer } from '@/features/logs';
import { LoanDetailContainer, LoansContainer } from '@/features/loan';
import { SettingsContainer } from '@/features/settings';

/** The plan's rules for the review on the Assets page: `wealth` may not read `plan` itself. */
const reviewRules = () => new PlanService().reviewRules();

export function AppRouter() {
  // Vite exposes the configured base as import.meta.env.BASE_URL; use it for GH Pages routing
  const basename = import.meta.env.BASE_URL || '/';
  return (
    <Router basename={basename}>
      <Routes>
        {/* Every page renders inside the shell; `navigation.tsx` names the same paths. */}
        <Route element={<MainContainer />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardContainer />} />
          <Route path="assets" element={<AssetsContainer reviewRules={reviewRules} />} />
          <Route path="assets/:id" element={<AssetDetailContainer />} />
          <Route path="expenses" element={<ExpensesContainer />} />
          <Route path="loans" element={<LoansContainer />} />
          <Route path="loans/:id" element={<LoanDetailContainer />} />
          <Route path="goals" element={<GoalsContainer />} />
          <Route path="plan" element={<PlanContainer />} />
          <Route path="logs" element={<LogsContainer />} />
          <Route path="settings" element={<SettingsContainer />} />
          <Route path="settings/:section" element={<SettingsContainer />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </Router>
  );
}
