/// <reference types="vite/client" />
declare module '*.pack?url' { const url: string; export default url }
interface Navigator { standalone?: boolean; deviceMemory?: number; getInstalledRelatedApps?: () => Promise<{ platform: string; url?: string }[]> }
interface BeforeInstallPromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
interface WindowEventMap { beforeinstallprompt: BeforeInstallPromptEvent; promptready: Event }
interface Window { __prompt?: BeforeInstallPromptEvent }
