import { expect } from 'chai';

import { ExpressionDetailsCache } from 'lib/zeebe/util/feelUtility';


describe('ExpressionDetailsCache', function() {

  let cache;

  beforeEach(function() {
    cache = new ExpressionDetailsCache();

    cache.startComputation();
  });


  it('should analyze expression', function() {

    // when
    const details = cache.get('=a + b.c');

    // then
    expect(details.unresolved).to.eql([ 'a', 'b' ]);
    expect(details.inputs.map(input => input.name)).to.eql([ 'a', 'b' ]);
  });


  it('should freeze unresolved variables', function() {

    // when
    const details = cache.get('=a + b');

    // then
    expect(Object.isFrozen(details.unresolved)).to.be.true;
  });


  it('should reuse details within computation', function() {

    // given
    const details = cache.get('=a + b');

    // when
    const reused = cache.get('=a + b');

    // then
    expect(reused).to.equal(details);
  });


  it('should reuse details used by previous computation', function() {

    // given
    const details = cache.get('=a + b');

    // when
    cache.startComputation();

    const reused = cache.get('=a + b');

    cache.startComputation();

    const reusedAgain = cache.get('=a + b');

    // then
    expect(reused).to.equal(details);
    expect(reusedAgain).to.equal(details);
  });


  it('should drop details not used by previous computation', function() {

    // given
    const details = cache.get('=a + b');

    cache.startComputation();

    // when
    cache.startComputation();

    const analyzed = cache.get('=a + b');

    // then
    expect(analyzed).not.to.equal(details);
    expect(analyzed).to.eql(details);
  });


  it('should drop all details on clear', function() {

    // given
    const details = cache.get('=a + b');

    // when
    cache.clear();

    const analyzed = cache.get('=a + b');

    // then
    expect(analyzed).not.to.equal(details);
    expect(analyzed).to.eql(details);
  });

});
