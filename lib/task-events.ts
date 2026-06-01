type EventSubscriber = (event: TaskStreamEvent) => void;

export type TaskStreamEvent =
  | { type: "task_id"; taskId: string }
  | { type: "log"; line: { time: string; text: string; type: string } }
  | { type: "phase"; phase: string; progress: number; detail?: string }
  | { type: "result"; result: unknown }
  | { type: "scan_log"; message: string }
  | { type: "patch"; patch: { id: string; title: string } }
  | { type: "done"; queueId?: string; patchCount?: number; validationErrors?: string[] }
  | { type: "error"; error: string };

const subscribers = new Map<string, Set<EventSubscriber>>();

export function subscribe(taskId: string, callback: EventSubscriber): () => void {
  if (!subscribers.has(taskId)) {
    subscribers.set(taskId, new Set());
  }

  const set = subscribers.get(taskId)!;
  set.add(callback);

  return () => {
    set.delete(callback);

    if (set.size === 0) {
      subscribers.delete(taskId);
    }
  };
}

export function emitEvent(taskId: string, event: TaskStreamEvent) {
  const set = subscribers.get(taskId);

  if (!set) {
    return;
  }

  for (const callback of set) {
    try {
      callback(event);
    } catch {
      // Subscriber may have disconnected.
    }
  }
}

export function encodeStreamEvent(event: TaskStreamEvent): string {
  return `${JSON.stringify(event)}\n`;
}

export function getSubscriberCount(taskId: string): number {
  return subscribers.get(taskId)?.size ?? 0;
}

export function createEventStream(taskId: string): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let closed = false;
  let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;

  const sendToStream = (data: string) => {
    if (closed || !streamController) {
      return;
    }

    try {
      streamController.enqueue(encoder.encode(data));
    } catch {
      closed = true;
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    start(ctrl) {
      streamController = ctrl;
      sendToStream(encodeStreamEvent({ type: "task_id", taskId }));
    },
    cancel() {
      closed = true;
      unsubscribe();
    },
  });

  const unsubscribe = subscribe(taskId, (event) => {
    sendToStream(encodeStreamEvent(event));
  });

  return stream;
}