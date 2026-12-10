/**
 * Time to work before yielding to the main thread, in milliseconds.
 */
export const SLICE_BUDGET = 8;

/**
 * Run a generator in slices, yielding to the main thread whenever a slice
 * took longer than `SLICE_BUDGET`, so that the browser can handle input and
 * paint in between.
 *
 * @template T
 * @param {Iterator<void, T>} iterator
 *
 * @return {Promise<T>}
 */
export async function runSliced(iterator) {
  let deadline = performance.now() + SLICE_BUDGET;
  let step = iterator.next();

  while (!step.done) {

    if (performance.now() >= deadline) {
      await yieldToMain();

      deadline = performance.now() + SLICE_BUDGET;
    }

    step = iterator.next();
  }

  return step.value;
}

/**
 * Yield to the main thread, resuming as a new task behind tasks queued so
 * far.
 *
 * Unlike `scheduler.yield()`, which resumes ahead of other tasks, this lets
 * the application's own tasks run, too, e.g. rendering scheduled via
 * messages or timeouts. Unlike timeouts, messages are not throttled.
 *
 * @return {Promise<void>}
 */
function yieldToMain() {
  return new Promise(resolve => {
    const { port1, port2 } = new MessageChannel();

    port1.onmessage = () => {
      port1.close();

      resolve();
    };

    port2.postMessage(null);
  });
}
