/**
 * A lazily computed value, cached until invalidated.
 *
 * With `options.defer`, a computation starts once the deferred callback
 * runs. An invalidation until then defers the start again, so that the
 * computation follows the latest change. Requests until the start share
 * the computation.
 *
 * A running computation is not stopped: it settles with what it computes,
 * and the next request starts a new computation.
 */
export default class CachedValue {

  /**
   * @param {Function} generatorFunction
   * @param {Object} [options]
   * @param {Function} [options.defer] schedules the start of a computation,
   *   `(start: Function) => (cancel: Function)`
   */
  constructor(generatorFunction, options = {}) {
    this._generate = generatorFunction;
    this._defer = options.defer;

    this.value = null;
    this.valid = false;

    this._scheduled = null;
  }

  invalidate() {
    const scheduled = this._scheduled;

    if (scheduled) {
      scheduled.cancel();

      return this._schedule(scheduled);
    }

    this.valid = false;
  }

  get() {
    if (!this.valid) {
      this.value = this._defer ? this._deferred() : this._generate();
      this.valid = true;
    }

    return this.value;
  }

  /**
   * Stop deferring computations. A computation that did not start yet
   * resolves with the given value instead of computing.
   *
   * @param {*} [value]
   */
  dispose(value) {
    const scheduled = this._scheduled;

    this._defer = null;
    this._scheduled = null;

    if (scheduled) {
      scheduled.cancel();
      scheduled.resolve(value);
    }
  }

  _deferred() {
    return new Promise((resolve, reject) => {
      this._schedule(this._scheduled = { resolve, reject });
    });
  }

  _schedule(scheduled) {
    const start = () => {
      if (this._scheduled !== scheduled || scheduled.start !== start) {
        return;
      }

      this._scheduled = null;

      try {
        scheduled.resolve(this._generate());
      } catch (error) {
        scheduled.reject(error);
      }
    };

    scheduled.start = start;
    scheduled.cancel = this._defer(start);
  }
}
