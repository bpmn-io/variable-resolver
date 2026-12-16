import { expect } from 'chai';

import sinon from 'sinon';

import ZeebeModdle from 'zeebe-bpmn-moddle/resources/zeebe.json';

import { getBusinessObject, is } from 'bpmn-js/lib/util/ModelUtil';

import { bootstrapModeler, clearBpmnJS, inject } from 'test/TestHelper';

import { ZeebeVariableResolverModule } from 'lib/';

import simpleXML from 'test/fixtures/zeebe/simple.bpmn';
import feel100XML from 'test/fixtures/zeebe/mappings/feel-100.bpmn';
import emptyXML from 'test/fixtures/zeebe/empty.bpmn';
import complexXML from 'test/fixtures/zeebe/complex.bpmn';
import errorsXML from 'test/fixtures/zeebe/errors.bpmn';
import complexSubProcessMappingConflictingXML from 'test/fixtures/zeebe/complex.sub-process-mapping-conflict.bpmn';
import agenticAdHocSubProcessXML from 'test/fixtures/zeebe/ad-hoc-sub-process.agentic.bpmn';
import agenticAdHocSubProcessLocalScopeXML from 'test/fixtures/zeebe/ad-hoc-sub-process.agentic-local-scope.bpmn';
import agenticTaskXML from 'test/fixtures/zeebe/task.agentic.bpmn';
import adHocSubProcessOutputCollectionLeakXML from 'test/fixtures/zeebe/ad-hoc-sub-process.output-collection-leak.bpmn';
import connectorsXML from 'test/fixtures/zeebe/connectors.bpmn';
import connectorsSubProcessXML from 'test/fixtures/zeebe/connectors.sub-process.bpmn';
import connectorsOutputMappingXML from 'test/fixtures/zeebe/connectors.output-mapping.bpmn';
import ioMappingsXML from 'test/fixtures/zeebe/ioMappings.bpmn';
import ioMappingsStaticXML from 'test/fixtures/zeebe/ioMappings.static.bpmn';
import ioMappingsContextXML from 'test/fixtures/zeebe/ioMappings.context.bpmn';
import ioMappingsEmptyXML from 'test/fixtures/zeebe/ioMappings.empty.bpmn';
import ioMappingsNullXML from 'test/fixtures/zeebe/ioMappings.null.bpmn';
import ioMappingsHierarchicalNamesXML from 'test/fixtures/zeebe/ioMappings.hierarchical-names.bpmn';
import subprocessNoOutputMappingXML from 'test/fixtures/zeebe/sub-process.no-output-mapping.bpmn';
import longBrokenExpressionXML from 'test/fixtures/zeebe/long-broken-expression.bpmn';
import immediatelyBrokenExpressionXML from 'test/fixtures/zeebe/immediately-broken-expression.bpmn';
import typeResolutionXML from 'test/fixtures/zeebe/type-resolution.bpmn';
import usedVariablesXML from 'test/fixtures/zeebe/used-variables.bpmn';
import usedVariablesScopesXML from 'test/fixtures/zeebe/used-variables.scopes.bpmn';
import readWriteXML from 'test/fixtures/zeebe/read-write.bpmn';
import readWriteHierarchicalXML from 'test/fixtures/zeebe/read-write.hierarchical.bpmn';
import filteringXML from 'test/fixtures/zeebe/filtering.bpmn';

import VariableProvider from 'lib/VariableProvider';
import { getInputOutput } from '../../../lib/base/util/ExtensionElementsUtil';
import { mergeEntries } from '../../../lib/base/VariableResolver';


describe('ZeebeVariableResolver', function() {

  describe('#registerProvider', function() {

    beforeEach(
      bootstrapModeler(emptyXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ]
      })
    );


    it('should register additional providers', inject(async function(variableResolver) {

      // given
      const spy = sinon.spy();
      const resolver = {
        getVariables: spy
      };

      // when
      variableResolver.registerProvider(resolver);
      await variableResolver.getVariables();

      // then
      expect(spy).to.have.been.calledOnce;
    }));


    it('should only call provider when required', inject(async function(variableResolver) {

      // given
      const spy = sinon.spy();
      const resolver = {
        getVariables: spy
      };

      // when
      variableResolver.registerProvider(resolver);

      // then
      expect(spy).not.to.have.been.called;
    }));


    it('should supply variables', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ { name: 'foo', type: 'String', scope: root } ],
        variableResolver
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([ { name: 'foo', type: 'String', scope: 'Process_1' } ]);
    }));


    it('should be side-effect free', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      const variable = {
        name: 'foo',
        type: 'String',
        entries: [
          {
            name: 'bar'
          }
        ]
      };

      createProvider({
        variables: [ variable ],
        variableResolver
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables[0].scope).to.exist;
      expect(variable.scope).not.to.exist;
      expect(Object.keys(variable)).to.have.length(3);
      expect(Object.keys(variable.entries[0])).to.have.length(1);
    }));


    it('should allow multiple providers', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ { name: 'foo', type: 'String', scope: root } ],
        variableResolver
      });
      createProvider({
        variables: [ { name: 'bar', type: 'String', scope: root } ],
        variableResolver
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([ { name: 'foo', type: 'String', scope: 'Process_1' }, { name: 'bar', type: 'String', scope: 'Process_1' } ]);

    }));


    it('should add provider meta-data', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      const variableProvider = createProvider({
        variables: [ { name: 'foo', type: 'String', scope: root } ],
        variableResolver
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      const provider = variables[0].provider;

      // then
      expect(provider).to.exist;
      expect(provider).to.have.length(1);
      expect(provider[0]).to.equal(variableProvider);

    }));


    describe('async', function() {

      beforeEach(
        bootstrapModeler(simpleXML, {
          additionalModules: [
            ZeebeVariableResolverModule
          ]
        })
      );


      it('should allow multiple async providers', inject(async function(variableResolver, elementRegistry) {

        // given
        const root = elementRegistry.get('Process_1');

        createProvider({
          variables: [ { name: 'foo', type: 'String', scope: root } ],
          variableResolver,
          delay: 1
        });
        createProvider({
          variables: [ { name: 'bar', type: 'String', scope: root } ],
          variableResolver,
          delay: 1
        });

        // when
        const variables = await variableResolver.getVariablesForElement(root);

        // then
        expect(variables).to.variableEqual(
          [
            { name: 'foo', type: 'String', scope: 'Process_1' },
            { name: 'bar', type: 'String', scope: 'Process_1' }
          ]);

      }));

    });

  });


  describe('caching', function() {

    beforeEach(
      bootstrapModeler(emptyXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ]
      })
    );


    it('should cache results', inject(async function(variableResolver) {

      // given
      const spy = sinon.spy();
      const resolver = {
        getVariables: spy
      };
      variableResolver.registerProvider(resolver);

      // when
      await variableResolver.getVariables();
      await variableResolver.getVariables();

      // then
      expect(spy).to.have.been.calledOnce;
    }));


    it('should refresh on commandstack changed', inject(async function(variableResolver, eventBus) {

      // given
      const spy = sinon.spy();
      const resolver = {
        getVariables: spy
      };

      variableResolver.registerProvider(resolver);

      // when
      await variableResolver.getVariables();
      eventBus.fire('commandStack.changed');
      await variableResolver.getVariables();

      // then
      expect(spy).to.have.been.calledTwice;
    }));


    it('should refresh on diagram clear', inject(async function(variableResolver, eventBus) {

      // given
      const spy = sinon.spy();
      const resolver = {
        getVariables: spy
      };

      variableResolver.registerProvider(resolver);

      // when
      await variableResolver.getVariables();
      eventBus.fire('diagram.clear');
      await variableResolver.getVariables();

      // then
      expect(spy).to.have.been.calledTwice;
    }));


    it('should refresh on diagram import.done', inject(async function(variableResolver, eventBus) {

      // given
      const spy = sinon.spy();
      const resolver = {
        getVariables: spy
      };

      variableResolver.registerProvider(resolver);

      // when
      await variableResolver.getVariables();
      eventBus.fire('import.done');
      await variableResolver.getVariables();

      // then
      expect(spy).to.have.been.calledTwice;
    }));


    it('should refresh on variables.changed', inject(async function(variableResolver, eventBus) {

      // given
      const spy = sinon.spy();
      const resolver = {
        getVariables: spy
      };

      variableResolver.registerProvider(resolver);

      // when
      await variableResolver.getVariables();
      eventBus.fire('variables.changed');
      await variableResolver.getVariables();

      // then
      expect(spy).to.have.been.calledTwice;
    }));


    it('should refresh on new resolver', inject(async function(variableResolver, eventBus) {

      // given
      const spy = sinon.spy();
      const secondSpy = sinon.spy();

      const resolver = {
        getVariables: spy
      };
      const secondResolver = {
        getVariables: secondSpy
      };

      variableResolver.registerProvider(resolver);

      // when
      await variableResolver.getVariables();

      variableResolver.registerProvider(secondResolver);

      await variableResolver.getVariables();


      // then
      expect(spy).to.have.been.calledTwice;
      expect(secondSpy).to.have.been.calledOnce;

    }));

  });


  describe('sliced resolution', function() {

    beforeEach(
      bootstrapModeler(feel100XML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );

    it('should not block the main thread', inject(
      async function(variableResolver) {

        // given
        const calls = [];

        variableResolver.registerProvider({
          getVariables(element) {
            if (element.id === 'Process_feel_100') {
              setTimeout(() => calls.push('task'), 0);
            }
          }
        });

        // when
        await variableResolver.getVariables();

        calls.push('resolved');

        // then
        expect(calls).to.eql([ 'task', 'resolved' ]);
      }
    ));


    it('should stop once destroyed', inject(
      async function(variableResolver, eventBus) {

        // given
        const parseSpy = sinon.spy();

        eventBus.on('variableResolver.parseVariables', parseSpy);

        variableResolver.registerProvider({
          getVariables(element) {
            if (element.id === 'Process_feel_100') {
              setTimeout(() => clearBpmnJS(), 0);
            }
          }
        });

        // when
        const variables = await variableResolver.getVariables();

        // then
        expect(variables).to.eql({});
        expect(parseSpy).not.to.have.been.called;
      }
    ));

  });


  describe('deferred computation', function() {

    beforeEach(
      bootstrapModeler(simpleXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );

    let provider, parseSpy;

    beforeEach(inject(function(variableResolver, eventBus) {
      provider = { getVariables: sinon.spy() };

      variableResolver.registerProvider(provider);

      sinon.spy(variableResolver, '_generateRawVariables');

      parseSpy = sinon.spy();

      eventBus.on('variableResolver.parseVariables', parseSpy);
    }));


    it('should not compute on change', inject(
      async function(variableResolver, eventBus, elementRegistry, modeling) {

        // given
        let promise;

        eventBus.on('commandStack.changed', () => {
          promise = variableResolver.getVariablesForElement(
            elementRegistry.get('ServiceTask_1')
          );
        });

        // when
        modeling.moveElements([ elementRegistry.get('ServiceTask_1') ], { x: 50, y: 0 });

        // then
        expect(promise).to.exist;
        expect(variableResolver._generateRawVariables).not.to.have.been.called;
        expect(provider.getVariables).not.to.have.been.called;

        await flushMicrotasks();

        expect(variableResolver._generateRawVariables).not.to.have.been.called;
        expect(provider.getVariables).not.to.have.been.called;

        await promise;

        expect(variableResolver._generateRawVariables).to.have.been.calledOnce;
        expect(provider.getVariables).to.have.been.called;
        expect(parseSpy).to.have.been.calledOnce;
      }
    ));


    it('should compute after next frame', inject(
      async function(variableResolver, eventBus, elementRegistry, modeling) {

        // given
        const calls = [];

        let promise;

        eventBus.on('commandStack.changed', () => {
          promise = variableResolver.getVariables();
        });

        provider.getVariables = () => {
          calls.push('compute');
        };

        // when
        modeling.moveElements([ elementRegistry.get('ServiceTask_1') ], { x: 50, y: 0 });

        requestAnimationFrame(() => {
          calls.push('frame');
        });

        await promise;

        // then
        expect(calls[0]).to.eql('frame');
        expect(calls).to.include('compute');
      }
    ));


    it('should compute latest state', inject(
      async function(variableResolver, eventBus, elementRegistry, modeling, moddle) {

        // given
        const serviceTask = elementRegistry.get('ServiceTask_1');

        let promise;

        eventBus.once('commandStack.changed', () => {
          promise = variableResolver.getVariables();
        });

        modeling.moveElements([ serviceTask ], { x: 50, y: 0 });

        // when
        modeling.updateProperties(serviceTask, {
          extensionElements: createOutputMapping(moddle, 'foo')
        });

        const variables = await promise;

        // then
        expect(variables.Process_1).to.variableEqual([
          { name: 'foo', scope: 'Process_1', origin: [ 'ServiceTask_1' ] }
        ]);

        expect(variableResolver._generateRawVariables).to.have.been.calledOnce;
        expect(parseSpy).to.have.been.calledOnce;
      }
    ));


    it('should compute once for multiple changes', inject(
      async function(variableResolver, eventBus) {

        // given
        const promises = [];

        // when
        for (let i = 0; i < 10; i++) {
          eventBus.fire('commandStack.changed');

          promises.push(variableResolver.getVariables());
        }

        const results = await Promise.all(promises);

        // then
        expect(variableResolver._generateRawVariables).to.have.been.calledOnce;
        expect(parseSpy).to.have.been.calledOnce;

        results.forEach(result => {
          expect(result).to.equal(results[0]);
        });
      }
    ));


    it('should compute once for changes while computing', inject(
      async function(variableResolver, eventBus) {

        // given
        let started, release;

        const computationStarted = new Promise(resolve => {
          started = resolve;
        });

        const computationReleased = new Promise(resolve => {
          release = resolve;
        });

        provider.getVariables = element => {
          if (!is(element, 'bpmn:Process')) {
            return;
          }

          started();

          return computationReleased;
        };

        const promise = variableResolver.getVariables();

        await computationStarted;

        // when
        const promises = [];

        for (let i = 0; i < 5; i++) {
          eventBus.fire('commandStack.changed');

          promises.push(variableResolver.getVariables());

          await delay(20);
        }

        release();

        await Promise.all([ promise, ...promises ]);

        // then
        expect(variableResolver._generateRawVariables).to.have.been.calledTwice;
        expect(parseSpy).to.have.been.calledTwice;
      }
    ));


    it('should compute anew if changed while computing', inject(
      async function(variableResolver, eventBus, elementRegistry) {

        // given
        const root = elementRegistry.get('Process_1');

        let name = 'outdated';

        let started;

        const computationStarted = new Promise(resolve => {
          started = resolve;
        });

        provider.getVariables = async element => {
          if (!is(element, 'bpmn:Process')) {
            return;
          }

          const variables = [ { name, scope: root } ];

          started();

          await new Promise(resolve => setTimeout(resolve, 10));

          return variables;
        };

        const promise = variableResolver.getVariables();

        await computationStarted;

        // when
        name = 'latest';

        eventBus.fire('variables.changed');

        const outdatedVariables = await promise;
        const variables = await variableResolver.getVariables();

        // then
        expect(outdatedVariables.Process_1).to.variableEqual([
          { name: 'outdated', scope: 'Process_1' }
        ]);

        expect(variables.Process_1).to.variableEqual([
          { name: 'latest', scope: 'Process_1' }
        ]);
      }
    ));


    it('should not parse if destroyed while provider is pending', inject(
      async function(variableResolver, eventBus) {

        // given
        let started, resolveProvider;

        const providerStarted = new Promise(resolve => {
          started = resolve;
        });

        provider.getVariables = element => {
          if (!is(element, 'bpmn:Process')) {
            return;
          }

          started();

          return new Promise(resolve => {
            resolveProvider = resolve;
          });
        };

        const promise = variableResolver.getVariables();

        await providerStarted;

        // when
        clearBpmnJS();

        resolveProvider([ { name: 'foo' } ]);

        // then
        expect(await promise).to.eql({});
        expect(parseSpy).not.to.have.been.called;
      }
    ));


    it('should not reject if destroyed while provider is pending', inject(
      async function(variableResolver, eventBus) {

        // given
        let started, rejectProvider;

        const providerStarted = new Promise(resolve => {
          started = resolve;
        });

        provider.getVariables = element => {
          if (!is(element, 'bpmn:Process')) {
            return;
          }

          started();

          return new Promise((resolve, reject) => {
            rejectProvider = reject;
          });
        };

        const promise = variableResolver.getVariables();

        await providerStarted;

        // when
        clearBpmnJS();

        rejectProvider(new Error('failed'));

        // then
        expect(await promise).to.eql({});
      }
    ));


    it('should not compute after destroy', inject(
      async function(variableResolver, eventBus) {

        // given
        eventBus.fire('commandStack.changed');

        const promise = variableResolver.getVariables();

        // when
        clearBpmnJS();

        // then
        expect(await promise).to.eql({});

        await nextFrame();

        expect(variableResolver._generateRawVariables).not.to.have.been.called;
        expect(provider.getVariables).not.to.have.been.called;
      }
    ));


    it('should resolve in request order', inject(
      async function(variableResolver, eventBus, elementRegistry) {

        // given
        const order = [];

        // when
        eventBus.fire('commandStack.changed');

        const first = variableResolver.getVariablesForElement(
          elementRegistry.get('ServiceTask_1')
        ).then(() => order.push('ServiceTask_1'));

        eventBus.fire('commandStack.changed');

        const second = variableResolver.getVariablesForElement(
          elementRegistry.get('ServiceTask_2')
        ).then(() => order.push('ServiceTask_2'));

        await Promise.all([ first, second ]);

        // then
        expect(order).to.eql([ 'ServiceTask_1', 'ServiceTask_2' ]);
        expect(variableResolver._generateRawVariables).to.have.been.calledOnce;
        expect(parseSpy).to.have.been.calledOnce;
      }
    ));


    it('should compute after latest change was painted', inject(
      async function(variableResolver, eventBus) {

        // given
        const calls = [];

        provider.getVariables = element => {
          if (is(element, 'bpmn:Process')) {
            calls.push('compute');
          }
        };

        eventBus.fire('commandStack.changed');

        const promise = variableResolver.getVariables();

        // when
        requestAnimationFrame(() => {
          calls.push('frame');

          // changed after the frame, before the computation started
          eventBus.fire('commandStack.changed');

          variableResolver.getVariables();

          requestAnimationFrame(() => {
            calls.push('next frame');
          });
        });

        await promise;

        // then
        expect(calls).to.eql([ 'frame', 'next frame', 'compute' ]);
      }
    ));


    it('should use provider registered while pending', inject(
      async function(variableResolver, eventBus) {

        // given
        eventBus.fire('commandStack.changed');

        const promise = variableResolver.getVariables();

        // when
        variableResolver.registerProvider({
          getVariables(element) {
            if (is(element, 'bpmn:Process')) {
              return [ { name: 'late' } ];
            }
          }
        });

        const variables = await promise;

        // then
        expect(variables.Process_1).to.variableEqual([
          { name: 'late', scope: 'Process_1' }
        ]);

        expect(variableResolver._generateRawVariables).to.have.been.calledOnce;
      }
    ));


    it('should compute diagram imported while pending', inject(
      async function(variableResolver, eventBus, bpmnjs, moddle) {

        // given
        const { rootElement: definitions } = await moddle.fromXML(ioMappingsXML);

        eventBus.fire('commandStack.changed');

        const promise = variableResolver.getVariables();

        // when
        await bpmnjs.importDefinitions(definitions);

        const variables = await promise;

        // then
        expect(Object.keys(variables)).to.have.members(
          definitions.get('rootElements').map(element => element.id)
        );

        expect(variableResolver._generateRawVariables).to.have.been.calledOnce;
      }
    ));


    it('should reject if provider fails', inject(
      async function(variableResolver, eventBus) {

        // given
        provider.getVariables = () => {
          throw new Error('failed');
        };

        eventBus.fire('commandStack.changed');

        // when
        const error = await variableResolver.getVariables().catch(error => error);

        // then
        expect(error).to.be.an('error');
        expect(error.message).to.eql('failed');

        // but when
        provider.getVariables = () => {};

        eventBus.fire('commandStack.changed');

        // then
        expect(await variableResolver.getVariables()).to.have.property('Process_1');
      }
    ));


    it('should settle if provider changes variables while computing', inject(
      async function(variableResolver, eventBus) {

        // given
        provider.getVariables = sinon.spy(element => {
          if (is(element, 'bpmn:Process')) {
            Promise.resolve().then(() => eventBus.fire('variables.changed'));
          }
        });

        // when
        const variables = await variableResolver.getVariables();

        // then
        expect(variables).to.have.property('Process_1');

        expect(variableResolver._generateRawVariables).to.have.been.calledOnce;

        await nextFrame();

        expect(variableResolver._generateRawVariables).to.have.been.calledOnce;
      }
    ));


    it('should settle while async provider keeps changing', inject(
      async function(variableResolver, eventBus) {

        // given
        provider.getVariables = async element => {
          if (is(element, 'bpmn:Process')) {
            await delay(30);
          }
        };

        let changes = 0;

        const interval = setInterval(() => {
          changes++;

          eventBus.fire('commandStack.changed');

          variableResolver.getVariables();
        }, 20);

        // when
        try {
          await Promise.race([
            variableResolver.getVariables(),

            delay(1000).then(() => {
              throw new Error('not settled');
            })
          ]);
        } finally {
          clearInterval(interval);
        }

        // then
        expect(changes).to.be.above(0);
        expect(variableResolver._generateRawVariables.callCount).to.be.within(1, 3);
      }
    ));


    it('should recover from lost timers', inject(
      async function(variableResolver, eventBus) {

        // given
        const clock = sinon.useFakeTimers();

        let promise;

        try {
          eventBus.fire('commandStack.changed');

          promise = variableResolver.getVariables();
        } finally {
          clock.restore();
        }

        // when
        variableResolver.invalidateCache();

        // then
        expect(await variableResolver.getVariables()).to.have.property('Process_1');
        expect(await promise).to.have.property('Process_1');
      }
    ));


    it('should resolve with fake timers', inject(
      async function(variableResolver, eventBus) {

        // given
        const clock = sinon.useFakeTimers();

        try {
          eventBus.fire('commandStack.changed');

          const promise = variableResolver.getVariables();

          // when
          await clock.runAllAsync();

          // then
          expect(await promise).to.have.property('Process_1');
        } finally {
          clock.restore();
        }
      }
    ));

  });


  describe('merging', function() {

    beforeEach(
      bootstrapModeler(simpleXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ]
      })
    );


    it('should merge variables of same scope and same name', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ { name: 'foo', type: 'String', scope: root } ],
        variableResolver,
        origin: 'Process_1'
      });
      createProvider({
        variables: [ { name: 'foo', type: 'String', scope: root } ],
        variableResolver,
        origin: 'ServiceTask_1'
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([
        { name: 'foo', type: 'String', scope: 'Process_1', origin: [ 'ServiceTask_1', 'Process_1' ] }
      ]);
    }));


    it('should not merge variables of different scopes and same name', inject(async function(variableResolver, elementRegistry) {

      // given
      const serviceTask1 = elementRegistry.get('ServiceTask_1'),
            serviceTask2 = elementRegistry.get('ServiceTask_2');

      createProvider({
        variables: [ { name: 'foo', type: 'String', scope: serviceTask1 } ],
        variableResolver,
        origin: 'ServiceTask_1'
      });
      createProvider({
        variables: [ { name: 'foo', type: 'String', scope: serviceTask2 } ],
        variableResolver,
        origin: 'ServiceTask_2'
      });

      // when
      let variables = await variableResolver.getVariablesForElement(serviceTask1);

      // then
      expect(variables).to.variableEqual([
        { name: 'foo', type: 'String', scope: 'ServiceTask_1', origin: [ 'ServiceTask_1' ] },
      ]);

      // when
      variables = await variableResolver.getVariablesForElement(serviceTask2);

      // then
      expect(variables).to.variableEqual([
        { name: 'foo', type: 'String', scope: 'ServiceTask_2', origin: [ 'ServiceTask_2' ] },
      ]);
    }));


    it('should merge variables types', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ { name: 'foo', type: 'String' } ],
        variableResolver
      });
      createProvider({
        variables: [ { name: 'foo', type: 'Number' } ],
        variableResolver
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([ { name: 'foo', type: 'Number|String' } ]);
    }));


    it('should merge variables list type', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [
          { name: 'noList', type: 'String' },
          { name: 'optionalList', type: 'String', isList: true },
          { name: 'allList', type: 'String', isList: true }
        ],
        variableResolver
      });
      createProvider({
        variables: [
          { name: 'noList', type: 'String' },
          { name: 'optionalList', type: 'String' },
          { name: 'allList', type: 'String', isList: true }
        ],
        variableResolver
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([
        { name: 'noList', type: 'String', isList: false },
        { name: 'optionalList', type: 'String', isList: 'optional' },
        { name: 'allList', type: 'String', isList: true }
      ]);
    }));


    it('should merge variables entries', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ {
          name: 'foo',
          entries: [
            {
              name: 'bar',
              entries: [
                { name: 'a' }
              ]
            }
          ]
        },
        {
          name: 'qux'
        } ],
        variableResolver
      });
      createProvider({
        variables: [ {
          name: 'foo',
          entries: [
            {
              name: 'bar',
              entries: [ { name: 'b' } ]
            },
            { name: 'baz' }
          ]
        },
        {
          name: 'qux',
          entries: [ {
            name: 'quz'
          } ]
        } ],
        variableResolver
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([ {
        name: 'foo', entries: [
          {
            name: 'bar',
            entries: [
              { name: 'a' },
              { name: 'b' }
            ]
          },
          {
            name: 'baz'
          }
        ]
      },
      {
        name: 'qux', entries: [
          { name: 'quz' }
        ]
      }
      ]);
    }));


    it('should type nested entry with no value as Null', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ {
          name: 'a',
          entries: [
            {
              name: 'b',
              entries: [
                { name: 'c' }
              ]
            }
          ]
        } ],
        variableResolver
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([ {
        name: 'a',
        entries: [
          {
            name: 'b',
            entries: [
              { name: 'c', type: 'Null' }
            ]
          }
        ]
      } ]);
    }));


    it('should not fail when merging entries with mixed type presence', inject(async function(variableResolver, elementRegistry) {

      // given - one provider supplies a type, the other does not
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ {
          name: 'a',
          type: 'String',
          entries: [
            { name: 'b', type: 'Number' }
          ]
        } ],
        variableResolver
      });
      createProvider({
        variables: [ {
          name: 'a',
          entries: [
            { name: 'b' }
          ]
        } ],
        variableResolver
      });

      // when / then - should not throw
      const variables = await variableResolver.getVariablesForElement(root);

      expect(variables).to.variableEqual([ {
        name: 'a',
        type: 'String',
        entries: [
          { name: 'b', type: 'Number' }
        ]
      } ]);
    }));


    it('should merge many variables from multiple providers efficiently', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      const variables = [];
      for (let i = 0; i < 50; i++) {
        variables.push({ name: 'var_' + i, type: 'String', scope: root });
      }

      createProvider({ variables, variableResolver, origin: 'Process_1' });
      createProvider({ variables, variableResolver, origin: 'ServiceTask_1' });

      // when
      const result = await variableResolver.getVariablesForElement(root);

      // then
      expect(result).to.have.length(50);
      expect(result[0].origin).to.have.length(2);
      expect(result[31].origin).to.have.length(2);
    }));


    it('should not fail on infinite loop', function() {

      // given
      const source = {
        name: 'foo',
        entries: []
      };

      source.entries.push(source);

      const target = {
        name: 'foo',
        entries: []
      };

      target.entries.push(target);

      // when
      mergeEntries(source, target);

      // then
      expect([ target ]).to.variableEqual([ { name: 'foo' } ]);
    });

  });


  describe('variants', function() {

    beforeEach(
      bootstrapModeler(simpleXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ]
      })
    );


    it('should expose per-writer variants', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ { name: 'foo', type: 'String', scope: root } ],
        variableResolver,
        origin: 'Process_1'
      });
      createProvider({
        variables: [ {
          name: 'foo',
          type: 'Context',
          scope: root,
          entries: [
            { name: 'bar', type: 'Number' }
          ]
        } ],
        variableResolver,
        origin: 'ServiceTask_1'
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([
        {
          name: 'foo',
          type: 'Context|String',
          scope: 'Process_1',
          origin: [ 'Process_1', 'ServiceTask_1' ],
          entries: [
            { name: 'bar', type: 'Number' }
          ],
          variants: [
            {
              name: 'foo',
              type: 'String',
              scope: 'Process_1',
              origin: [ 'Process_1' ]
            },
            {
              name: 'foo',
              type: 'Context',
              scope: 'Process_1',
              origin: [ 'ServiceTask_1' ],
              entries: [
                { name: 'bar', type: 'Number' }
              ]
            }
          ]
        }
      ]);
    }));


    it('should not leak entries between variants', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ { name: 'foo', type: 'String', scope: root } ],
        variableResolver,
        origin: 'Process_1'
      });
      createProvider({
        variables: [ {
          name: 'foo',
          type: 'Context',
          scope: root,
          entries: [
            { name: 'bar', type: 'Number' }
          ]
        } ],
        variableResolver,
        origin: 'ServiceTask_1'
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      const stringVariant = variables[0].variants.find(v => v.origin[0].id === 'Process_1');

      expect(stringVariant.entries).not.to.exist;
    }));


    it('should expose one variant per writer', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ { name: 'foo', type: 'String', scope: root } ],
        variableResolver,
        origin: 'Process_1'
      });
      createProvider({
        variables: [ { name: 'foo', type: 'Number', scope: root } ],
        variableResolver,
        origin: 'ServiceTask_1'
      });
      createProvider({
        variables: [ { name: 'foo', type: 'Boolean', scope: root } ],
        variableResolver,
        origin: 'ServiceTask_2'
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([
        {
          name: 'foo',
          type: 'Boolean|Number|String',
          scope: 'Process_1',
          origin: [ 'Process_1', 'ServiceTask_1', 'ServiceTask_2' ],
          variants: [
            { name: 'foo', type: 'String', origin: [ 'Process_1' ] },
            { name: 'foo', type: 'Number', origin: [ 'ServiceTask_1' ] },
            { name: 'foo', type: 'Boolean', origin: [ 'ServiceTask_2' ] }
          ]
        }
      ]);
    }));


    it('should expose single variant for single writer', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ { name: 'foo', type: 'String', scope: root } ],
        variableResolver,
        origin: 'Process_1'
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([
        {
          name: 'foo',
          type: 'String',
          scope: 'Process_1',
          origin: [ 'Process_1' ],
          variants: [
            { name: 'foo', type: 'String', detail: 'String', scope: 'Process_1', origin: [ 'Process_1' ] }
          ]
        }
      ]);
    }));


    it('should split hierarchical variables per writer', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ { name: 'foo.bar', type: 'String', scope: root } ],
        variableResolver,
        origin: 'Process_1'
      });
      createProvider({
        variables: [ { name: 'foo.woop', type: 'String', scope: root } ],
        variableResolver,
        origin: 'ServiceTask_1'
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([
        {
          name: 'foo',
          type: 'Context',
          scope: 'Process_1',
          entries: [
            { name: 'bar', type: 'String' },
            { name: 'woop', type: 'String' }
          ],
          variants: [
            {
              name: 'foo',
              type: 'Context',
              origin: [ 'Process_1' ],
              entries: [
                { name: 'bar', type: 'String' }
              ]
            },
            {
              name: 'foo',
              type: 'Context',
              origin: [ 'ServiceTask_1' ],
              entries: [
                { name: 'woop', type: 'String' }
              ]
            }
          ]
        }
      ]);
    }));


    it('should combine contributions of same element', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ { name: 'foo', type: 'String', scope: root } ],
        variableResolver,
        origin: 'ServiceTask_1'
      });
      createProvider({
        variables: [ { name: 'foo', type: 'Number', scope: root } ],
        variableResolver,
        origin: 'ServiceTask_1'
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([
        {
          name: 'foo',
          type: 'Number|String',
          origin: [ 'ServiceTask_1' ],
          variants: [
            { name: 'foo', type: 'Number|String', origin: [ 'ServiceTask_1' ] }
          ]
        }
      ]);
    }));


    it('should keep variants scoped per variable record', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');
      const task = elementRegistry.get('ServiceTask_1');

      createProvider({
        variables: [ { name: 'foo', type: 'String', scope: root } ],
        variableResolver,
        origin: 'Process_1'
      });
      createProvider({
        variables: [ {
          name: 'foo',
          type: 'Context',
          scope: task,
          entries: [
            { name: 'secret', type: 'Number' }
          ]
        } ],
        variableResolver,
        origin: 'ServiceTask_1'
      });

      // when
      const variables = await variableResolver.getProcessVariables(root);

      // then
      expect(variables).to.variableEqual([
        {
          name: 'foo',
          type: 'String',
          scope: 'Process_1',
          origin: [ 'Process_1' ],
          variants: [
            {
              name: 'foo',
              type: 'String',
              scope: 'Process_1',
              origin: [ 'Process_1' ]
            }
          ]
        },
        {
          name: 'foo',
          type: 'Context',
          scope: 'ServiceTask_1',
          origin: [ 'ServiceTask_1' ],
          variants: [
            {
              name: 'foo',
              type: 'Context',
              scope: 'ServiceTask_1',
              origin: [ 'ServiceTask_1' ],
              entries: [
                { name: 'secret', type: 'Number' }
              ]
            }
          ]
        }
      ]);

      const rootRecord = variables.find(v => v.name === 'foo' && v.scope.id === 'Process_1');

      expect(rootRecord.variants).to.have.lengthOf(1);
      expect(rootRecord.variants[0].entries).not.to.exist;
      expect(rootRecord.variants[0].scope.id).to.eql('Process_1');
    }));

  });


  describe('hierarchical names', function() {

    beforeEach(
      bootstrapModeler(simpleXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ]
      })
    );


    it('should expand name', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ { name: 'foo.bar', type: 'String', scope: root } ],
        variableResolver,
        origin: 'Process_1'
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([
        {
          name: 'foo',
          type: 'Context',
          scope: 'Process_1',
          entries: [
            { name: 'bar', type: 'String', scope: 'Process_1' }
          ]
        }
      ]);
    }));


    it('should merge same prefix variables with same scope', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ { name: 'foo.bar', type: 'String', scope: root } ],
        variableResolver,
        origin: 'Process_1'
      });
      createProvider({
        variables: [ { name: 'foo.woop', type: 'String', scope: root } ],
        variableResolver,
        origin: 'ServiceTask_1'
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([
        {
          name: 'foo',
          type: 'Context',
          scope: 'Process_1',
          entries: [
            { name: 'bar', type: 'String', scope: 'Process_1' },
            { name: 'woop', type: 'String', scope: 'Process_1' }
          ]
        }
      ]);
    }));


    it('should merge same prefix variables with different types', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [ { name: 'foo.bar', type: 'String', scope: root } ],
        variableResolver,
        origin: 'Process_1'
      });
      createProvider({
        variables: [ { name: 'foo.bar', type: 'Boolean', scope: root } ],
        variableResolver,
        origin: 'Process_1'
      });
      createProvider({
        variables: [ { name: 'foo.bar.woop', type: 'Number', scope: root } ],
        variableResolver,
        origin: 'Process_1'
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([
        {
          name: 'foo',
          type: 'Context',
          scope: 'Process_1',
          entries: [
            {
              name: 'bar',
              type: 'Boolean|Context|String',
              scope: 'Process_1',
              entries: [
                { name: 'woop', type: 'Number', scope: 'Process_1' }
              ]
            }
          ]
        }
      ]);
    }));


    it('should not merge same prefix variables with different scope', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');
      const serviceTask = elementRegistry.get('ServiceTask_1');

      createProvider({
        variables: [ { name: 'foo.bar', type: 'String', scope: root } ],
        variableResolver,
        origin: 'Process_1'
      });
      createProvider({
        variables: [ { name: 'foo.woop', type: 'String', scope: serviceTask } ],
        variableResolver,
        origin: 'ServiceTask_1'
      });

      // when
      const processVariables = await variableResolver.getVariablesForElement(root);

      // then
      expect(processVariables).to.variableEqual([
        {
          name: 'foo',
          type: 'Context',
          scope: 'Process_1',
          entries: [
            { name: 'bar', type: 'String', scope: 'Process_1' }
          ]
        }
      ]);

      // when
      const serviceTaskVariables = await variableResolver.getVariablesForElement(serviceTask);

      // then
      expect(serviceTaskVariables).to.variableEqual([
        {
          name: 'foo',
          type: 'Context',
          scope: 'Process_1',
          entries: [
            { name: 'bar', type: 'String', scope: 'Process_1' }
          ]
        },
        {
          name: 'foo',
          type: 'Context',
          scope: 'ServiceTask_1',
          entries: [
            { name: 'woop', type: 'String', scope: 'ServiceTask_1' }
          ]
        }
      ]);
    }));

  });


  describe('editor compatibility', function() {

    beforeEach(
      bootstrapModeler(simpleXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ]
      })
    );


    it('should map type => details', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      createProvider({
        variables: [
          {
            name: 'a',
            type: 'String',
            entries: [
              { name: 'b', type: 'Number' }
            ]
          }
        ],
        variableResolver
      });

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([
        { name: 'a', detail: 'String', entries: [
          { name: 'b', detail: 'Number' }
        ] },
      ]);
    }));

  });


  describe('scope', function() {

    beforeEach(
      bootstrapModeler(complexXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should extract process variables - process', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      // own variables
      expect(variables).to.variableEqual([
        { name: 'variable1', origin: [ 'Task_1' ], scope: 'Process_1' },
        { name: 'variable2', origin: [ 'Task_1' ], scope: 'Process_1' },
      ]);
    }));


    it('should extract process variables - sub process', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('Task_2');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      // own + all variables from parent scope
      expect(variables).to.variableEqual([
        { name: 'variable1', origin: [ 'Task_1' ], scope: 'Process_1' },
        { name: 'variable2', origin: [ 'Task_1' ], scope: 'Process_1' },
        { name: 'variable3', origin: [ 'SubProcess_1', 'Task_2' ], scope: 'SubProcess_1' }
      ]);
    }));


    describe('additional variables', function() {

      it('should scope / global', inject(async function(variableResolver, elementRegistry) {

        // given
        const task = elementRegistry.get('Task_3');

        // task has no output mapping, variable bubbles
        createProvider({
          variables: [ { name: 'globalVar' } ],
          origin: 'Task_3',
          variableResolver
        });

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        // own + all variables from parent scope
        expect(variables).to.variableEqual([
          { name: 'variable1', origin: [ 'Task_1' ], scope: 'Process_1' },
          { name: 'variable2', origin: [ 'Task_1' ], scope: 'Process_1' },
          { name: 'variable3', origin: [ 'SubProcess_1', 'Task_2' ], scope: 'SubProcess_1' },
          { name: 'variable4', origin: [ 'Task_3' ], scope: 'Task_3' },
          { name: 'globalVar', origin: [ 'Task_3' ], scope: 'Process_1' }
        ]);
      }));


      it('should scope / local / output mapping', inject(async function(variableResolver, elementRegistry) {

        // given
        const task = elementRegistry.get('Task_2');

        // task has output mapping, variable <foo> is local
        createProvider({
          variables: [ { name: 'foo' } ],
          origin: 'Task_2',
          variableResolver
        });

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        // own + all variables from parent scope
        expect(variables).to.variableEqual([
          { name: 'variable1', origin: [ 'Task_1' ], scope: 'Process_1' },
          { name: 'variable2', origin: [ 'Task_1' ], scope: 'Process_1' },
          { name: 'variable3', origin: [ 'SubProcess_1', 'Task_2' ], scope: 'SubProcess_1' },
          { name: 'foo', origin: [ 'Task_2' ], scope: 'Task_2' }
        ]);
      }));


      it('should scope / nearest scoped parent', inject(async function(variableResolver, elementRegistry) {

        // given
        const task = elementRegistry.get('Task_3');

        // task has no output mapping, variable bubbles
        createProvider({
          variables: [ { name: 'variable3' } ],
          origin: 'Task_3',
          variableResolver
        });

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        // own + all variables from parent scope
        expect(variables).to.variableEqual([
          { name: 'variable1', origin: [ 'Task_1' ], scope: 'Process_1' },
          { name: 'variable2', origin: [ 'Task_1' ], scope: 'Process_1' },
          { name: 'variable3', origin: [ 'SubProcess_1', 'Task_2', 'Task_3' ], scope: 'SubProcess_1' },
          { name: 'variable4', origin: [ 'Task_3' ], scope: 'Task_3' }
        ]);
      }));


      it('should scope / local / input mapping', inject(async function(variableResolver, elementRegistry) {

        // given
        const task = elementRegistry.get('Task_3');

        // task has input mapping for <variable4>, variable is local
        createProvider({
          variables: [ {
            name: 'variable4',
            entries: [
              { name: 'attr' }
            ]
          } ],
          origin: 'Task_3',
          variableResolver
        });

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        // own + all variables from parent scope
        expect(variables).to.variableEqual([
          { name: 'variable1', origin: [ 'Task_1' ], scope: 'Process_1' },
          { name: 'variable2', origin: [ 'Task_1' ], scope: 'Process_1' },
          { name: 'variable3', origin: [ 'SubProcess_1', 'Task_2' ], scope: 'SubProcess_1' },
          {
            name: 'variable4',
            origin: [ 'Task_3' ],
            scope: 'Task_3',
            entries: [
              { name: 'attr' }
            ]
          }
        ]);
      }));

    });

  });


  describe('scope - sub-process without output mapping', function() {

    beforeEach(
      bootstrapModeler(subprocessNoOutputMappingXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should extract process variables - process', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      // own variables
      expect(variables).to.variableEqual([
        { name: 'variable4', origin: [ 'Task_3' ], scope: 'Process_1' }
      ]);
    }));


    it('should extract process variables - sub-process', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('SubProcess_1');

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      // own variables
      expect(variables).to.variableEqual([
        { name: 'variable4', origin: [ 'Task_3' ], scope: 'Process_1' },
        { name: 'variable3', origin: [ 'SubProcess_1' ], scope: 'SubProcess_1' }
      ]);
    }));

  });


  describe('scope - conflicting mapping', function() {

    beforeEach(
      bootstrapModeler(complexSubProcessMappingConflictingXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should extract process variables - process', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      // own variables
      expect(variables).to.variableEqual([
        { name: 'variable4', origin: [ 'Task_3', 'SubProcess_2' ], scope: 'Process_1' }
      ]);
    }));


    it('should split pre-merged multi-origin variable per writer', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('Process_1');

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([
        {
          name: 'variable4',
          origin: [ 'Task_3', 'SubProcess_2' ],
          scope: 'Process_1',
          variants: [
            {
              name: 'variable4',
              type: 'Number',
              info: '1',
              scope: 'Process_1',
              origin: [ 'Task_3' ]
            },
            {
              name: 'variable4',
              type: 'Any',
              scope: 'Process_1',
              origin: [ 'SubProcess_2' ]
            }
          ]
        }
      ]);
    }));

  });


  describe('connectors', function() {

    beforeEach(
      bootstrapModeler(connectorsXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should NOT add variables on missing headers', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('emptyTask');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([ ]);
    }));


    it('should add variables from resultVariable header', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('resultVariableTask');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([
        { name: 'resultVariable', origin: [ 'resultVariableTask' ] },
      ]);
    }));


    it('should add variables from resultExpression header', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('resultExpressionTask');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([
        { name: 'expressionVariable', origin: [ 'resultExpressionTask' ] },
        { name: 'anotherExpressionVariable', origin: [ 'resultExpressionTask' ] },
      ]);

    }));


    it('should add variables from both headers', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('variableAndExpressionTask');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([
        { name: 'resultVariable', origin: [ 'variableAndExpressionTask' ] },
        { name: 'expressionVariable', origin: [ 'variableAndExpressionTask' ] },
        { name: 'anotherExpressionVariable', origin: [ 'variableAndExpressionTask' ] },
      ]);

    }));


    it('should not blow up on empty mapping', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('emptyMappingTask');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([]);

    }));


    it('should not blow up on missing mapping', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('missingMappingTask');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([]);

    }));


    it('should not throw on unparsable resultExpression and still return resultVariable', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('unparsableExpressionTask');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([
        { name: 'resultVariable', origin: [ 'unparsableExpressionTask' ] },
      ]);

    }));

  });


  describe('connectors - output mapping', function() {

    beforeEach(
      bootstrapModeler(connectorsOutputMappingXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should output map variables', inject(
      async function(variableResolver, elementRegistry) {

        // given
        const rootElement = elementRegistry.get('Process_1');

        // when
        const variables = await variableResolver.getVariablesForElement(rootElement);

        // then
        expect(variables).to.variableEqual([
          { name: 'resultVariableMapped', origin: [ 'resultVariableTask' ], scope: 'Process_1' },
          { name: 'otherVariableMapped', origin: [ 'resultVariableNotMappedTask' ], scope: 'Process_1' },
          { name: 'expressionVariableMapped', origin: [ 'resultExpressionTask' ], scope: 'Process_1' }
        ]);
      }
    ));


    it('should treat variables from resultVariable header as local', inject(
      async function(variableResolver, elementRegistry) {

        // given
        const task = elementRegistry.get('resultVariableTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableEqual([
          { name: 'resultVariableMapped', origin: [ 'resultVariableTask' ], scope: 'Process_1' },
          { name: 'otherVariableMapped', origin: [ 'resultVariableNotMappedTask' ], scope: 'Process_1' },
          { name: 'expressionVariableMapped', origin: [ 'resultExpressionTask' ], scope: 'Process_1' },
          { name: 'resultVariable', origin: [ 'resultVariableTask' ], scope: 'resultVariableTask' }
        ]);
      }
    ));


    it('should treat variables from resultExpression header as local', inject(
      async function(variableResolver, elementRegistry) {

        // given
        const task = elementRegistry.get('resultExpressionTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableEqual([
          { name: 'resultVariableMapped', origin: [ 'resultVariableTask' ], scope: 'Process_1' },
          { name: 'otherVariableMapped', origin: [ 'resultVariableNotMappedTask' ], scope: 'Process_1' },
          { name: 'expressionVariableMapped', origin: [ 'resultExpressionTask' ], scope: 'Process_1' },
          { name: 'expressionVariable', origin: [ 'resultExpressionTask' ], scope: 'resultExpressionTask' },
          { name: 'anotherExpressionVariable', origin: [ 'resultExpressionTask' ], scope: 'resultExpressionTask' }
        ]);
      }
    ));

  });


  describe('connectors - sub-process', function() {

    beforeEach(
      bootstrapModeler(connectorsSubProcessXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should expose sub-process scoped variables', inject(async function(variableResolver, elementRegistry) {

      // given
      const subProcess = elementRegistry.get('SubProcess_1');

      // when
      const variables = await variableResolver.getVariablesForElement(subProcess);

      // then
      expect(variables).to.variableEqual([
        { name: 'resultVariable', origin: [ 'Activity_10' ], scope: 'Process_1' },
        { name: 'expressionVariable', origin: [ 'Activity_11' ], scope: 'Process_1' },
        { name: 'anotherExpressionVariable', origin: [ 'Activity_11', 'SubProcess_1' ], scope: 'SubProcess_1' },
      ]);
    }));


    it('should expose process scoped variables', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('Process_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([
        { name: 'resultVariable', origin: [ 'Activity_10' ], scope: 'Process_1' },
        { name: 'expressionVariable', origin: [ 'Activity_11' ], scope: 'Process_1' }
      ]);
    }));

  });


  describe('agentic - ad-hoc sub-process', function() {

    beforeEach(
      bootstrapModeler(agenticAdHocSubProcessXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should expose agent scoped variables', inject(async function(variableResolver, elementRegistry) {

      // given
      const subProcess = elementRegistry.get('AI_Agent');

      // when
      const variables = await variableResolver.getVariablesForElement(subProcess);

      // then
      expect(variables).to.variableEqual([
        { name: 'agent', origin: [ 'AI_Agent' ], scope: 'ai-agent-chat-with-tools' },
        {
          name: 'toolCallResult',
          origin: [
            'AskHumanToSendEmail',
            'GetDateAndTime',
            'SuperfluxProduct',
            'Handle_Message',
            'SendEmail',
            'LoadUserByID',
            'ListUsers',
            'Search_Recipe',
            'Jokes_API',
            'Fetch_URL'
          ],
          scope: 'ai-agent-chat-with-tools'
        },
        { name: 'toolCallResults', origin: [ 'AI_Agent' ], scope: 'ai-agent-chat-with-tools' },
        {
          name: 'data',
          scope: 'AI_Agent',
          entries: [
            {
              name: 'response',
              scope: 'AI_Agent',
              entries: [
                { name: 'includeAgentContext', scope: 'AI_Agent', type: 'Boolean' },
                { name: 'includeAssistantMessage', type: 'Boolean' },
                {
                  name: 'format',
                  type: 'Context',
                  entries: [
                    { name: 'type', type: 'String' },
                    { name: 'parseJson', type: 'Boolean' }
                  ]
                }
              ]
            },
            {
              name: 'events',
              entries: [
                { name: 'behavior', type: 'String' }
              ]
            },
            {
              name: 'limits',
              type: 'Context',
              entries: [
                { name: 'maxModelCalls', type: 'Number' }
              ]
            },
            {
              name: 'memory',
              entries: [
                { name: 'contextWindowSize', type: 'Number' },
                {
                  name: 'storage',
                  type: 'Context',
                  entries: [
                    { name: 'type', type: 'String' }
                  ]
                }
              ]
            },
            {
              name: 'userPrompt',
              type: 'Context',
              entries: [
                { name: 'prompt', type: 'Any' },
                { name: 'documents', type: 'Any' }
              ]
            },
            {
              name: 'systemPrompt',
              type: 'Context',
              entries: [
                { name: 'prompt', type: 'String' }
              ]
            }
          ]
        },
        {
          name: 'provider',
          scope: 'AI_Agent',
          entries: [
            {
              name: 'type',
              scope: 'AI_Agent'
            },
            {
              name: 'bedrock',
              entries: [
                { name: 'region', type: 'String' },
                {
                  name: 'authentication',
                  type: 'Context',
                  entries: [
                    { name: 'type', type: 'String' },
                    { name: 'accessKey', type: 'String' },
                    { name: 'secretKey', type: 'String' }
                  ]
                },
                {
                  name: 'model',
                  type: 'Context',
                  entries: [
                    { name: 'model', type: 'String' }
                  ]
                }
              ]
            }
          ]
        },
        { name: 'agentContext', origin: [ 'AI_Agent' ], scope: 'AI_Agent' }
      ]);
    }));


    it('should expose process scoped variables', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('ai-agent-chat-with-tools');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([
        { name: 'toolCallResults', scope: 'ai-agent-chat-with-tools' },
        { name: 'toolCallResult', scope: 'ai-agent-chat-with-tools' },
        { name: 'agent', origin: [ 'AI_Agent' ], scope: 'ai-agent-chat-with-tools' }
      ]);
    }));


    it('should type toolCallResult with joined toolCall value types', inject(async function(variableResolver, elementRegistry) {

      // given
      const subProcess = elementRegistry.get('AI_Agent');

      // when
      const variables = await variableResolver.getVariablesForElement(subProcess);

      // then
      expect(variables).to.variableInclude({
        name: 'toolCallResult',
        type: 'Any|Context|Null|String'
      });
    }));


    it('should type nested entries of expanded hierarchical variables', inject(async function(variableResolver, elementRegistry) {

      // given
      const subProcess = elementRegistry.get('AI_Agent');

      // when
      const variables = await variableResolver.getVariablesForElement(subProcess);
      const dataVariable = variables.find(v => v.name === 'data');

      // then
      expect(dataVariable).to.exist;
      expect(dataVariable.type).to.equal('Context');

      const systemPrompt = dataVariable.entries.find(e => e.name === 'systemPrompt');
      expect(systemPrompt).to.exist;
      expect(systemPrompt.type).to.equal('Context');

      const prompt = systemPrompt.entries.find(e => e.name === 'prompt');
      expect(prompt).to.exist;
      expect(prompt.type).to.equal('String');
    }));

  });


  describe('agentic - ad-hoc sub-process - local scope', function() {

    beforeEach(
      bootstrapModeler(agenticAdHocSubProcessLocalScopeXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should expose <agent> and <toolCallResults> to process', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('ai-agent-chat-with-tools');

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableEqual([
        { name: 'agent', origin: [ 'AI_Agent' ], scope: 'ai-agent-chat-with-tools' },

        // leaks to parent, no way to prevent that
        { name: 'toolCallResults', origin: [ 'AI_Agent' ], scope: 'ai-agent-chat-with-tools' }
      ]);
    }));


    it('should capture <toolCallResult> providers in AI_Agent', inject(async function(variableResolver, elementRegistry) {

      // given
      const root = elementRegistry.get('AI_Agent');

      // when
      const variables = await variableResolver.getVariablesForElement(root);

      // then
      expect(variables).to.variableInclude({
        name: 'toolCallResult',
        origin: [
          'AI_Agent',
          'AskHumanToSendEmail',
          'GetDateAndTime',
          'Handle_Message',
          'SendEmail'
        ],
        scope: 'AI_Agent'
      });
    }));

  });


  describe('agentic - agent task', function() {

    beforeEach(
      bootstrapModeler(agenticTaskXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should expose agent scoped variables', inject(async function(variableResolver, elementRegistry) {

      // given
      const subProcess = elementRegistry.get('AI_Agent');

      // when
      const variables = await variableResolver.getVariablesForElement(subProcess);

      // then
      expect(variables).to.variableEqual([
        { name: 'agent', origin: [ 'AI_Agent' ], scope: 'Process_1' },
        {
          name: 'provider',
          scope: 'AI_Agent',
          entries: [
            { name: 'type' },
            { name: 'bedrock' }
          ]
        },
        {
          name: 'data',
          scope: 'AI_Agent',
          entries: [
            { name: 'limits' },
            { name: 'context' },
            {
              name: 'userPrompt',
              type: 'Context',
              entries: [
                { name: 'prompt', type: 'Any' },
                { name: 'documents', type: 'Any' }
              ]
            },
            {
              name: 'systemPrompt',
              type: 'Context',
              entries: [
                { name: 'prompt', type: 'String' }
              ]
            },
            { name: 'tools' },
            { name: 'memory' }
          ]
        }
      ]);
    }));

  });


  describe('ad-hoc sub-process - output collection', function() {

    beforeEach(
      bootstrapModeler(adHocSubProcessOutputCollectionLeakXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should indicate variable leak', inject(async function(variableResolver, elementRegistry) {

      // given
      const subProcess = elementRegistry.get('AdHocSubProcess_1');

      // when
      const variables = await variableResolver.getVariablesForElement(subProcess);

      // then
      expect(variables).to.variableEqual([
        { name: 'outputCollection', origin: [ 'AdHocSubProcess_1' ], scope: 'Process_1' }
      ]);

      // and given
      const root = elementRegistry.get('Process_1');

      // when
      const rootVariables = await variableResolver.getVariablesForElement(root);

      // then
      expect(rootVariables).to.variableInclude({
        name: 'outputCollection',
        origin: [ 'AdHocSubProcess_1' ],
        scope: 'Process_1'
      });
    }));

  });


  describe('io mappings', function() {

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


    describe('single origin', function() {

      it('should filter for inputs', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('singleOriginTask');
        const bo = getBusinessObject(task);
        const input = getInputOutput(bo).inputParameters[1];

        // when
        const variables = await variableResolver.getVariablesForElement(bo, input);

        // then
        // filter own name, later input mappings + all output mappings
        expect(variables).to.variableEqual([
          { name: 'input1' }
        ]);

      }));


      it('should filter for outputs', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('singleOriginTask');
        const bo = getBusinessObject(task);
        const output = getInputOutput(bo).outputParameters[1];

        // when
        const variables = await variableResolver.getVariablesForElement(bo, output);

        // then
        // filter own name, later output mappings
        expect(variables).to.variableEqual([
          { name: 'input1' },
          { name: 'input2' },
          { name: 'input3' },
          { name: 'output1' }
        ]);

      }));


      it('should filter for task', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('singleOriginTask');
        const bo = getBusinessObject(task);

        // when
        const variables = await variableResolver.getVariablesForElement(bo, task);

        // then
        // filter own name, later output mappings
        expect(variables).to.variableEqual([
          { name: 'input1' },
          { name: 'input2' },
          { name: 'input3' }
        ]);

      }));

    });


    describe('multi origin', function() {

      it('should filter for inputs', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('multiOriginTask');
        const bo = getBusinessObject(task);
        const input = getInputOutput(bo).inputParameters[1];

        // when
        const variables = await variableResolver.getVariablesForElement(bo, input);

        // then
        // filter own name, later input mappings + all output mappings
        expect(variables).to.variableEqual([
          { name: 'input1' },
          { name: 'output2' }
        ]);

      }));


      it('should filter for outputs', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('multiOriginTask');
        const bo = getBusinessObject(task);
        const input = getInputOutput(bo).outputParameters[1];

        // when
        const variables = await variableResolver.getVariablesForElement(bo, input);

        // then
        // filter own name, later output mappings
        expect(variables).to.variableEqual([
          { name: 'input1' },
          { name: 'input2' },
          { name: 'input3' },
          { name: 'output1' },
          { name: 'output2' }
        ]);

      }));


      it('should filter for task', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('multiOriginTask');
        const bo = getBusinessObject(task);

        // when
        const variables = await variableResolver.getVariablesForElement(bo, task);

        // then
        // filter own name, later output mappings
        expect(variables).to.variableEqual([
          { name: 'input1' },
          { name: 'input2' },
          { name: 'input3' },
          { name: 'output2' },
        ]);

      }));

    });


    describe('additional extractors', function() {


      it('should suggest additional variables (output)', inject(async function(variableResolver, elementRegistry) {

        // given
        const task = elementRegistry.get('singleOriginTask');
        const bo = getBusinessObject(task);
        const output = getInputOutput(bo).outputParameters[1];

        createProvider({
          variables: [
            { name: 'output2' }
          ],
          origin: 'singleOriginTask',
          variableResolver
        });

        // when
        const variables = await variableResolver.getVariablesForElement(bo, output);

        // then
        expect(variables).to.variableEqual([
          { name: 'input1' },
          { name: 'input2' },
          { name: 'input3' },
          { name: 'output1' },
          { name: 'output2' }
        ]);
      }));


      it('should NOT suggest additional variables (input)', inject(async function(variableResolver, elementRegistry) {

        // given
        const task = elementRegistry.get('singleOriginTask');
        const bo = getBusinessObject(task);
        const output = getInputOutput(bo).inputParameters[1];

        createProvider({
          variables: [
            { name: 'output2' }
          ],
          origin: 'singleOriginTask',
          variableResolver
        });

        // when
        const variables = await variableResolver.getVariablesForElement(bo, output);

        // then
        expect(variables).to.variableEqual([
          { name: 'input1' }
        ]);
      }));

    });

  });


  describe('io mappings - context', function() {

    beforeEach(
      bootstrapModeler(ioMappingsContextXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should declare context with string entries', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('ServiceTask_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([
        {
          name: 'contextWithStrings',
          type: 'Context',
          info: '',
          scope: 'ServiceTask_1',
          entries: [
            {
              name: 'plain',
              type: 'String',
              entries: [],
              info: '"hello"'
            },
            {
              name: 'withNewlines',
              type: 'String',
              entries: [],
              info: '"\\nhello\\n"'
            },
            {
              name: 'withQuotes',
              type: 'String',
              entries: [],
              info: '"\\"YES\\"\\"\\""'
            }
          ]
        },
      ]);

    }));

  });


  describe('io mappings - empty', function() {

    beforeEach(
      bootstrapModeler(ioMappingsEmptyXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should map as <null>', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('ServiceTask_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([
        { name: 'inputEmptySource', type: 'Null', scope: 'ServiceTask_1' },
        { name: 'inputMissingSource', type: 'Null', scope: 'ServiceTask_1' },
        { name: 'outputEmptySource', type: 'Null', scope: 'Process_1' },
        { name: 'outputMissingSource', type: 'Null', scope: 'Process_1' },
        { name: 'scriptEmptyExpression', type: 'Null', scope: 'Process_1' },
        { name: 'scriptMissingExpression', type: 'Null', scope: 'Process_1' }
      ]);

    }));

  });


  describe('io mappings - null', function() {

    beforeEach(
      bootstrapModeler(ioMappingsNullXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should declare Null type', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('ServiceTask_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      // filter own name, later input mappings + all output mappings
      expect(variables).to.variableEqual([
        { name: 'nullInput', type: 'Null', scope: 'ServiceTask_1' },
        { name: 'nullOutput', type: 'Null', scope: 'Process_1' }
      ]);

    }));

  });


  describe('io mappings - static', function() {

    beforeEach(
      bootstrapModeler(ioMappingsStaticXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should map as <String> type', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('ServiceTask_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      // filter own name, later input mappings + all output mappings
      expect(variables).to.variableEqual([
        { name: 'staticInput', type: 'String', scope: 'ServiceTask_1', info: '"YES"' },
        { name: 'otherStaticInput', type: 'String', scope: 'ServiceTask_1', info: '"\\"YES\\"\\"\\""' }
      ]);

    }));

  });


  describe('io mappings - hierarchical names', function() {

    beforeEach(
      bootstrapModeler(ioMappingsHierarchicalNamesXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      })
    );


    it('should expand input', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('ServiceTask_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableInclude({
        name: 'local',
        type: 'Context',
        scope: 'ServiceTask_1',
        entries: [
          {
            name: 'a',
            type: 'Context',
            scope: 'ServiceTask_1',
            entries: [
              {
                name: 'b',
                type: 'Number',
                scope: 'ServiceTask_1'
              }
            ]
          }
        ]
      });
    }));


    it('should expand output', inject(async function(variableResolver, elementRegistry) {

      // given
      const task = elementRegistry.get('Process_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableInclude({
        name: 'process',
        type: 'Context',
        scope: 'Process_1',
        entries: [
          {
            name: 'x',
            type: 'Context',
            scope: 'Process_1',
            entries: [
              {
                name: 'y',
                type: 'Number',
                scope: 'Process_1'
              }
            ]
          }
        ]
      });

    }));

  });


  describe('parsing', function() {

    describe('long broken expression', function() {

      beforeEach(bootstrapModeler(longBrokenExpressionXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      }));


      it('should NOT error on a long broken expression', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('TASK_WITH_LONG_BROKEN_EXPRESSION');
        const bo = getBusinessObject(task);

        // when
        const variables = await variableResolver.getVariablesForElement(bo);

        // then
        expect(variables).to.variableEqual([
          { name: 'target' }
        ]);
      }));

    });


    describe('immediately broken expression', function() {

      beforeEach(bootstrapModeler(immediatelyBrokenExpressionXML, {
        additionalModules: [
          ZeebeVariableResolverModule
        ],
        moddleExtensions: {
          zeebe: ZeebeModdle
        }
      }));


      it('should NOT error on an immediate syntax error', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('TASK_WITH_IMMEDIATELY_BROKEN_EXPRESSION');
        const bo = getBusinessObject(task);

        // when
        const variables = await variableResolver.getVariablesForElement(bo);

        // then
        expect(variables).to.variableEqual([
          { name: 'target' }
        ]);
      }));
    });

  });


  describe('error handling', function() {

    beforeEach(bootstrapModeler(errorsXML, {
      additionalModules: [
        ZeebeVariableResolverModule
      ],
      moddleExtensions: {
        zeebe: ZeebeModdle
      }
    }));


    it('should handle invalid input', inject(async function(elementRegistry, variableResolver) {

      // given
      const task = elementRegistry.get('InvalidInputTask');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([
        { name: 'invalidOutput', type: 'Null', scope: 'Process_1' }
      ]);
    }));


    it('should handle invalid output', inject(async function(elementRegistry, variableResolver) {

      // given
      const task = elementRegistry.get('InvalidOutputTask');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([
        { name: 'invalidOutput', type: 'Null', scope: 'Process_1' }
      ]);
    }));


    it('should handle invalid FEEL expression', inject(async function(elementRegistry, variableResolver) {

      // given
      const task = elementRegistry.get('InvalidExpressionTask');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([
        { name: 'invalidInput', type: 'Null', scope: 'InvalidExpressionTask' },
        { name: 'invalidOutput', type: 'Null', scope: 'Process_1' }
      ]);
    }));

  });


  describe('variable type resolution', function() {

    beforeEach(bootstrapModeler(typeResolutionXML, {
      additionalModules: [
        ZeebeVariableResolverModule
      ],
      moddleExtensions: {
        zeebe: ZeebeModdle
      }
    }));


    describe('literal type outputs', function() {

      it('should resolve null literal', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('literalNullTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'outNull',
          type: 'Null',
          scope: 'Process_varResolution'
        });
      }));


      it('should resolve string literal to String', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('literalStringTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'outString',
          type: 'String',
          info: '"hello"',
          scope: 'Process_varResolution'
        });
      }));


      it('should resolve <camunda> string literal', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('literalStringTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'outCamundaString',
          type: 'String',
          info: '"\\nhello\\n"',
          scope: 'Process_varResolution'
        });
      }));


      it('should resolve number literal to Number', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('literalNumberTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'outNumber',
          type: 'Number',
          scope: 'Process_varResolution'
        });
      }));


      it('should resolve boolean literal to Boolean', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('literalBooleanTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'outBoolean',
          type: 'Boolean',
          scope: 'Process_varResolution'
        });
      }));


      it('should resolve context literal to Context', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('literalContextTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'outContext',
          type: 'Context',
          scope: 'Process_varResolution'
        });
      }));


      it('should resolve empty source', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('emptySourceTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'outEmpty',
          scope: 'Process_varResolution'
        });
      }));


      it('should resolve reference to unknown variable', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('useUnknownVariable');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'localEmpty',
          scope: 'useUnknownVariable'
        });
      }));

    });


    describe('path expression resolution', function() {

      it('should resolve path to string property', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('pathConsumerTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'pathString',
          type: 'String',
          scope: 'pathConsumerTask'
        });
      }));


      it('should resolve path to number property', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('pathConsumerTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'pathNumber',
          type: 'Number',
          scope: 'pathConsumerTask'
        });
      }));


      it('should resolve path to boolean property', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('pathConsumerTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'pathBoolean',
          type: 'Boolean',
          scope: 'pathConsumerTask'
        });
      }));


      it('should resolve deep path to null property', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('pathConsumerTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'pathDeepNull',
          type: 'Null',
          scope: 'pathConsumerTask'
        });
      }));


      it('should resolve deep path to string property', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('pathConsumerTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'pathDeepString',
          type: 'String',
          info: '"YES"',
          scope: 'pathConsumerTask'
        });
      }));


      it('should resolve for hierarchical input', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('hierarchicalNameConsumer');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'deep',
          type: 'Context',
          entries: [
            {
              name: 'static',
              type: 'Context',
              entries: [
                {
                  name: 'property',
                  type: 'String',
                  info: '"10"'
                }
              ]
            },
            {
              name: 'dynamic',
              type: 'Context',
              entries: [
                {
                  name: 'property',
                  type: 'Number',
                  info: '10'
                }
              ]
            }
          ],
          scope: 'hierarchicalNameConsumer'
        });
      }));

    });


    describe('variable passthrough', function() {

      it('should resolve passthrough variable to source type', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('passthroughConsumerTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'passedString',
          type: 'String',
          scope: 'passthroughConsumerTask'
        });
      }));

    });


    describe('unresolved variables', function() {

      it('should resolve unresolved variable', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('unresolvedConsumerTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'unresolvedInput',
          type: 'Any',
          scope: 'unresolvedConsumerTask'
        });
      }));

    });


    describe('nested reference resolution', function() {

      it('should resolve nested output literal value', inject(async function(elementRegistry, variableResolver) {

        // given
        const task = elementRegistry.get('nestedConsumerTask');

        // when
        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableInclude({
          name: 'nested',
          type: 'Context',
          scope: 'Process_varResolution',
          entries: [
            {
              name: 'deep',
              type: 'Context',
              entries: [
                { name: 'leaf', type: 'String' }
              ]
            }
          ]
        });
      }));

    });

  });


  describe('used variables - scopes', function() {

    beforeEach(bootstrapModeler(usedVariablesScopesXML, {
      additionalModules: [
        ZeebeVariableResolverModule
      ],
      moddleExtensions: {
        zeebe: ZeebeModdle
      }
    }));


    it('should attach <usedBy> to local scope', inject(async function(elementRegistry, variableResolver) {

      // given
      const subProcess = elementRegistry.get('SubProcess_1');

      // when
      const variables = await variableResolver.getVariablesForElement(subProcess);

      // then
      expect(variables).to.variableEqual([
        { name: 'taskResult' },
        { name: 'approved', usedBy: [ 'Task_2' ] }
      ]);
    }));


    it('should attach <usedBy> to global scope', inject(async function(elementRegistry, variableResolver) {

      // given
      const rootElement = elementRegistry.get('Process_1');

      // when
      const variables = await variableResolver.getVariablesForElement(rootElement);

      // then
      expect(variables).to.variableEqual([
        { name: 'taskResult' },
        { name: 'approved', usedBy: [ 'Task_1' ] }
      ]);
    }));

  });


  describe('used variables - pro code', function() {

    beforeEach(bootstrapModeler(usedVariablesXML, {
      additionalModules: [
        ZeebeVariableResolverModule
      ],
      moddleExtensions: {
        zeebe: ZeebeModdle
      }
    }));


    it('should expose used variables globally', inject(async function(elementRegistry, variableResolver) {

      // when
      const allVariables = await variableResolver.getVariables();

      // then
      expect(allVariables).to.have.property('Process_1');

      expect(allVariables['Process_1']).to.variableEqual([
        { name: 'isAgeVerified', usedBy: [ 'SequenceFlow_1', 'SequenceFlow_10' ], scope: undefined, origin: undefined },
        { name: 'subscriptionRequestID', usedBy: [ 'VerifyAgeTask' ], scope: undefined, origin: undefined },
        { name: 'checkResults', usedBy: [ 'SequenceFlow_10' ], scope: undefined, origin: undefined }
      ]);

      // and when
      const rootElement = elementRegistry.get('Process_1');

      const processVariables = await variableResolver.getProcessVariables(rootElement);

      expect(processVariables).to.eql(allVariables['Process_1']);
    }));


    describe('should expose used variables per element', function() {

      it('sequence flow', inject(async function(elementRegistry, variableResolver) {

        // when
        const flow = elementRegistry.get('SequenceFlow_1');

        const variables = await variableResolver.getVariablesForElement(flow);

        // then
        expect(variables).to.variableEqual([
          { name: 'isAgeVerified', usedBy: [ 'SequenceFlow_1', 'SequenceFlow_10' ], scope: undefined, origin: undefined }
        ]);
      }));


      it('receive task', inject(async function(elementRegistry, variableResolver) {

        // when
        const task = elementRegistry.get('VerifyAgeTask');

        const variables = await variableResolver.getVariablesForElement(task);

        // then
        expect(variables).to.variableEqual([
          { name: 'subscriptionRequestID', usedBy: [ 'VerifyAgeTask' ], scope: undefined, origin: undefined }
        ]);
      }));


      it('process', inject(async function(elementRegistry, variableResolver) {

        // when
        const rootElement = elementRegistry.get('Process_1');

        const variables = await variableResolver.getVariablesForElement(rootElement);

        // then
        // TODO(nikku): should that include variables not used by process?
        expect(variables).to.variableEqual([]);
      }));

    });

  });


  describe('used variables - read and written', function() {

    beforeEach(bootstrapModeler(readWriteXML, {
      additionalModules: [
        ZeebeVariableResolverModule
      ],
      moddleExtensions: {
        zeebe: ZeebeModdle
      }
    }));


    it('should indicate dual use', inject(async function(elementRegistry, variableResolver) {

      // given
      const task = elementRegistry.get('ValidateApprovedTask');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([
        { name: 'approved', scope: 'Process_1', origin: [ 'ValidateApprovedTask' ], usedBy: [ 'ValidateApprovedTask' ] },
        { name: 'localApproved', scope: 'ValidateApprovedTask' }
      ]);
    }));

  });


  describe('used variables - read and written / hierarchical', function() {

    beforeEach(bootstrapModeler(readWriteHierarchicalXML, {
      additionalModules: [
        ZeebeVariableResolverModule
      ],
      moddleExtensions: {
        zeebe: ZeebeModdle
      }
    }));


    it('should indicate dual use', inject(async function(elementRegistry, variableResolver) {

      // given
      const task = elementRegistry.get('ValidateApprovedTask');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([
        { name: 'application', scope: 'Process_1', origin: [ 'ValidateApprovedTask' ], usedBy: [ 'ValidateApprovedTask' ] },
        { name: 'localApproved', scope: 'ValidateApprovedTask' }
      ]);
    }));

  });


  describe('filtering', function() {

    beforeEach(bootstrapModeler(filteringXML, {
      additionalModules: [
        ZeebeVariableResolverModule
      ],
      moddleExtensions: {
        zeebe: ZeebeModdle
      }
    }));

    it('should filter read of global variables', inject(async function(elementRegistry, variableResolver) {

      // given
      const task = elementRegistry.get('SubProcess_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task, { written:false, local:false });

      // then
      expect(variables).to.variableEqual([
        { name: 'globalFoo', scope: undefined, usedBy: [ 'SubProcess_1' ] }
      ]);
    }));

    it('should NOT filter', inject(async function(elementRegistry, variableResolver) {

      // given
      const task = elementRegistry.get('Task_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task);

      // then
      expect(variables).to.variableEqual([
        { name: 'subFoo', scope: 'SubProcess_1', origin: [ 'SubProcess_1' ], usedBy: [ 'Task_1' ] },
        { name: 'taskFoo', scope: 'Task_1', origin: [ 'Task_1' ], usedBy: [ 'Task_1' ] },
        { name: 'localResult', scope: 'Task_1', origin: [ 'Task_1' ], usedBy: [ 'Task_1' ] },
        { name: 'taskResult', scope: 'Process_1', origin: [ 'Task_1' ] }
      ]);
    }));


    it('should filter read', inject(async function(elementRegistry, variableResolver) {

      // given
      const task = elementRegistry.get('Task_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task, { written: false });

      // then
      expect(variables).to.variableEqual([
        { name: 'subFoo', scope: 'SubProcess_1', origin: [ 'SubProcess_1' ], usedBy: [ 'Task_1' ] },
        { name: 'taskFoo', scope: 'Task_1', origin: [ 'Task_1' ], usedBy: [ 'Task_1' ] },
        { name: 'localResult', scope: 'Task_1', origin: [ 'Task_1' ], usedBy: [ 'Task_1' ] }
      ]);
    }));


    it('should filter read / local', inject(async function(elementRegistry, variableResolver) {

      // given
      const task = elementRegistry.get('Task_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task, { written: false, external: false });

      // then
      expect(variables).to.variableEqual([
        { name: 'taskFoo', scope: 'Task_1', origin: [ 'Task_1' ], usedBy: [ 'Task_1' ] },
        { name: 'localResult', scope: 'Task_1', origin: [ 'Task_1' ], usedBy: [ 'Task_1' ] }
      ]);
    }));


    it('should filter read / global', inject(async function(elementRegistry, variableResolver) {

      // given
      const task = elementRegistry.get('Task_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task, { written: false, local: false });

      // then
      expect(variables).to.variableEqual([
        { name: 'subFoo', scope: 'SubProcess_1', origin: [ 'SubProcess_1' ], usedBy: [ 'Task_1' ] }
      ]);
    }));


    it('should filter write', inject(async function(elementRegistry, variableResolver) {

      // given
      const task = elementRegistry.get('Task_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task, { read: false });

      // then
      expect(variables).to.variableEqual([
        { name: 'taskFoo', scope: 'Task_1', origin: [ 'Task_1' ], usedBy: [ 'Task_1' ] },
        { name: 'localResult', scope: 'Task_1', origin: [ 'Task_1' ], usedBy: [ 'Task_1' ] },
        { name: 'taskResult', scope: 'Process_1', origin: [ 'Task_1' ] }
      ]);
    }));


    it('should filter written / local', inject(async function(elementRegistry, variableResolver) {

      // given
      const task = elementRegistry.get('Task_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task, { read: false, external: false });

      // then
      expect(variables).to.variableEqual([
        { name: 'taskFoo', scope: 'Task_1', origin: [ 'Task_1' ], usedBy: [ 'Task_1' ] },
        { name: 'localResult', scope: 'Task_1', origin: [ 'Task_1' ], usedBy: [ 'Task_1' ] }
      ]);
    }));


    it('should filter written / global', inject(async function(elementRegistry, variableResolver) {

      // given
      const task = elementRegistry.get('Task_1');

      // when
      const variables = await variableResolver.getVariablesForElement(task, { read: false, local: false });

      // then
      expect(variables).to.variableEqual([
        { name: 'taskResult', scope: 'Process_1', origin: [ 'Task_1' ] }
      ]);
    }));

  });

});

// helpers //////////////////////

const createProvider = function({ variables, variableResolver, origin, delay = 0 }) {
  return new class TestProvider extends VariableProvider {
    getVariables(element) {
      if (origin) {
        return origin === element.id ? this.returnVariables() : [];
      }

      if (is(element, 'bpmn:Process')) {
        return this.returnVariables();
      }
    }

    returnVariables() {
      if (delay) {
        return new Promise(resolve => {
          setTimeout(() => resolve(variables), delay);
        });
      }

      return variables;
    }
  }(variableResolver);
};

function createOutputMapping(moddle, target) {
  const output = moddle.create('zeebe:Output', {
    source: '=1',
    target
  });

  const ioMapping = moddle.create('zeebe:IoMapping', {
    outputParameters: [ output ]
  });

  return moddle.create('bpmn:ExtensionElements', {
    values: [ ioMapping ]
  });
}

async function flushMicrotasks() {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

function nextFrame() {
  return new Promise(resolve => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
