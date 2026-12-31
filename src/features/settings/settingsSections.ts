/** `/settings/:section`, in the order the section list shows them; the first is the default. */
export const SETTINGS_SECTIONS = [
  { id: 'currency', label: 'Currencies' },
  { id: 'allocation', label: 'Target allocation' },
  { id: 'secrets', label: 'Secrets' },
  // The same in Stock Baskets from here on.
  { id: 'runner', label: 'Runner' },
  { id: 'claude', label: 'Claude' },
  { id: 'sync', label: 'Sync' },
  { id: 'backup', label: 'Backup' },
] as const;

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]['id'];

export function settingsSectionFor(param: string | undefined): SettingsSection {
  return SETTINGS_SECTIONS.find(section => section.id === param)?.id ?? SETTINGS_SECTIONS[0].id;
}
