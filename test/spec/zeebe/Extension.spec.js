import { expect } from 'chai';

import sinon from 'sinon';

import ZeebeModdle from 'zeebe-bpmn-moddle/resources/zeebe.json';

import { bootstrapModeler, inject } from 'test/TestHelper';

import {
  ZeebeVariableResolver,
  ZeebeVariableResolverModule
} from 'lib/';

import ioMappingsXML from 'test/fixtures/zeebe/ioMappings.bpmn';


describe('ZeebeVariableResolver - extension', function() {

  beforeEach(
    bootstrapModeler(ioMappingsXML, {
      additionalModules: [
        ZeebeVariableResolverModule
      ],
      moddleExtensions: {
        zeebe: ZeebeModdle
      }
    })
  );


  it('should export resolver', inject(function(variableResolver) {

    // then
    expect(variableResolver).to.be.instanceOf(ZeebeVariableResolver);
  }));


  describe('#computeRawVariables', function() {

    it('should provide raw variables', inject(async function(variableResolver) {

      // given
      const rawVariables = { Process_1: [] };

      sinon.stub(variableResolver, 'computeRawVariables').resolves(rawVariables);

      // when
      const result = await variableResolver.getRawVariables();

      // then
      expect(result).to.equal(rawVariables);
    }));


    it('should be called once per cache invalidation', inject(async function(variableResolver) {

      // given
      const spy = sinon.spy(variableResolver, 'computeRawVariables');

      // when
      await variableResolver.getVariables();
      await variableResolver.getRawVariables();

      // then
      expect(spy).to.have.been.calledOnce;
    }));

  });


  describe('#computeVariables', function() {

    it('should provide variables', inject(async function(variableResolver) {

      // given
      const variables = { Process_1: [] };

      sinon.stub(variableResolver, 'computeVariables').resolves(variables);

      // when
      const result = await variableResolver.getVariables();

      // then
      expect(result).to.equal(variables);
    }));


    it('should be called with raw variables', inject(async function(variableResolver) {

      // given
      const rawVariables = { Process_1: [] };

      sinon.stub(variableResolver, 'computeRawVariables').resolves(rawVariables);

      const spy = sinon.spy(variableResolver, 'computeVariables');

      // when
      await variableResolver.getVariables();

      // then
      expect(spy).to.have.been.calledOnceWithExactly(rawVariables);
    }));


    it('should fire <variableResolver.parseVariables>', inject(async function(variableResolver, eventBus) {

      // given
      const spy = sinon.spy();

      eventBus.on('variableResolver.parseVariables', spy);

      // when
      await variableResolver.computeVariables({});

      // then
      expect(spy).to.have.been.calledOnce;
    }));

  });


  describe('#invalidateCache', function() {

    it('should be called on diagram change', inject(function(variableResolver, eventBus) {

      // given
      const spy = sinon.spy(variableResolver, 'invalidateCache');

      // when
      eventBus.fire('commandStack.changed');

      // then
      expect(spy).to.have.been.calledOnce;
    }));

  });

});
