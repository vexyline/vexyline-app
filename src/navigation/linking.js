/**
 * WEB ADDRESSES (round 68): readable paths for every screen of the web app — /rooms, /library,
 * /settings/models, /rooms/<id>, /library/<entry id> … — instead of the navigator's route names
 * (/Tabs/Notebook). Only the web uses them (the phone has no address bar); routes not listed get
 * their own name in kebab-case. Room and entry addresses can be shared and opened directly.
 */
import { Platform } from 'react-native';

const settings = {
  SettingsMain: '',
  SettingsGeneral: 'general',
  SettingsModels: 'models',
  SettingsModelsKind: 'models/:kind',
  SettingsGguf: 'gguf',
  SettingsProviders: 'providers',
  SettingsMachine: 'machines/:machineId',
  SettingsMachinesProjects: 'machines-and-projects',
  SettingsAccount: 'account',
  SettingsEncryption: 'encryption',
  SettingsCloud: 'cloud',
  SettingsPrivacy: 'privacy',
  SettingsKeys: 'keys',
  SettingsRoles: 'roles',
  SettingsSkills: 'skills',
  SettingsUnderTheHood: 'under-the-hood',
  SettingsJobs: 'jobs',
  SettingsServers: 'servers',
  SettingsConnections: 'connections',
  SettingsDevices: 'devices',
  SettingsMcp: 'mcp',
  SettingsMcpEdit: 'mcp/edit',
  SettingsData: 'data',
  SettingsAbout: 'about',
  SettingsNotifications: 'notifications',
  SettingsAccessibility: 'accessibility',
  SettingsBlocked: 'blocked',
  SettingsAppLock: 'app-lock',
  SettingsTranslation: 'translation',
  ConnectionEditor: 'connections/edit',
  ServerPeople: 'server/people',
  ServerMembers: 'server/members',
  ServerRoles: 'server/roles',
  ServerProviders: 'server/providers',
  ServerMachinesProjects: 'server/machines-and-projects',
  ServerMcp: 'server/mcp',
  ServerAssistantEdit: 'server/assistant',
  ServerRouting: 'server/routing',
  HostKeys: 'host-keys',
  ServerAssistants: 'server/assistants',
  ServerBans: 'server/bans',
  SettingsAutonomy: 'autonomy',
  SettingsApprovals: 'approvals',
};

export const linkingConfig = {
  screens: {
    // The app (signed in or a guest)
    Tabs: {
      path: '',
      screens: {
        // initialRouteName (round 77): a page opened by its address (or reloaded) has the section's
        // main screen under it — Back went to Rooms instead of Settings.
        Home: {
          path: 'rooms',
          initialRouteName: 'HomeMain',
          screens: {
            HomeMain: '',
            NewRoom: 'new',
            JoinRoom: 'join',
            CloudLogin: 'cloud/sign-in',
            CloudRegister: 'cloud/create-account',
            CreateServer: 'servers/new',
            CreateSpace: 'spaces/new',
            SpaceSettings: 'spaces/settings',
            Autonomy: 'autonomy',
            Approvals: 'approvals',
          },
        },
        Notebook: {
          path: 'library',
          initialRouteName: 'NotebookMain',
          screens: { NotebookMain: '', Artifact: 'entry/:artifactId', Jobs: 'jobs', AssistantNotes: 'notes' },
        },
        Wallet: { path: 'wallet', initialRouteName: 'WalletMain', screens: { WalletMain: '' } },
        Settings: { path: 'settings', initialRouteName: 'SettingsMain', screens: settings },
      },
    },
    Room: 'rooms/:roomId',
    Call: 'rooms/:roomId/call',
    AssistantEditor: 'assistants/edit',
    NotesAbout: 'assistants/:assistantId/notes',
    ArtifactView: 'library/:artifactId',
    // Round 87: a link someone shared — opens for anyone (a visitor becomes a guest).
    Shared: 'shared/:token',
    Projects: 'projects',
    Goals: 'goals',
    JobsView: 'jobs',
    SkillEdit: 'skills/edit',
    // Before signing in
    Landing: 'welcome',
    Login: 'sign-in',
    Register: 'create-account',
    Onboarding: 'start',
  },
};

/** The NavigationContainer `linking` prop: on the web only. */
export const linking = Platform.OS === 'web'
  ? { prefixes: [], config: linkingConfig, enabled: true }
  : undefined;

/** Every path of the config, flattened — for tests. Pure. */
export function allPaths(cfg = linkingConfig, base = '') {
  const out = [];
  for (const [name, v] of Object.entries(cfg.screens || {})) {
    const p = typeof v === 'string' ? v : v.path ?? '';
    const full = [base, p].filter(Boolean).join('/');
    out.push([name, `/${full}`]);
    if (typeof v === 'object' && v.screens) out.push(...allPaths(v, full));
  }
  return out;
}
