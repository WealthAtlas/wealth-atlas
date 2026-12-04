import { Navigate, Route, BrowserRouter as Router, Routes } from 'react-router-dom';
import { MainContainer } from '../containers/MainContainer';
import { AssetDetailContainer } from '../containers/assets/AssetDetailContainer';
import { AssetsContainer } from '../containers/assets/AssetsContainer';
import { DashboardContainer } from '../containers/dashboard/DashboardContainer';
import { ExpensesContainer } from '../containers/expense/ExpensesContainer';
import { GoalsContainer } from '../containers/goal/GoalsContainer';
import { ImportContainer } from '../containers/import/ImportContainer';
import { DecisionJournalContainer } from '../containers/journal/DecisionJournalContainer';
import { LoanDetailContainer } from '../containers/loan/LoanDetailContainer';
import { LoansContainer } from '../containers/loan/LoansContainer';
import { SettingsContainer } from '../containers/settings/SettingsContainer';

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
          <Route path="assets" element={<AssetsContainer />} />
          <Route path="assets/:id" element={<AssetDetailContainer />} />
          <Route path="expenses" element={<ExpensesContainer />} />
          <Route path="loans" element={<LoansContainer />} />
          <Route path="loans/:id" element={<LoanDetailContainer />} />
          <Route path="goals" element={<GoalsContainer />} />
          <Route path="journal" element={<DecisionJournalContainer />} />
          <Route path="import" element={<ImportContainer />} />
          <Route path="settings" element={<SettingsContainer />} />
          <Route path="settings/:section" element={<SettingsContainer />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </Router>
  );
}
