declare interface EpubeApp {
    setPage(page: 'PAGE_LIBRARY' | 'PAGE_FAVORITES' | 'PAGE_READER' | 'PAGE_OFFLINE' | 'PAGE_LOGIN'): void;
    setTitle(title: string): void;
    showActionBar(visible: boolean): void;
    toggleActionBar(): void;
    isNightMode(): boolean;
    isOnline(): boolean;
    setStatusBarColor(r: number, g: number, b: number): void;
    setAccentColor(r: number, g: number, b: number): void;
    setOffline(offline: boolean): void;
}

declare var EpubeApp: EpubeApp;

declare var localforage: LocalForage;

declare const BUILD_CACHE_VERSION: string;
declare const BUILD_MANIFEST_ASSETS: [];

declare const BUILD_VERSION: string;
