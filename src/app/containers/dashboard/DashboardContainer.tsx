import { DashboardPage } from '@/app/components/pages/DashboardPage';
import { useCurrency } from '@/app/components/providers/CurrencyContext';
import { useLoaded } from '@/app/utils/useLoaded';
import { Dashboard, DashboardService } from '@/domain/services/DashboardService';
import { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

export function DashboardContainer() {
  const { converter } = useCurrency();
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
      isLoading={isLoading}
      onRefresh={() => void reload()}
      onOpen={navigate}
    />
  );
}
