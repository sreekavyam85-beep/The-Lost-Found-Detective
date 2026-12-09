import { EventEmitter } from 'node:events';

class DetectiveEventBus extends EventEmitter {
  emitUserEvent(userId, eventName, payload) {
    this.emit(`user:${userId}`, { event: eventName, payload, timestamp: new Date().toISOString() });
  }
}

export const eventBus = new DetectiveEventBus();
eventBus.setMaxListeners(200);
