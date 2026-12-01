import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNativeAppPlatform } from './nativeBackgroundGps';

export const SHARED_APP_URL =
  'https://ais-pre-653l2ubzqpqmu2dxbjlvxo-185442198885.asia-southeast1.run.app';
export const DEV_APP_URL =
  'https://ais-dev-653l2ubzqpqmu2dxbjlvxo-185442198885.asia-southeast1.run.app';
export const NATIVE_AUTH_CALLBACK_BASE = 'jp.ahg.chronolog://auth';
export const NATIVE_AUTH_STATE_KEY = 'chronolog_native_auth_state';

interface NativeAuthBridgePlugin {
  openExternalBrowser(options: { url: string }): Promise<void>;
  consumePendingAuthUrl(): Promise<{ url: string | null }>;
  addListener(
    eventName: 'nativeAuthCallback',
    listenerFunc: (data: { url: string }) => void
  ): Promise<PluginListenerHandle>;
}

const NativeAuthBridge = registerPlugin<NativeAuthBridgePlugin>('NativeAuthBridge');

export interface ParsedNativeAuthPayload {
  state: string;
  idToken: string;
  accessToken: string;
  error: string;
}

export function generateNativeAuthNonce(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // fallback below
  }
  return `nat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function buildNativeBrowserAuthUrl(mode: 'shared' | 'dev' = 'shared'): {
  url: string;
  state: string;
} {
  const state = generateNativeAuthNonce();
  try {
    localStorage.setItem(NATIVE_AUTH_STATE_KEY, state);
  } catch {
    // ignore storage failures
  }
  const base = mode === 'dev' ? DEV_APP_URL : SHARED_APP_URL;
  const url = `${base}/?nativeAuthState=${encodeURIComponent(state)}`;
  return { url, state };
}

export async function openExternalBrowserForAuth(url: string): Promise<void> {
  if (isNativeAppPlatform()) {
    try {
      await NativeAuthBridge.openExternalBrowser({ url });
      return;
    } catch (err) {
      console.warn('NativeAuthBridge.openExternalBrowser fallback:', err);
    }
  }

  // Fallback for iOS or non-Android-plugin environment: trigger an external anchor click
  if (typeof document !== 'undefined') {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}

export async function consumePendingNativeAuthUrl(): Promise<string | null> {
  if (!isNativeAppPlatform()) return null;
  try {
    const res = await NativeAuthBridge.consumePendingAuthUrl();
    return res?.url || null;
  } catch {
    return null;
  }
}

export async function subscribeNativeAuthCallback(
  onUrl: (url: string) => void
): Promise<() => void> {
  if (!isNativeAppPlatform()) {
    return () => {};
  }

  let handle: PluginListenerHandle | null = null;
  let disposed = false;

  try {
    handle = await NativeAuthBridge.addListener('nativeAuthCallback', (data) => {
      if (!disposed && data?.url) {
        onUrl(data.url);
      }
    });
    if (disposed && handle) {
      void handle.remove();
      handle = null;
    }
  } catch {
    // Plugin might not exist on iOS/older builds; visibility/manual fallback remains active
  }

  return () => {
    disposed = true;
    if (handle) {
      void handle.remove();
      handle = null;
    }
  };
}

export function parseNativeAuthCallbackPayload(rawInput: string): ParsedNativeAuthPayload | null {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return null;

  try {
    // Support full deep-link URL (`jp.ahg.chronolog://auth#...` or `?`) or raw query/hash string
    let paramPart = '';
    const hashIdx = trimmed.indexOf('#');
    const queryIdx = trimmed.indexOf('?');

    if (hashIdx >= 0) {
      paramPart = trimmed.slice(hashIdx + 1);
    } else if (queryIdx >= 0) {
      paramPart = trimmed.slice(queryIdx + 1);
    } else if (trimmed.includes('=')) {
      paramPart = trimmed;
    }

    if (!paramPart) return null;

    const params = new URLSearchParams(paramPart);
    const idToken = (params.get('idToken') || '').trim();
    const accessToken = (params.get('accessToken') || '').trim();
    const state = (params.get('state') || '').trim();
    const error = (params.get('error') || '').trim();

    if (!idToken && !accessToken && !error) {
      return null;
    }

    return { state, idToken, accessToken, error };
  } catch {
    return null;
  }
}
