import { ComponentType } from 'react';
import { useNavigate, useParams } from 'react-router';
import { BackupSettingsContainer } from './BackupSettingsContainer';
import { ClaudeSettingsContainer } from './ClaudeSettingsContainer';
import { CurrencySettingsContainer } from './CurrencySettingsContainer';
import { RunnerSettingsContainer } from './RunnerSettingsContainer';
import { SecretSettingsContainer } from './SecretSettingsContainer';
import { SettingsPage } from './SettingsPage';
import { SettingsSection, settingsSectionFor } from './settingsSections';
import { SyncSettingsContainer } from './SyncSettingsContainer';
import { TargetAllocationSettingsContainer } from './TargetAllocationSettingsContainer';

const CONTENT: Record<SettingsSection, ComponentType> = {
  currency: CurrencySettingsContainer,
  allocation: TargetAllocationSettingsContainer,
  secrets: SecretSettingsContainer,
  runner: RunnerSettingsContainer,
  claude: ClaudeSettingsContainer,
  sync: SyncSettingsContainer,
  backup: BackupSettingsContainer,
};

export function SettingsContainer() {
  const navigate = useNavigate();
  const section = settingsSectionFor(useParams().section);
  const Content = CONTENT[section];
  return (
    <SettingsPage section={section} onSectionChange={id => navigate(`/settings/${id}`)}>
      <Content />
    </SettingsPage>
  );
}
