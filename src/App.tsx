import { useEffect, useRef, useCallback, useMemo, useState, lazy, Suspense } from 'react';
import { useUIStore } from './stores/uiStore';
import { useSettingsStore } from './stores/settingsStore';
import { useFileStore } from './stores/fileStore';
import { useFileSystem } from './hooks/useFileSystem';
import { useAI } from './hooks/useAI';
import { useAIProviderSync } from './hooks/useAIProviderSync';
import { useFileWatcher } from './hooks/useFileWatcher';
import { TitleBar } from './components/Layout/TitleBar';
import { MenuBar } from './components/Layout/MenuBar';
import { Sidebar } from './components/Layout/Sidebar';
import { TabBar } from './components/Layout/TabBar';
import { StatusBar } from './components/Layout/StatusBar';
import { BottomPanel } from './components/Layout/BottomPanel';
import { ErrorBoundary } from './components/Common/ErrorBoundary';
import { ToastContainer, setToastDispatcher, type ToastItem } from './components/Common/Toast';
import './styles/global.css';

// Lazy-load the heavy panels so the initial bundle is just shell + design
// system. Monaco (CodeEditor) and Highlight.js (AIChatPanel) are the
// biggest dependencies; this defers ~4 MB until the user opens those views.
const CodeEditor = lazy(() => import('./components/Editor/CodeEditor').then(m => ({ default: m.CodeEditor })));
const FileExplorer = lazy(() => import('./components/FileExplorer/FileExplorer').then(m => ({ default: m.FileExplorer })));
const AIChatPanel = lazy(() => import('./components/AI/AIChatPanel').then(m => ({ default: m.AIChatPanel })));
const SerialMonitor = lazy(() => import('./components/Serial/SerialMonitor').then(m => ({ default: m.SerialMonitor })));
const BuildPanel = lazy(() => import('./components/Build/BuildPanel').then(m => ({ default: m.BuildPanel })));
const SettingsModal = lazy(() => import('./components/Settings/SettingsModal').then(m => ({ default: m.SettingsModal })));
const SetupWizard = lazy(() => import('./components/Settings/SetupWizard').then(m => ({ default: m.SetupWizard })));

const PanelFallback = () => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
    Loading…
  </div>
);

const SIDEBAR_MIN = 350;
const SIDEBAR_MAX = 700;

const EXT_TO_LANGUAGE: Record<string, string> = {
  js: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  py: 'python',
  rs: 'rust',
  go: 'go',
  rb: 'ruby',
  java: 'java',
  kt: 'kotlin',
  swift: 'swift',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  ino: 'cpp',
  hpp: 'cpp',
  cs: 'csharp',
  php: 'php',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  sass: 'scss',
  less: 'less',
  json: 'json',
  jsonc: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  xml: 'xml',
  md: 'markdown',
  mdx: 'markdown',
  sh: 'shell',
  bash: 'shell',
  zsh: 'shell',
  ps1: 'powershell',
  sql: 'sql',
  toml: 'ini',
  ini: 'ini',
  cfg: 'ini',
  conf: 'ini',
  lua: 'lua',
  r: 'r',
  dart: 'dart',
  zig: 'zig',
};

function getLanguageFromPath(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  return EXT_TO_LANGUAGE[ext] || 'plaintext';
}

function App() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [appReady, setAppReady] = useState(false);

  useEffect(() => {
    setToastDispatcher((type, message, options) => {
      setToasts(prev => [...prev, { id: `toast-${Date.now()}`, type, message, ...options }]);
    });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setAppReady(true), 100);
    return () => clearTimeout(timer);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const {
    sidebarSection,
    sidebarWidth,
    setSidebarWidth,
    bottomPanelVisible,
    setBottomPanelTab,
    toggleBottomPanel,
    toggleCommandPalette,
    navigateToFiles,
    navigateToAI,
    navigateToSerial,
    navigateToBuild,
  } = useUIStore();
  const { open: openSettings, editor: editorSettings, theme } = useSettingsStore();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);
  const {
    rootPath,
    openTabs,
    activeTabId: activeFileTabId,
    setFileContent,
    saveFile,
    saveAllFiles,
    cycleTab,
  } = useFileStore();
  const { switchMode } = useAI();
  const { openFolder } = useFileSystem();
  useAIProviderSync();
  useFileWatcher();

  const resizeRef = useRef<HTMLDivElement>(null);
  const isResizing = useRef(false);

  const handleResizeMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizing.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing.current) return;
      const newWidth = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, e.clientX));
      setSidebarWidth(newWidth);
    };

    const handleMouseUp = () => {
      if (!isResizing.current) return;
      isResizing.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [setSidebarWidth]);

  const activeFileTab = useMemo(
    () => openTabs.find(t => t.id === activeFileTabId),
    [openTabs, activeFileTabId]
  );

  const handleEditorChange = useCallback((value: string | undefined) => {
    if (value === undefined) return;
    const tabId = useFileStore.getState().activeTabId;
    if (!tabId) return;
    const tab = useFileStore.getState().openTabs.find(t => t.id === tabId);
    if (tab) {
      setFileContent(tab.path, value);
    }
  }, [setFileContent]);

  const activeContent = useMemo(() => {
    if (!activeFileTabId) return undefined;
    const tab = openTabs.find(t => t.id === activeFileTabId);
    if (!tab) return undefined;
    const { fileContents: fc } = useFileStore.getState();
    return fc.get(tab.path) ?? tab.content ?? '';
  }, [activeFileTabId, openTabs]);

  const autoSaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!editorSettings.autoSave || !activeFileTabId) return;
    
    const tab = openTabs.find(t => t.id === activeFileTabId);
    if (!tab || !tab.modified) return;

    if (autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
    }

    autoSaveTimeoutRef.current = setTimeout(() => {
      saveFile(tab.path);
    }, editorSettings.autoSaveDelay);

    return () => {
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }
    };
  }, [activeFileTabId, openTabs, editorSettings.autoSave, editorSettings.autoSaveDelay, saveFile]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;

      if (ctrl && e.key === ',') {
        e.preventDefault();
        openSettings();
        return;
      }

      if (ctrl && e.shiftKey && e.key === 'E') {
        e.preventDefault();
        navigateToFiles();
        return;
      }

      if (ctrl && e.shiftKey && e.key === 'X') {
        e.preventDefault();
        navigateToAI();
        return;
      }

      if (ctrl && e.shiftKey && e.key === 'L') {
        e.preventDefault();
        navigateToSerial();
        return;
      }

      if (ctrl && e.shiftKey && e.key === 'B') {
        e.preventDefault();
        navigateToBuild();
        return;
      }

      if (ctrl && e.key === 'j') {
        e.preventDefault();
        if (!bottomPanelVisible) {
          setBottomPanelTab('terminal');
        }
        toggleBottomPanel();
        return;
      }

      if (ctrl && e.key === 'o') {
        e.preventDefault();
        openFolder();
        return;
      }

      if (ctrl && e.key === 's') {
        e.preventDefault();
        const tabId = useFileStore.getState().activeTabId;
        if (tabId) {
          const tab = useFileStore.getState().openTabs.find(t => t.id === tabId);
          if (tab) saveFile(tab.path);
        }
        return;
      }

      if (ctrl && e.altKey && e.key === 's') {
        e.preventDefault();
        saveAllFiles();
        return;
      }

      if (ctrl && e.key === '1') {
        e.preventDefault();
        switchMode('chat');
        return;
      }

      if (ctrl && e.key === '2') {
        e.preventDefault();
        switchMode('plan');
        return;
      }

      if (ctrl && e.key === '3') {
        e.preventDefault();
        switchMode('debug');
        return;
      }

      if (ctrl && e.key === '4') {
        e.preventDefault();
        switchMode('agent');
        return;
      }

      if (ctrl && e.shiftKey && e.key === 'P') {
        e.preventDefault();
        toggleCommandPalette();
        return;
      }

      if (ctrl && e.key === 'Tab') {
        e.preventDefault();
        cycleTab(!e.shiftKey);
        return;
      }

      if (e.key === 'F5') {
        e.preventDefault();
        navigateToBuild();
        return;
      }

      if (e.key === 'F6') {
        e.preventDefault();
        navigateToBuild();
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [openSettings, toggleBottomPanel, setBottomPanelTab, bottomPanelVisible, navigateToFiles, navigateToAI, navigateToSerial, navigateToBuild, openFolder, saveFile, saveAllFiles, switchMode, cycleTab, toggleCommandPalette]);

  const getDefaultCode = () => {
    if (rootPath) {
      return '// Open a file from the explorer to start editing\n// Or create a new file with File > New File';
    }
    return `// Welcome to Embedist
// AI-Native Embedded Development Environment

// Open a folder to get started!
// Use File > Open Folder or Ctrl+O

#include <Arduino.h>

void setup() {
  Serial.begin(115200);
  Serial.println("Embedist ready!");
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(1000);
  digitalWrite(LED_BUILTIN, LOW);
  delay(1000);
}`;
  };

  const renderSidebarContent = () => {
    switch (sidebarSection) {
      case 'files':
        return <Suspense fallback={<PanelFallback />}><FileExplorer /></Suspense>;
      case 'ai':
        return <Suspense fallback={<PanelFallback />}><AIChatPanel /></Suspense>;
      case 'serial':
        return <Suspense fallback={<PanelFallback />}><SerialMonitor /></Suspense>;
      case 'build':
        return <Suspense fallback={<PanelFallback />}><BuildPanel /></Suspense>;
      default:
        return <Suspense fallback={<PanelFallback />}><FileExplorer /></Suspense>;
    }
  };

  return (
    <div className="app">
      {!appReady && (
        <div className="app-loading-overlay">
          <div className="app-loading-spinner">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2L2 7L12 12L22 7L12 2Z" />
              <path d="M2 17L12 22L22 17" />
              <path d="M2 12L12 17L22 12" />
            </svg>
          </div>
          <p className="app-loading-text">Loading Embedist...</p>
        </div>
      )}
      <TitleBar />
      <MenuBar />

      <div className="app-body">
        <Sidebar />

        <div className="app-sidebar-content" style={{ width: sidebarWidth, minWidth: sidebarWidth }}>
          {renderSidebarContent()}
        </div>

        <div
          ref={resizeRef}
          className="sidebar-resize-handle"
          onMouseDown={handleResizeMouseDown}
          title="Drag to resize"
        >
          <div className="sidebar-resize-line" />
        </div>

        <div className="app-main">
          <TabBar />

          <div className="app-content">
            <ErrorBoundary fallback={<div style={{ padding: 20, color: '#6366F1', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Editor failed to load</div>}>
              <Suspense fallback={<PanelFallback />}>
                <CodeEditor
                  value={activeContent !== undefined ? activeContent : getDefaultCode()}
                  language={activeFileTab ? getLanguageFromPath(activeFileTab.path) : 'cpp'}
                  onChange={handleEditorChange}
                  readOnly={!activeFileTab}
                />
              </Suspense>
            </ErrorBoundary>
          </div>

          <BottomPanel />
        </div>
      </div>

      <StatusBar />
      <Suspense fallback={null}>
        <SettingsModal />
        <SetupWizard />
      </Suspense>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
