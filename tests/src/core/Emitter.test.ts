import type { EmitterErrorHandler } from '@src/core'
import { Emitter } from '@src/core'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { createRecorder } from '@orkestrel/test'

// Emitter — the foundational synchronous, listener-isolating observable primitive.
// Real listeners (recorders from `@orkestrel/test`), no mocks: assert observable
// behavior — what fired, in what order, how many remain. The event map is a `type`
// alias (not `interface extends EventMap`): a type-literal satisfies the `EventMap`
// constraint structurally without inheriting its index signature, which keeps
// `on`-hook literals precisely typed.
type TestEventMap = {
	tick: readonly [count: number]
	named: readonly [name: string, age: number]
	signal: readonly []
}

describe('Emitter', () => {
	it('delivers exact typed arguments to a registered listener', () => {
		const emitter = new Emitter<TestEventMap>()
		const tick = createRecorder<readonly [number]>()
		emitter.on('tick', tick.handler)

		emitter.emit('tick', 7)

		expect(tick.calls).toEqual([[7]])
	})

	it('fires multiple listeners in registration order', () => {
		const emitter = new Emitter<TestEventMap>()
		const order: string[] = []
		emitter.on('signal', () => order.push('first'))
		emitter.on('signal', () => order.push('second'))
		emitter.on('signal', () => order.push('third'))

		emitter.emit('signal')

		expect(order).toEqual(['first', 'second', 'third'])
	})

	it('passes every labeled tuple element to the listener', () => {
		const emitter = new Emitter<TestEventMap>()
		const named = createRecorder<readonly [string, number]>()
		emitter.on('named', named.handler)

		emitter.emit('named', 'Ada', 36)

		expect(named.calls).toEqual([['Ada', 36]])
	})

	it('fires a once listener once and then removes it', () => {
		const emitter = new Emitter<TestEventMap>()
		const tick = createRecorder<readonly [number]>()
		emitter.once('tick', tick.handler)

		emitter.emit('tick', 1)
		emitter.emit('tick', 2)
		emitter.emit('tick', 3)

		expect(tick.calls).toEqual([[1]])
		expect(emitter.count('tick')).toBe(0)
	})

	it('removes a specific listener with off so later emits skip it', () => {
		const emitter = new Emitter<TestEventMap>()
		const kept = createRecorder<readonly [number]>()
		const removed = createRecorder<readonly [number]>()
		emitter.on('tick', kept.handler)
		emitter.on('tick', removed.handler)

		emitter.off('tick', removed.handler)
		emitter.emit('tick', 5)

		expect(kept.calls).toEqual([[5]])
		expect(removed.count).toBe(0)
	})

	it('removes a pending once wrapper when off receives the original handler', () => {
		const emitter = new Emitter<TestEventMap>()
		const tick = createRecorder<readonly [number]>()
		emitter.once('tick', tick.handler)

		emitter.off('tick', tick.handler)
		emitter.emit('tick', 9)

		expect(tick.count).toBe(0)
		expect(emitter.count('tick')).toBe(0)
	})

	it('reports listener counts per event and across all events', () => {
		const emitter = new Emitter<TestEventMap>()
		emitter.on('tick', () => {})
		emitter.on('tick', () => {})
		emitter.on('signal', () => {})

		expect(emitter.count('tick')).toBe(2)
		expect(emitter.count('signal')).toBe(1)
		expect(emitter.count()).toBe(3)
	})

	it('drops one event on clear while leaving other events intact', () => {
		const emitter = new Emitter<TestEventMap>()
		emitter.on('tick', () => {})
		emitter.on('signal', () => {})

		emitter.clear('tick')

		expect(emitter.count('tick')).toBe(0)
		expect(emitter.count('signal')).toBe(1)
		expect(emitter.count()).toBe(1)
	})

	it('drops every listener on clear without destroying the emitter', () => {
		const emitter = new Emitter<TestEventMap>()
		emitter.on('tick', () => {})
		emitter.on('signal', () => {})

		emitter.clear()

		expect(emitter.count()).toBe(0)
		expect(emitter.destroyed).toBe(false)
	})

	it('clears listeners, sets destroyed, and ignores later on and emit calls', () => {
		const emitter = new Emitter<TestEventMap>()
		const tick = createRecorder<readonly [number]>()
		emitter.on('tick', tick.handler)

		emitter.destroy()

		expect(emitter.destroyed).toBe(true)
		expect(emitter.count()).toBe(0)

		emitter.on('tick', tick.handler)
		emitter.emit('tick', 1)
		expect(tick.count).toBe(0)
		expect(emitter.count()).toBe(0)
	})

	it('remains destroyed and empty when destroy runs repeatedly', () => {
		const emitter = new Emitter<TestEventMap>()
		emitter.destroy()
		emitter.destroy()

		expect(emitter.destroyed).toBe(true)
		expect(emitter.count()).toBe(0)
	})

	it('fires initial on hooks on matching events', () => {
		const tick = createRecorder<readonly [number]>()
		const signal = createRecorder<readonly []>()
		const emitter = new Emitter<TestEventMap>({
			on: { tick: tick.handler, signal: signal.handler },
		})

		emitter.emit('tick', 4)
		emitter.emit('signal')

		expect(tick.calls).toEqual([[4]])
		expect(signal.count).toBe(1)
	})

	it('isolates a throwing listener, runs siblings, and routes the throw to error', () => {
		const errors = createRecorder<Parameters<EmitterErrorHandler>>()
		const emitter = new Emitter<TestEventMap>({ error: errors.handler })
		const before = createRecorder<readonly [number]>()
		const after = createRecorder<readonly [number]>()
		const failure = new Error('listener boom')
		emitter.on('tick', before.handler)
		emitter.on('tick', () => {
			throw failure
		})
		emitter.on('tick', after.handler)

		// emit does NOT rethrow — both siblings still ran, and the error went to the handler.
		expect(() => emitter.emit('tick', 2)).not.toThrow()
		expect(before.calls).toEqual([[2]])
		expect(after.calls).toEqual([[2]])
		expect(errors.calls).toEqual([[failure, 'tick']])
	})

	it('swallows a listener throw silently when no error handler is set', () => {
		const emitter = new Emitter<TestEventMap>()
		const after = createRecorder<readonly [number]>()
		emitter.on('tick', () => {
			throw new Error('boom')
		})
		emitter.on('tick', after.handler)

		expect(() => emitter.emit('tick', 1)).not.toThrow()
		expect(after.calls).toEqual([[1]])
	})

	it('routes EVERY throwing listener, not just the first', () => {
		const errors = createRecorder<Parameters<EmitterErrorHandler>>()
		const emitter = new Emitter<TestEventMap>({ error: errors.handler })
		const first = new Error('first')
		const second = new Error('second')
		emitter.on('tick', () => {
			throw first
		})
		emitter.on('tick', () => {
			throw second
		})

		emitter.emit('tick', 3)

		expect(errors.calls).toEqual([
			[first, 'tick'],
			[second, 'tick'],
		])
	})

	it('swallows a throw from the error handler without recursion or escape', () => {
		const errors = createRecorder<Parameters<EmitterErrorHandler>>()
		const emitter = new Emitter<TestEventMap>({
			error: (error, event) => {
				errors.handler(error, event)
				throw new Error('handler bug')
			},
		})
		const failure = new Error('listener boom')
		emitter.on('tick', () => {
			throw failure
		})

		// Neither the listener throw nor the handler throw escapes; the handler fired exactly once.
		expect(() => emitter.emit('tick', 4)).not.toThrow()
		expect(errors.calls).toEqual([[failure, 'tick']])
	})

	it('fires a doubly registered once handler twice and then removes both', () => {
		const emitter = new Emitter<TestEventMap>()
		const tick = createRecorder<readonly [number]>()
		emitter.once('tick', tick.handler)
		emitter.once('tick', tick.handler)

		emitter.emit('tick', 1)

		expect(tick.calls).toEqual([[1], [1]])

		emitter.emit('tick', 2)

		expect(tick.calls).toEqual([[1], [1]])
		expect(emitter.count('tick')).toBe(0)
	})

	it('removes both wrappers of a doubly registered once handler via off', () => {
		const emitter = new Emitter<TestEventMap>()
		const tick = createRecorder<readonly [number]>()
		emitter.once('tick', tick.handler)
		emitter.once('tick', tick.handler)

		emitter.off('tick', tick.handler)
		emitter.emit('tick', 1)

		expect(tick.count).toBe(0)
		expect(emitter.count('tick')).toBe(0)
	})

	it('removes both on and once registrations of the same handler via off', () => {
		const emitter = new Emitter<TestEventMap>()
		const tick = createRecorder<readonly [number]>()
		emitter.on('tick', tick.handler)
		emitter.once('tick', tick.handler)

		emitter.off('tick', tick.handler)
		emitter.emit('tick', 1)

		expect(tick.count).toBe(0)
		expect(emitter.count('tick')).toBe(0)
	})

	it('delivers empty-tuple events as pure signals', () => {
		const emitter = new Emitter<TestEventMap>()
		const signal = createRecorder<readonly []>()
		emitter.on('signal', signal.handler)

		emitter.emit('signal')
		emitter.emit('signal')

		expect(signal.count).toBe(2)
		expect(signal.calls).toEqual([[], []])
	})

	it('defers a listener added during emit until the next round', () => {
		const emitter = new Emitter<TestEventMap>()
		const late = createRecorder<readonly [number]>()
		emitter.on('tick', () => {
			emitter.on('tick', late.handler)
		})

		emitter.emit('tick', 1)
		expect(late.count).toBe(0)

		emitter.emit('tick', 2)
		expect(late.calls).toEqual([[2]])
	})

	it('fires a snapshotted listener removed mid-emit once before skipping it next round', () => {
		const emitter = new Emitter<TestEventMap>()
		const removed = createRecorder<readonly [number]>()
		emitter.on('tick', () => {
			emitter.off('tick', removed.handler)
		})
		emitter.on('tick', removed.handler)

		emitter.emit('tick', 1)
		expect(removed.calls).toEqual([[1]])

		emitter.emit('tick', 2)
		expect(removed.calls).toEqual([[1]])
	})

	it('finishes snapshotted listeners when destroyed mid-emit and ignores calls after', () => {
		const emitter = new Emitter<TestEventMap>()
		const after = createRecorder<readonly [number]>()
		emitter.on('tick', () => {
			emitter.destroy()
		})
		emitter.on('tick', after.handler)

		emitter.emit('tick', 1)
		expect(after.calls).toEqual([[1]])
		expect(emitter.destroyed).toBe(true)

		emitter.emit('tick', 2)
		emitter.on('tick', after.handler)
		emitter.once('tick', after.handler)
		expect(after.calls).toEqual([[1]])
		expect(emitter.count()).toBe(0)
	})

	it('completes an outer emit when a listener emits a different event reentrantly', () => {
		const emitter = new Emitter<TestEventMap>()
		const named = createRecorder<readonly [string, number]>()
		emitter.on('named', named.handler)
		const order: string[] = []
		emitter.on('tick', () => {
			order.push('tick-start')
			emitter.emit('named', 'Ada', 36)
			order.push('tick-end')
		})

		emitter.emit('tick', 1)

		expect(order).toEqual(['tick-start', 'tick-end'])
		expect(named.calls).toEqual([['Ada', 36]])
	})

	it('terminates a bounded self-reentrant once listener after one delivery', () => {
		const emitter = new Emitter<TestEventMap>()
		const tick = createRecorder<readonly [number]>()
		emitter.once('tick', (count) => {
			tick.handler(count)
			if (count < 3) emitter.emit('tick', count + 1)
		})

		emitter.emit('tick', 1)

		expect(tick.calls).toEqual([[1]])
		expect(emitter.count('tick')).toBe(0)
	})

	it('fires an initial on hook before manually added listeners in registration order', () => {
		const order: string[] = []
		const emitter = new Emitter<TestEventMap>({
			on: { signal: () => order.push('hook') },
		})
		emitter.on('signal', () => order.push('manual'))

		emitter.emit('signal')

		expect(order).toEqual(['hook', 'manual'])
	})

	it('includes pending once wrappers in count until they fire', () => {
		const emitter = new Emitter<TestEventMap>()
		emitter.once('tick', () => {})

		expect(emitter.count('tick')).toBe(1)

		emitter.emit('tick', 1)

		expect(emitter.count('tick')).toBe(0)
	})

	it('drops pending once wrappers for one event on clear', () => {
		const emitter = new Emitter<TestEventMap>()
		const tick = createRecorder<readonly [number]>()
		emitter.once('tick', tick.handler)

		emitter.clear('tick')
		emitter.emit('tick', 1)

		expect(tick.count).toBe(0)
		expect(emitter.count('tick')).toBe(0)
	})

	it('drops all pending once wrappers across events on clear', () => {
		const emitter = new Emitter<TestEventMap>()
		const tick = createRecorder<readonly [number]>()
		const signal = createRecorder<readonly []>()
		emitter.once('tick', tick.handler)
		emitter.once('signal', signal.handler)

		emitter.clear()
		emitter.emit('tick', 1)
		emitter.emit('signal')

		expect(tick.count).toBe(0)
		expect(signal.count).toBe(0)
	})

	it('passes the exact thrown value and event name to the error handler', () => {
		const errors = createRecorder<Parameters<EmitterErrorHandler>>()
		const emitter = new Emitter<TestEventMap>({ error: errors.handler })
		emitter.on('named', () => {
			throw new Error('named boom')
		})

		emitter.emit('named', 'Ada', 36)

		expect(errors.calls).toHaveLength(1)
		const [error, event] = errors.calls[0] ?? [undefined, '']
		expect(error).toBeInstanceOf(Error)
		expect(event).toBe('named')
	})

	it('forwards a non-Error thrown value verbatim to the error handler', () => {
		const errors = createRecorder<Parameters<EmitterErrorHandler>>()
		const emitter = new Emitter<TestEventMap>({ error: errors.handler })
		emitter.on('tick', () => {
			throw 'string boom'
		})

		emitter.emit('tick', 1)

		expect(errors.calls).toEqual([['string boom', 'tick']])
	})

	it('registers and invokes nothing for an empty on hook and omitted error handler', () => {
		const emitter = new Emitter<TestEventMap>({ on: {} })

		expect(() => emitter.emit('tick', 1)).not.toThrow()
		expect(emitter.count('tick')).toBe(0)
	})

	it('fires a snapshotted once listener removed mid-emit once and never again', () => {
		const emitter = new Emitter<TestEventMap>()
		const tick = createRecorder<readonly [number]>()
		emitter.on('tick', () => {
			emitter.off('tick', tick.handler)
		})
		emitter.once('tick', tick.handler)

		emitter.emit('tick', 1)
		expect(tick.calls).toEqual([[1]])

		emitter.emit('tick', 2)
		expect(tick.calls).toEqual([[1]])
	})

	it('defers a once listener registered during emit until the next round', () => {
		const emitter = new Emitter<TestEventMap>()
		const g = createRecorder<readonly [number]>()
		emitter.once('tick', () => {
			emitter.once('tick', g.handler)
		})

		emitter.emit('tick', 1)
		expect(g.count).toBe(0)

		emitter.emit('tick', 2)
		expect(g.calls).toEqual([[2]])

		emitter.emit('tick', 3)
		expect(g.calls).toEqual([[2]])
	})

	it('invokes a shared handler as both listener and error handler', () => {
		const dual = createRecorder()
		const emitter = new Emitter<TestEventMap>({ error: dual.handler })
		emitter.on('tick', dual.handler)
		const failure = new Error('sibling boom')
		emitter.on('tick', () => {
			throw failure
		})

		emitter.emit('tick', 5)

		expect(dual.calls).toEqual([[5], [failure, 'tick']])
	})
})

describe('Emitter — type-level', () => {
	it('typechecks handler and emit signatures', () => {
		const emitter = new Emitter<TestEventMap>()

		expectTypeOf(emitter.on<'named'>)
			.parameter(1)
			.parameters.toEqualTypeOf<[string, number]>()
		expectTypeOf(emitter.emit<'tick'>).parameters.toEqualTypeOf<[event: 'tick', count: number]>()
		expectTypeOf(emitter.emit<'signal'>).parameters.toEqualTypeOf<[event: 'signal']>()
		expectTypeOf<EmitterErrorHandler>().parameters.toEqualTypeOf<[error: unknown, event: string]>()
	})
})
