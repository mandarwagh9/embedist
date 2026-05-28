import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AIMode } from '../lib/ai-prompts';

export interface ToolCallRecord {
  id: string;
  name: string;
  args: string;
  output: string;
  success: boolean;
  elapsedMs?: number;
}

export interface AIMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  mode: AIMode;
  feedback?: 'positive' | 'negative';
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
  toolCalls?: ToolCallRecord[];
}

export interface CustomModel {
  id: string;
  name: string;
  baseUrl: string;
  apiKey?: string;
  model: string;
}

export type PlanPhase = 'explore' | 'design' | 'review' | 'ready' | 'clarify';

export type PlanExplorerMode = 'idle' | 'exploring' | 'planning';

export type AgentStatus = 'idle' | 'running' | 'done';

export interface ActivityLogEntry {
  id: string;
  timestamp: number;
  type: 'read' | 'write' | 'build' | 'shell' | 'search' | 'info' | 'error' | 'done';
  message: string;
  details?: string;
}

export interface ToolProgress {
  toolId: string;
  toolName: string;
  stage: 'starting' | 'running' | 'complete' | 'error';
  message: string;
  percent?: number;
  elapsedMs?: number;
}

export interface PendingPermission {
  toolName: string;
  toolDescription: string;
  arguments: string;
}

interface AIState {
  mode: AIMode;
  activeProvider: string;
  customModels: CustomModel[];
  messages: AIMessage[];
  isLoading: boolean;
  isStreaming: boolean;
  streamingContent: string;
  lastAssistantMessageId: string | null;

  planPhase: PlanPhase;
  planContent: string;
  isEditingPlan: boolean;
  planToApprove: string | null;
  planExplorerMode: PlanExplorerMode;
  selectedFiles: string[];

  agentStatus: AgentStatus;
  agentTask: string | null;
  agentActivityLog: ActivityLogEntry[];
  agentRunInBackground: boolean;
  toolProgress: ToolProgress | null;
  pendingPermission: PendingPermission | null;
  showPermissionDialog: boolean;
  lastPermissionDecision: 'allow' | 'deny' | 'allowAll' | 'denyAll' | null;

  setMode: (mode: AIMode) => void;
  setActiveProvider: (id: string) => void;
  addCustomModel: (model: CustomModel) => void;
  removeCustomModel: (id: string) => void;
  addMessage: (message: Omit<AIMessage, 'id' | 'timestamp' | 'mode'>) => void;
  clearMessages: () => void;
  clearAllMessages: () => void;
  setLoading: (loading: boolean) => void;
  setStreaming: (streaming: boolean, content?: string) => void;
  appendStreamingContent: (content: string) => void;
  setMessageFeedback: (id: string, feedback: 'positive' | 'negative' | undefined) => void;

  setPlanPhase: (phase: PlanPhase) => void;
  setPlanContent: (content: string) => void;
  setIsEditingPlan: (editing: boolean) => void;
  setPlanToApprove: (content: string | null) => void;
  setPlanExplorerMode: (mode: PlanExplorerMode) => void;
  toggleSelectedFile: (path: string) => void;
  clearSelectedFiles: () => void;

  setAgentStatus: (status: AgentStatus) => void;
  setAgentTask: (task: string | null) => void;
  setAgentRunInBackground: (runInBackground: boolean) => void;
  setToolProgress: (progress: ToolProgress | null) => void;
  setPendingPermission: (permission: PendingPermission | null) => void;
  setShowPermissionDialog: (show: boolean) => void;
  setPermissionDecision: (decision: 'allow' | 'deny' | 'allowAll' | 'denyAll' | null) => void;
  addActivityLog: (entry: ActivityLogEntry) => void;
  clearActivityLog: () => void;
}

export const useAIStore = create<AIState>()(
  persist(
    (set, get) => ({
      mode: 'chat',
      activeProvider: 'openai',
      customModels: [],
      messages: [],
      isLoading: false,
      isStreaming: false,
      streamingContent: '',
      lastAssistantMessageId: null,

      planPhase: 'explore',
      planContent: '',
      isEditingPlan: false,
      planToApprove: null,
      planExplorerMode: 'idle' as PlanExplorerMode,
      selectedFiles: [],

      agentStatus: 'idle',
      agentTask: null,
      agentActivityLog: [],
      agentRunInBackground: false,
      toolProgress: null,
      pendingPermission: null,
      showPermissionDialog: false,
      lastPermissionDecision: null,

      setMode: (mode) => set((state) => ({
        mode,
        planPhase: mode === 'plan' ? 'explore' : state.planPhase,
        isEditingPlan: mode === 'plan' ? state.isEditingPlan : false,
        planToApprove: mode === 'plan' ? state.planToApprove : null,
        agentStatus: mode === 'agent' ? state.agentStatus : 'idle',
        agentTask: mode === 'agent' ? state.agentTask : null,
        agentActivityLog: mode === 'agent' ? state.agentActivityLog : [],
      })),

      setActiveProvider: (id) => set({ activeProvider: id }),

      addCustomModel: (model) => set((state) => ({
        customModels: [...state.customModels, model],
      })),

      removeCustomModel: (id) => set((state) => ({
        customModels: state.customModels.filter(m => m.id !== id),
      })),

      addMessage: (message) => {
        const { mode } = get();
        const id = `msg-${crypto.randomUUID()}`;
        const fullMessage: AIMessage = {
          ...message,
          mode,
          id,
          timestamp: Date.now(),
        };
        set((state) => ({
          messages: [...state.messages, fullMessage],
          lastAssistantMessageId: message.role === 'assistant' ? id : state.lastAssistantMessageId,
        }));
      },

      clearMessages: () => set({ messages: [], streamingContent: '' }),

      clearAllMessages: () => set({ messages: [], streamingContent: '', agentActivityLog: [], agentTask: null }),

      setLoading: (loading) => set({ isLoading: loading }),

      setStreaming: (streaming, content = '') => set({
        isStreaming: streaming,
        streamingContent: content,
      }),

      appendStreamingContent: (content) => set((state) => ({
        streamingContent: state.streamingContent + content,
      })),

      setMessageFeedback: (id, feedback) => set((state) => ({
        messages: state.messages.map((m) =>
          m.id === id ? { ...m, feedback } : m
        ),
      })),

      setPlanPhase: (phase) => set({ planPhase: phase }),
      setPlanContent: (content) => set({ planContent: content }),
      setIsEditingPlan: (editing) => set({ isEditingPlan: editing }),
      setPlanToApprove: (content) => set({ planToApprove: content }),
      setPlanExplorerMode: (mode) => set({ planExplorerMode: mode }),
      toggleSelectedFile: (path) => set((state) => ({
        selectedFiles: state.selectedFiles.includes(path)
          ? state.selectedFiles.filter(p => p !== path)
          : [...state.selectedFiles, path]
      })),
      clearSelectedFiles: () => set({ selectedFiles: [] }),

      setAgentStatus: (status) => set({ agentStatus: status }),
      setAgentTask: (task) => set({ agentTask: task }),
      setAgentRunInBackground: (runInBackground) => set({ agentRunInBackground: runInBackground }),
      setToolProgress: (progress) => set({ toolProgress: progress }),
      setPendingPermission: (permission) => set({ pendingPermission: permission, showPermissionDialog: permission !== null }),
      setShowPermissionDialog: (show) => set({ showPermissionDialog: show }),
      setPermissionDecision: (decision: 'allow' | 'deny' | 'allowAll' | 'denyAll' | null) => set({ lastPermissionDecision: decision, pendingPermission: null, showPermissionDialog: false }),
      addActivityLog: (entry) => set((state) => ({
        agentActivityLog: [...state.agentActivityLog, entry].slice(-200),
      })),
      clearActivityLog: () => set({ agentActivityLog: [] }),
    }),
    {
      name: 'embedist-ai-store',
      // Cap persisted history at 50 most-recent messages. Unbounded growth
      // pushed users past the 5–10 MB localStorage quota on long sessions
      // and forced the runtime to drop the whole store.
      partialize: (state) => ({
        mode: state.mode,
        activeProvider: state.activeProvider,
        messages: state.messages.slice(-50),
        customModels: state.customModels,
      }),
    }
  )
);
