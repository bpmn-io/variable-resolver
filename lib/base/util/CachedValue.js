/**
 * A lazily computed value, cached until invalidated.
 *
 * With `options.defer`, a computation starts once the deferred callback
 * runs. An invalidation until then defers the start again, so that the
 * computation follows the latest change. Requests until the start share
 * the computation.
 *
 * A running computation is not stopped: it settles with what it computes.
 * A deferred computation requested meanwhile starts after it settled, so
 * that computations do not compete with each other.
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
    this._computing = false;
  }

  invalidate() {
    const scheduled = this._scheduled;

    if (scheduled) {

      // waiting for the running computation, starts after it settled
      if (!scheduled.cancel) {
        return;
      }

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
      if (scheduled.cancel) {
        scheduled.cancel();
      }

      scheduled.resolve(value);
    }
  }

  _deferred() {
    return new Promise(resolve => {
      const scheduled = this._scheduled = { resolve };

      if (!this._computing) {
        this._schedule(scheduled);
      }
    });
  }

  _schedule(scheduled) {
    const start = () => {
      if (this._scheduled !== scheduled || scheduled.start !== start) {
        return;
      }

      this._scheduled = null;

      // set before computing, so that requests made meanwhile wait
      this._computing = true;

      let result;

      try {
        result = this._generate();
      } catch (error) {
        result = Promise.reject(error);
      }

      scheduled.resolve(result);

      Promise.resolve(result).then(settled, settled);
    };

    const settled = () => {
      this._computing = false;

      // start computation requested meanwhile
      if (this._scheduled) {
        this._schedule(this._scheduled);
      }
    };

    scheduled.start = start;
    scheduled.cancel = this._defer(start);
  }
}
