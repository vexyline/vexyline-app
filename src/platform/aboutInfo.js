/**
 * WHAT "ABOUT" SAYS, PER PLATFORM (round 73). The phone apps show the installed app (version code,
 * React Native, the JavaScript engine, the app ID); the web app has none of that — it shows the
 * browser it runs in, the address it was opened from and how its data is kept. Each platform has its
 * own list here, so a new one (desktop) adds its rows in one place.
 *
 *   aboutRows({ platform, t, build, schema, app, rn, hermes, osVersion, web }) → [[icon, label, value]]
 *
 * Pure: everything it reads is passed in (tests call it with made-up values).
 */

/** "Chrome 131", "Firefox 133", "Safari 18", "Edge 131" from a user agent; '' when unknown. */
export function browserName(ua = '') {
  const m = (re) => ua.match(re)?.[1]?.split('.')[0];
  if (m(/Edg\/([\d.]+)/)) return `Edge ${m(/Edg\/([\d.]+)/)}`;
  if (m(/OPR\/([\d.]+)/)) return `Opera ${m(/OPR\/([\d.]+)/)}`;
  if (m(/Firefox\/([\d.]+)/)) return `Firefox ${m(/Firefox\/([\d.]+)/)}`;
  if (m(/(?:Chrome|CriOS)\/([\d.]+)/)) return `Chrome ${m(/(?:Chrome|CriOS)\/([\d.]+)/)}`;
  if (/Safari\//.test(ua) && m(/Version\/([\d.]+)/)) return `Safari ${m(/Version\/([\d.]+)/)}`;
  return '';
}

/** "Windows", "macOS", "Android", "iOS", "Linux", "ChromeOS" from a user agent; '' when unknown. */
export function systemName(ua = '') {
  if (/Android/.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/.test(ua)) return 'iOS';
  if (/CrOS/.test(ua)) return 'ChromeOS';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Mac OS X|Macintosh/.test(ua)) return 'macOS';
  if (/Linux/.test(ua)) return 'Linux';
  return '';
}

const OS_NAMES = { ios: 'iOS', android: 'Android', web: 'Web', windows: 'Windows', macos: 'macOS' };

export function aboutRows({ platform, t, build = {}, schema, app = {}, rn = null, hermes = false, osVersion = '', web = {} }) {
  const common = [
    ['git-commit', t('about.buildRow', 'Build'), `${build.commit && build.commit !== 'unknown' ? build.commit : '—'}${build.builtAt ? ` · ${new Date(build.builtAt).toLocaleDateString()}` : ''}`],
    ['database', t('about.schema', 'Database schema'), `v${schema}`],
  ];
  if (platform === 'web') {
    return [
      ['tag', t('about.version', 'Version'), build.version || '—'],
      ['globe', t('about.webApp', 'Edition'), t('about.webAppValue', 'Web app')],
      ...common,
      ['compass', t('about.browser', 'Browser'), [browserName(web.ua), systemName(web.ua)].filter(Boolean).join(' · ') || '—'],
      ['link', t('about.address', 'Opened from'), web.origin || '—'],
      ['hard-drive', t('about.webStorage', 'Data kept'), web.persisted
        ? t('about.webStorageKept', 'In this browser, kept until you clear it')
        : t('about.webStorageBest', 'In this browser — it may clear it when space runs low')],
    ];
  }
  const code = app.buildVersion || build.androidVersionCode || build.iosBuildNumber;
  const version = app.version || build.version || '—';
  return [
    ['tag', t('about.version', 'Version'), code ? `${version} (${code})` : version],
    ['download', t('about.installed', 'Installed or updated'), app.updatedAt ? new Date(app.updatedAt).toLocaleString() : '—'],
    ...common,
    ['box', 'Expo SDK', build.expoSdk || '—'],
    ['code', 'React Native', rn ? `${rn.major}.${rn.minor}.${rn.patch}` : '—'],
    ['cpu', t('about.engine', 'JavaScript engine'), hermes ? 'Hermes' : 'JSC'],
    ['smartphone', t('about.system', 'System'), `${OS_NAMES[platform] || platform} ${osVersion}`.trim()],
    ...(app.id ? [['package', t('about.appId', 'App ID'), app.id]] : []),
  ];
}
