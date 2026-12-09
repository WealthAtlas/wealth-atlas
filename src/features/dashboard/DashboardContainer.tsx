import { DashboardPage } from './DashboardPage';
import { useCurrency } from '@/ui/CurrencyContext';
import { useLoaded } from '@/ui/useLoaded';
import { Dashboard, DashboardService } from './DashboardService';
import { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router';

export function DashboardContainer() {
  const { converter, ratesAsOf } = useCurrency();
  const navigate = useNavigate();
  const dashboardService = useMemo(() => new DashboardService(), []);
  const [dashboard, reload, isLoading] = useLoaded<Dashboard | undefined>(
    useCallback(() => dashboardService.getDashboard(converter), [dashboardService, converter]),
    undefined,
    'dashboard'
  );

  return (
    <DashboardPage
      dashboard={dashboard}
      ratesAsOf={ratesAsOf}
      isLoading={isLoading}
      onRefresh={() => void reload()}
      onOpen={navigate}
    />
  );
}
