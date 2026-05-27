const { EventEmitter } = require('events');
const { serializeEvent } = require('./serializers');

class ShadowSecEventBus {
  constructor(options = {}) {
    this.emitter = options.emitter || new EventEmitter();
    this.historyLimit = options.historyLimit || 500;
    this.history = [];
  }

  emit(event) {
    const serialized = serializeEvent(event);

    this.history.unshift(serialized);
    if (this.history.length > this.historyLimit) {
      this.history.pop();
    }

    this.emitter.emit('security:event', serialized);
    this.emitter.emit(serialized.type, serialized);
    return serialized;
  }

  on(listener) {
    this.emitter.on('security:event', listener);
    return () => this.emitter.off('security:event', listener);
  }

  getRecent(limit = 50) {
    return this.history.slice(0, limit);
  }
}

const globalEventBus = new ShadowSecEventBus();

module.exports = {
  ShadowSecEventBus,
  globalEventBus,
};
