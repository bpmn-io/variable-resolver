import { expect } from 'chai';

import sinon from 'sinon';

import CachedValue from 'lib/base/util/CachedValue';


describe('CachedValue', function() {

  describe('immediate', function() {

    it('should compute on first access', async function() {

      // given
      const generator = sinon.stub().resolves('foo');
      const cachedValue = new CachedValue(generator);

      // when
      const promise = cachedValue.get();

      // then
      expect(generator).to.have.been.calledOnce;
      expect(await promise).to.eql('foo');
    });


    it('should cache value', async function() {

      // given
      const generator = sinon.stub().resolves('foo');
      const cachedValue = new CachedValue(generator);

      // when
      await cachedValue.get();
      await cachedValue.get();

      // then
      expect(generator).to.have.been.calledOnce;
    });


    it('should recompute after invalidation', async function() {

      // given
      const generator = sinon.stub().resolves('foo');
      const cachedValue = new CachedValue(generator);

      await cachedValue.get();

      // when
      cachedValue.invalidate();
      await cachedValue.get();

      // then
      expect(generator).to.have.been.calledTwice;
    });


    it('should settle with computed value if invalidated while computing', async function() {

      // given
      const generator = createGenerator();
      const cachedValue = new CachedValue(generator);

      const promise = cachedValue.get();

      // when
      cachedValue.invalidate();

      const nextPromise = cachedValue.get();

      generator.resolve(0, 'outdated');
      generator.resolve(1, 'latest');

      // then
      expect(await promise).to.eql('outdated');
      expect(await nextPromise).to.eql('latest');
    });

  });


  describe('deferred', function() {

    let scheduler;

    beforeEach(function() {
      scheduler = createScheduler();
    });


    it('should not compute before start', async function() {

      // given
      const generator = sinon.stub().resolves('foo');
      const cachedValue = new CachedValue(generator, { defer: scheduler.defer });

      // when
      cachedValue.get();

      await tick();

      // then
      expect(generator).not.to.have.been.called;
      expect(scheduler.pending()).to.eql(1);
    });


    it('should compute on start', async function() {

      // given
      const generator = sinon.stub().resolves('foo');
      const cachedValue = new CachedValue(generator, { defer: scheduler.defer });

      const promise = cachedValue.get();

      // when
      scheduler.run();

      // then
      expect(await promise).to.eql('foo');
      expect(generator).to.have.been.calledOnce;
    });


    it('should coalesce invalidations before start', async function() {

      // given
      let state = 0;

      const generator = sinon.spy(() => state);
      const cachedValue = new CachedValue(generator, { defer: scheduler.defer });

      // when
      const promises = [];

      for (let i = 0; i < 10; i++) {
        state++;
        cachedValue.invalidate();
        promises.push(cachedValue.get());
      }

      scheduler.run();

      // then
      expect(await Promise.all(promises)).to.eql(new Array(10).fill(10));
      expect(generator).to.have.been.calledOnce;
      expect(scheduler.pending()).to.eql(0);
    });


    it('should defer start again on invalidation', async function() {

      // given
      const generator = sinon.stub().resolves('foo');
      const cachedValue = new CachedValue(generator, { defer: scheduler.defer });

      const promise = cachedValue.get();

      const [ start ] = scheduler.callbacks();

      // when
      cachedValue.invalidate();

      // then
      expect(scheduler.canceled()).to.eql(1);
      expect(scheduler.pending()).to.eql(1);

      // canceled start does not compute
      start();

      expect(generator).not.to.have.been.called;

      scheduler.run();

      expect(await promise).to.eql('foo');
      expect(generator).to.have.been.calledOnce;
    });


    it('should settle with computed value if invalidated while computing', async function() {

      // given
      const generator = createGenerator();
      const cachedValue = new CachedValue(generator, { defer: scheduler.defer });

      const promise = cachedValue.get();

      scheduler.run();

      // when
      cachedValue.invalidate();

      const nextPromise = cachedValue.get();

      generator.resolve(0, 'outdated');

      await tick();

      scheduler.run();

      generator.resolve(1, 'latest');

      // then
      expect(await promise).to.eql('outdated');
      expect(await nextPromise).to.eql('latest');
    });


    it('should not start while computing', async function() {

      // given
      const generator = createGenerator();
      const cachedValue = new CachedValue(generator, { defer: scheduler.defer });

      cachedValue.get();

      scheduler.run();

      // when
      cachedValue.invalidate();
      cachedValue.get();

      await tick();

      // then
      expect(generator).to.have.been.calledOnce;
      expect(scheduler.pending()).to.eql(0);
    });


    it('should start once computation settled', async function() {

      // given
      const generator = createGenerator();
      const cachedValue = new CachedValue(generator, { defer: scheduler.defer });

      cachedValue.get();

      scheduler.run();

      cachedValue.invalidate();
      cachedValue.get();

      // when
      generator.resolve(0, 'outdated');

      await tick();

      // then
      expect(scheduler.pending()).to.eql(1);
    });


    it('should start once computation failed', async function() {

      // given
      let fail = true;

      const generator = sinon.spy(async () => {
        if (fail) {
          fail = false;

          await tick();

          throw new Error('failed');
        }

        return 'foo';
      });

      const cachedValue = new CachedValue(generator, { defer: scheduler.defer });

      const promise = cachedValue.get().catch(error => error);

      scheduler.run();

      cachedValue.invalidate();

      const nextPromise = cachedValue.get();

      // when
      await promise;
      await tick();

      scheduler.run();

      // then
      expect(await nextPromise).to.eql('foo');
      expect(generator).to.have.been.calledTwice;
    });


    it('should coalesce invalidations while computing', async function() {

      // given
      const generator = createGenerator();
      const cachedValue = new CachedValue(generator, { defer: scheduler.defer });

      cachedValue.get();

      scheduler.run();

      const promises = [];

      for (let i = 0; i < 10; i++) {
        cachedValue.invalidate();
        promises.push(cachedValue.get());

        scheduler.run();
      }

      // when
      generator.resolve(0, 'outdated');

      await tick();

      scheduler.run();

      generator.resolve(1, 'latest');

      // then
      expect(await Promise.all(promises)).to.eql(new Array(10).fill('latest'));
      expect(generator).to.have.been.calledTwice;
    });


    it('should not start if requested while starting', async function() {

      // given
      let cachedValue;

      const generator = sinon.spy(() => {

        // request a computation before this one returned
        if (generator.calledOnce) {
          cachedValue.invalidate();
          cachedValue.get();
        }

        return new Promise(() => {});
      });

      cachedValue = new CachedValue(generator, { defer: scheduler.defer });

      cachedValue.get();

      // when
      scheduler.run();

      await tick();

      // then
      expect(generator).to.have.been.calledOnce;
      expect(scheduler.pending()).to.eql(0);
    });


    it('should reject with error of computation', async function() {

      // given
      let fail = true;

      const cachedValue = new CachedValue(async () => {
        if (fail) {
          throw new Error('failed');
        }

        return 'foo';
      }, { defer: scheduler.defer });

      const promise = cachedValue.get();

      // when
      scheduler.run();

      const error = await promise.catch(error => error);

      // then
      expect(error).to.be.an('error');
      expect(error.message).to.eql('failed');

      // but when
      fail = false;

      cachedValue.invalidate();

      const nextPromise = cachedValue.get();

      scheduler.run();

      // then
      expect(await nextPromise).to.eql('foo');
    });


    it('should reject with error thrown synchronously', async function() {

      // given
      const cachedValue = new CachedValue(() => {
        throw new Error('failed');
      }, { defer: scheduler.defer });

      const promise = cachedValue.get();

      // when
      scheduler.run();

      const error = await promise.catch(error => error);

      // then
      expect(error).to.be.an('error');
      expect(error.message).to.eql('failed');
    });


    describe('#dispose', function() {

      it('should resolve pending computation with given value', async function() {

        // given
        const generator = sinon.stub().resolves('foo');
        const cachedValue = new CachedValue(generator, { defer: scheduler.defer });

        const promise = cachedValue.get();

        // when
        cachedValue.dispose('disposed');

        // then
        expect(await promise).to.eql('disposed');
        expect(generator).not.to.have.been.called;
        expect(scheduler.pending()).to.eql(0);
      });


      it('should not start pending computation', async function() {

        // given
        let start;

        const generator = sinon.stub().resolves('foo');
        const cachedValue = new CachedValue(generator, {
          defer(callback) {
            start = callback;

            return () => {};
          }
        });

        const promise = cachedValue.get();

        // when
        cachedValue.dispose('disposed');

        start();

        // then
        expect(await promise).to.eql('disposed');
        expect(generator).not.to.have.been.called;
      });


      it('should resolve computation waiting for running one with given value', async function() {

        // given
        const generator = createGenerator();
        const cachedValue = new CachedValue(generator, { defer: scheduler.defer });

        cachedValue.get();

        scheduler.run();

        cachedValue.invalidate();

        const promise = cachedValue.get();

        // when
        cachedValue.dispose('disposed');

        // then
        expect(await promise).to.eql('disposed');

        generator.resolve(0, 'outdated');

        await tick();
        expect(generator).to.have.been.calledOnce;
        expect(scheduler.pending()).to.eql(0);
      });


      it('should compute immediately afterwards', async function() {

        // given
        const generator = sinon.stub().resolves('foo');
        const cachedValue = new CachedValue(generator, { defer: scheduler.defer });

        // when
        cachedValue.dispose();

        const promise = cachedValue.get();

        // then
        expect(generator).to.have.been.calledOnce;
        expect(await promise).to.eql('foo');
        expect(scheduler.scheduled()).to.eql(0);
      });

    });

  });

});


// helpers //////////////////////

function tick() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

/**
 * A generator returning promises resolved on demand.
 */
function createGenerator() {
  const deferreds = [];

  const generator = sinon.spy(() => {
    return new Promise(resolve => {
      deferreds.push(resolve);
    });
  });

  generator.resolve = (index, value) => deferreds[index](value);

  return generator;
}

/**
 * A scheduler starting deferred computations on demand.
 */
function createScheduler() {
  const callbacks = [];

  let pending = [];
  let canceled = 0;

  return {
    defer(callback) {
      callbacks.push(callback);
      pending.push(callback);

      return () => {
        canceled++;

        pending = pending.filter(fn => fn !== callback);
      };
    },
    run() {
      const callbacks = pending;

      pending = [];

      callbacks.forEach(callback => callback());
    },
    callbacks() {
      return callbacks;
    },
    pending() {
      return pending.length;
    },
    scheduled() {
      return callbacks.length;
    },
    canceled() {
      return canceled;
    }
  };
}
