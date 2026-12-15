import { expect } from 'chai';

import {
  runSliced,
  SLICE_BUDGET
} from 'lib/base/util/sliceUtil';


describe('sliceUtil', function() {

  describe('#runSliced', function() {

    it('should return result', async function() {

      // when
      const result = await runSliced(steps(3));

      // then
      expect(result).to.eql(3);
    });


    it('should yield to the main thread', async function() {

      // given
      const calls = [];

      setTimeout(() => calls.push('task'), 0);

      // when
      await runSliced(busySteps(SLICE_BUDGET * 4));

      calls.push('done');

      // then
      expect(calls).to.eql([ 'task', 'done' ]);
    });


    describe('without MessageChannel', function() {

      let messageChannel;

      beforeEach(function() {
        messageChannel = window.MessageChannel;

        window.MessageChannel = undefined;
      });

      afterEach(function() {
        window.MessageChannel = messageChannel;
      });


      it('should yield to the main thread', async function() {

        // given
        const calls = [];

        setTimeout(() => calls.push('task'), 0);

        // when
        await runSliced(busySteps(SLICE_BUDGET * 4));

        calls.push('done');

        // then
        expect(calls).to.eql([ 'task', 'done' ]);
      });

    });


    it('should stop once aborted', async function() {

      // given
      const abortController = new AbortController();

      const iterator = busySteps(SLICE_BUDGET * 4);

      setTimeout(() => abortController.abort(), 0);

      // when
      const error = await runSliced(iterator, abortController.signal).catch(error => error);

      // then
      expect(error.name).to.eql('AbortError');
      expect(iterator.next().done).to.be.false;
    });


    it('should not yield within budget', async function() {

      // given
      const calls = [];

      setTimeout(() => calls.push('task'), 0);

      // when
      await runSliced(steps(3));

      calls.push('done');

      // then
      expect(calls).to.eql([ 'done' ]);
    });

  });

});


// helpers //////////

function* steps(count) {
  for (let i = 0; i < count; i++) {
    yield;
  }

  return count;
}

function* busySteps(duration) {
  const end = performance.now() + duration;

  while (performance.now() < end) {
    const stepEnd = performance.now() + 1;

    while (performance.now() < stepEnd) {

      // busy
    }

    yield;
  }
}
