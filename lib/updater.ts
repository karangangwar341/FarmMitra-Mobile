import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';

export const GITHUB_LATEST_RELEASE_API =
  'https://api.github.com/repos/karangangwar341/FarmMitra-Mobile/releases/latest';
export const GITHUB_RELEASES_URL =
  'https://github.com/karangangwar341/FarmMitra-Mobile/releases';

export interface AppReleaseInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  releaseNotes: string;
  apkUrl: string | null;
  apkSize: number;
  htmlUrl: string;
}

export function getInstalledVersion(): string {
  return Constants.expoConfig?.version || '1.3.0';
}

export function compareVersions(a: string, b: string): number {
  const cleanA = a.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const cleanB = b.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const maxLen = Math.max(cleanA.length, cleanB.length, 3);
  for (let i = 0; i < maxLen; i++) {
    const va = cleanA[i] || 0;
    const vb = cleanB[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export async function checkForGithubUpdate(): Promise<AppReleaseInfo | null> {
  const currentVersion = getInstalledVersion();
  const res = await fetch(GITHUB_LATEST_RELEASE_API, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'FarmMitra-Mobile-Updater',
    },
  });

  if (!res.ok) {
    return null;
  }

  const data = await res.json();
  const rawTag = (data.tag_name || '').toString();
  const latestVersion = rawTag.replace(/^v/i, '') || currentVersion;
  const apkAsset = Array.isArray(data.assets)
    ? data.assets.find(
        (a: any) =>
          typeof a?.name === 'string' &&
          a.name.toLowerCase().endsWith('.apk') &&
          (!a.state || a.state === 'uploaded')
      )
    : undefined;

  const hasUpdate = compareVersions(latestVersion, currentVersion) > 0 && Boolean(apkAsset?.browser_download_url);

  return {
    hasUpdate,
    currentVersion,
    latestVersion,
    releaseName: data.name || `FarmMitra v${latestVersion}`,
    releaseNotes: (data.body || '').toString().trim(),
    apkUrl: apkAsset?.browser_download_url || null,
    apkSize: Number(apkAsset?.size) || 0,
    htmlUrl: data.html_url || GITHUB_RELEASES_URL,
  };
}

export async function downloadAndInstallApk(
  release: AppReleaseInfo,
  onProgress?: (percent: number) => void
): Promise<'launched' | 'fallback_browser'> {
  if (!release.apkUrl || Platform.OS !== 'android') {
    await Linking.openURL(release.htmlUrl || GITHUB_RELEASES_URL);
    return 'fallback_browser';
  }

  try {
    const destFile = new File(Paths.cache, `FarmMitra-v${release.latestVersion}.apk`);
    const downloaded = await File.downloadFileAsync(release.apkUrl, destFile, {
      idempotent: true,
      onProgress: ({ bytesWritten, totalBytes }) => {
        const denom = totalBytes > 0 ? totalBytes : release.apkSize;
        if (denom > 0 && onProgress) {
          onProgress(Math.min(100, Math.round((bytesWritten / denom) * 100)));
        }
      },
    });

    if (release.apkSize > 0 && downloaded.size > 0 && downloaded.size !== release.apkSize) {
      throw new Error(`Incomplete APK download (${downloaded.size}/${release.apkSize})`);
    }

    onProgress?.(100);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: downloaded.contentUri,
      flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
      type: 'application/vnd.android.package-archive',
    });
    return 'launched';
  } catch {
    await Linking.openURL(release.apkUrl || release.htmlUrl || GITHUB_RELEASES_URL);
    return 'fallback_browser';
  }
}
