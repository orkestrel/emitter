import { createRecorder } from '@orkestrel/test'
import { Emitter } from '@src/core'
import { describe, expect, it } from 'vitest'
import {
	EMITTER_ERROR_HOOKS,
	EMITTER_EVENTS,
	EMITTER_GUARDS,
	EMITTER_IN_EMIT,
	EMITTER_LISTENERS,
	EMITTER_SPOKEN,
	EMITTER_STATES,
	EMITTER_SUBJECTS,
	applyEmitterOperation,
	assertEmitterState,
	buildEmitterScenarios,
	cloneMatrix,
	collectEmitterCases,
	createEmitterScenarioContext,
	createErrorHook,
	createTargetHandler,
	driveEmitterCase,
	dropMatrixRow,
	mapMatrixRow,
	observeErrorRoute,
	plantConflictRow,
	plantIdleRow,
	plantOwedRow,
	plantSilentRow,
	plantSpokenRow,
	plantTransitionTarget,
	readEmitterMatrix,
	readEmitterState,
	toFlatEmitterSubject,
} from './setupServer.js'

describe('setupServer', () => {
	it('reads the emitter decision matrix with zero parse findings', () => {
		const matrix = readEmitterMatrix()

		expect(matrix.scope).toBe('emitter')
		expect(matrix.findings).toEqual([])
		expect(matrix.rows).toHaveLength(26)
	})

	it('builds complete guard and subject populations', () => {
		expect(EMITTER_GUARDS).toHaveLength(
			EMITTER_IN_EMIT.length * EMITTER_LISTENERS.length * EMITTER_ERROR_HOOKS.length,
		)
		expect(EMITTER_SUBJECTS).toHaveLength(EMITTER_STATES.length * EMITTER_EVENTS.length * 24)
		expect(EMITTER_SPOKEN.length).toBeGreaterThan(0)
	})

	it('converts an EmitterMatrixSubject into a flat MatrixSubject', () => {
		expect(
			toFlatEmitterSubject({
				from: 'active',
				event: 'emit',
				inEmit: true,
				listener: 'throwing',
				errorHook: 'present',
			}),
		).toEqual({
			from: 'active',
			event: 'emit',
			inEmit: true,
			listener: 'throwing',
			errorHook: 'present',
		})
	})

	it('creates error hooks matching each error-hook kind', () => {
		const presentRecorder =
			createRecorder<Parameters<NonNullable<ReturnType<typeof createErrorHook>>>>()
		const throwingRecorder =
			createRecorder<Parameters<NonNullable<ReturnType<typeof createErrorHook>>>>()
		const presentHook = createErrorHook('present', presentRecorder)
		const throwingHook = createErrorHook('throwing', throwingRecorder)

		expect(createErrorHook('absent', presentRecorder)).toBeUndefined()
		presentHook?.('err-a', 'primary')
		expect(presentRecorder.calls).toEqual([['err-a', 'primary']])
		expect(() => throwingHook?.('err-b', 'secondary')).toThrow('error hook failure')
		expect(throwingRecorder.calls).toEqual([['err-b', 'secondary']])
	})

	it('creates target listeners matching each listener kind', () => {
		const normal = createRecorder<readonly [number]>()
		const throwing = createRecorder<readonly [number]>()
		const normalHandler = createTargetHandler('on', normal)
		const throwingHandler = createTargetHandler('throwing', throwing)

		normalHandler(5)
		expect(normal.calls).toEqual([[5]])
		expect(() => throwingHandler(9)).toThrow('listener failure')
		expect(throwing.calls).toEqual([[9]])
	})

	it('derives errorRoute outcomes from throw presence and recorder count', () => {
		expect(observeErrorRoute('present', 0, false)).toBe('unused')
		expect(observeErrorRoute('absent', 0, true)).toBe('swallowed')
		expect(observeErrorRoute('present', 1, true)).toBe('routed')
		expect(observeErrorRoute('throwing', 1, true)).toBe('contained')
	})

	it('applies every EmitterEvent operation against a live Emitter', () => {
		const emitter = new Emitter<{ primary: readonly [number]; secondary: readonly [number] }>()
		const calls = createRecorder<readonly [number]>()
		const handler = createTargetHandler('on', calls)

		applyEmitterOperation(emitter, 'on', 'primary', handler)
		applyEmitterOperation(emitter, 'emit', 'primary', handler)
		applyEmitterOperation(emitter, 'off', 'primary', handler)
		applyEmitterOperation(emitter, 'once', 'primary', handler)
		applyEmitterOperation(emitter, 'clear', 'primary', handler)
		applyEmitterOperation(emitter, 'destroy', 'primary', handler)

		expect(calls.calls).toEqual([[1]])
		expect(emitter.destroyed).toBe(true)
	})

	it('drives and collects all 288 distinct real Emitter matrix cases', () => {
		const single = driveEmitterCase({
			from: 'active',
			event: 'emit',
			inEmit: false,
			listener: 'once',
			errorHook: 'absent',
		})
		const cases = collectEmitterCases()

		expect(single.observed).toEqual({
			to: 'active',
			delivery: 'delivered',
			registration: 'removed',
			errorRoute: 'unused',
		})
		expect(cases).toHaveLength(288)
	})

	it('clones and mutates matrices without altering the source matrix', () => {
		const matrix = readEmitterMatrix()
		const cloned = cloneMatrix(matrix, { question: 'Mutated question' })
		const dropped = dropMatrixRow(matrix, 'emitter-1')
		const mapped = mapMatrixRow(matrix, 'emitter-1', (row) => ({ ...row, why: 'Updated' }))
		const conflicted = plantConflictRow(matrix, 'emitter-1', 'to', 'destroyed')
		const owed = plantOwedRow(matrix, 'emitter-1', 'unit-a', 'deferred')
		const silent = plantSilentRow(matrix, 'emitter-1', 'delivery')
		const idle = plantIdleRow(matrix, 'emitter-1', 'listener', 'unreachable')
		const spoken = plantSpokenRow(matrix, 'emitter-1', 'Speaks of error without checking it.')
		const exited = plantTransitionTarget(matrix, 'emitter-25', 'active')

		expect(cloned.question).toBe('Mutated question')
		expect(dropped.rows).toHaveLength(matrix.rows.length - 1)
		expect(mapped.rows[0]?.why).toBe('Updated')
		expect(conflicted.rows).toHaveLength(matrix.rows.length + 1)
		expect(owed.rows[0]?.state).toBe('owed')
		expect(owed.rows[0]?.unit).toBe('unit-a')
		expect(owed.rows[0]?.today).toBe('deferred')
		expect(silent.rows[0]?.outcomes.some((outcome) => outcome.key === 'delivery')).toBe(false)
		expect(idle.rows[0]?.checks.some((check) => check.value === 'unreachable')).toBe(true)
		expect(spoken.rows[0]?.why).toContain('error')
		expect(exited.rows.find((row) => row.id === 'emitter-25')?.outcomes[0]?.value).toBe('active')
		expect(() => plantConflictRow(matrix, 'emitter-9999', 'to', 'active')).toThrow(
			'Missing matrix row: emitter-9999',
		)
	})

	it('creates scenario contexts, reads state, asserts state, and builds scenarios', () => {
		const context = createEmitterScenarioContext()
		const scenarios = buildEmitterScenarios()

		expect(readEmitterState(context.emitter)).toBe('active')
		expect(() => assertEmitterState(context, 'active')).not.toThrow()
		expect(() => assertEmitterState(context, 'destroyed')).toThrow(
			'Expected emitter state destroyed, observed active',
		)
		context.emitter.destroy()
		expect(readEmitterState(context.emitter)).toBe('destroyed')
		expect(scenarios).toHaveLength(14)
	})
})
