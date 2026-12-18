import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import updaterPackage from 'electron-updater';

const { autoUpdater } = updaterPackage;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * In-app updater built on electron-updater (GitHub Releases provider).
 * - checks the latest.yml from the project's GitHub releases,
 * - downloads the new installer in the background (sha512 verified by electron-updater),
 * - installs on request via quitAndInstall() and relaunches.
 * FORMA_UPDATE_MOCK=downloaded:9.9.9 simulates the flow for UI tests (no network, no install).
 */
export function createUpdater({ onState, onBeforeQuit, log }) {
  let state = { status: 'idle' };
  const set = (next) => { state = next; onState(state); };
  const mockSpec = process.env.FORMA_UPDATE_MOCK || '';
  const mockMode = mockSpec.split(':')[0];
  const mockVersion = mockSpec.split(':')[1] || '9.9.9';

  if (mockMode) {
    const check = async () => {
      set({ status: 'checking' });
      await delay(180);
      if (mockMode === 'error') return set({ status: 'error', message: '업데이트 서버에 연결하지 못했습니다. 네트워크를 확인해 주세요.' });
      if (mockMode === 'not-available') return set({ status: 'not-available' });
      set({ status: 'available', version: mockVersion, percent: 0 });
      if (mockMode === 'available') return;
      await delay(180); set({ status: 'downloading', version: mockVersion, percent: 42 });
      await delay(220); set({ status: 'downloading', version: mockVersion, percent: 86 });
      await delay(180); set({ status: 'downloaded', version: mockVersion, percent: 100 });
    };
    return {
      mock: true,
      snapshot: () => state,
      check: () => check().catch(() => state),
      install: () => { set({ status: 'not-available' }); },
    };
  }

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.logger = {
    info: (...args) => log?.(`[updater] ${args.join(' ')}`),
    warn: (...args) => log?.(`[updater] ${args.join(' ')}`),
    error: (...args) => log?.(`[updater] ${args.join(' ')}`),
    debug: () => {},
  };

  try {
    const configPath = path.join(process.resourcesPath || '', 'app-update.yml');
    if (!app.isPackaged || !fs.existsSync(configPath)) {
      autoUpdater.setFeedURL({ provider: 'github', owner: 'SbEnChOi', repo: 'forma-converter' });
    }
  } catch (error) { log?.(`[updater] feed config: ${error}`); }

  autoUpdater.on('checking-for-update', () => set({ status: 'checking' }));
  autoUpdater.on('update-available', (info) => set({ status: 'available', version: info?.version || state.version, percent: 0 }));
  autoUpdater.on('download-progress', (progress) => set({
    status: 'downloading',
    version: state.version,
    percent: Math.max(0, Math.min(100, Math.round(Number(progress?.percent) || 0))),
  }));
  autoUpdater.on('update-downloaded', (info) => set({ status: 'downloaded', version: info?.version || state.version, percent: 100 }));
  autoUpdater.on('update-not-available', () => set({ status: 'not-available' }));
  autoUpdater.on('error', (error) => {
    log?.(`[updater] ${error?.stack || error}`);
    if (state.status !== 'downloaded') {
      set({ status: 'error', message: '업데이트를 확인하지 못했습니다. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.' });
    }
  });
  autoUpdater.on('before-quit-for-update', () => onBeforeQuit?.());

  return {
    mock: false,
    snapshot: () => state,
    check: async () => {
      if (['checking', 'downloading', 'available'].includes(state.status)) return state;
      set({ status: 'checking' });
      try { await autoUpdater.checkForUpdates(); }
      catch (error) {
        log?.(`[updater] ${error?.stack || error}`);
        if (['checking', 'available', 'downloading'].includes(state.status)) {
          set({ status: 'error', message: '업데이트를 확인하지 못했습니다. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.' });
        }
      }
      return state;
    },
    install: () => {
      if (state.status !== 'downloaded') return;
      setImmediate(() => autoUpdater.quitAndInstall(true, true));
    },
  };
}
