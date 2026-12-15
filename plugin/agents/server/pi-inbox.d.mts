export interface InboxContext {
  mode: string;
  cwd?: string;
  isIdle(): boolean;
  hasPendingMessages(): boolean;
  sessionManager: {
    getSessionId(): string;
    getSessionFile(): string | undefined;
    getBranch(): { type: string; customType?: string; details?: { requestId?: string; workerId?: string } }[];
  };
}

export type InboxEventHandler = (event: unknown, context: InboxContext) => void | Promise<void>;

interface InboxPi {
  on(event: string, handler: InboxEventHandler): unknown;
  sendMessage(message: { customType: string; content: string; details: { requestId: string; workerId: string }; display: boolean },
    options: { triggerTurn: true; deliverAs: "followUp" }): void;
}

export default function inbox(pi: InboxPi, options?: { env?: NodeJS.ProcessEnv; watch?: typeof import("node:fs").watch }): void;
/** Whether a shell command runs a git command that can lose work: a team member's checkout is snapshotted first. */
export declare function destructiveGit(command: unknown): boolean;
