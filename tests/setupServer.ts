import type { EmitterErrorHandler, EmitterHandler, EmitterInterface } from '@src/core'
import type {
	Matrix,
	MatrixCase,
	MatrixRow,
	MatrixSubject,
	MatrixValue,
	RecorderInterface,
	StateScenario,
} from '@orkestrel/test'
import { Emitter } from '@src/core'
import { createRecorder, filterMatrixDistinct, resolveRoot } from '@orkestrel/test'
import { readMatrix } from '@orkestrel/test/server'

/** Names the lifecycle states an `Emitter` occupies. */
export type EmitterState = 'active' | 'destroyed'

/** Names the public operations that drive an `Emitter` transition. */
export type EmitterEvent = 'on' | 'once' | 'off' | 'emit' | 'clear' | 'destroy'

/** Names the target-listener configurations exercised across matrix cases. */
export type EmitterListenerKind = 'absent' | 'on' | 'once' | 'throwing'

/** Names the `EmitterOptions.error` configurations exercised across matrix cases. */
export type EmitterErrorHookKind = 'absent' | 'present' | 'throwing'

/** Names the event map used by matrix execution scenarios. */
export type EmitterMatrixEventMap = {
	primary: readonly [value: number]
	secondary: readonly [value: number]
}

/** Represents one strongly typed subject evaluated against `tests/fixtures/matrices/emitter.md`. */
export interface EmitterMatrixSubject {
	readonly from: EmitterState
	readonly event: EmitterEvent
	readonly inEmit: boolean
	readonly listener: EmitterListenerKind
	readonly errorHook: EmitterErrorHookKind
}

/** Holds the live `Emitter` and call recorders driven by a `StateScenario`. */
export interface EmitterScenarioContext {
	readonly emitter: EmitterInterface<EmitterMatrixEventMap>
	readonly target: RecorderInterface<readonly [number]>
	readonly sibling: RecorderInterface<readonly [number]>
	readonly errors: RecorderInterface<Parameters<EmitterErrorHandler>>
	readonly targetHandler: EmitterHandler<readonly [number]>
	readonly siblingHandler: EmitterHandler<readonly [number]>
}

/** Resolves the workspace root URL from this root setup module. */
export const WORKSPACE_ROOT: URL = resolveRoot(import.meta)

/** Resolves the matrix fixture directory URL anchored to the workspace root. */
export const MATRIX_DIRECTORY: URL = new URL('tests/fixtures/matrices/', WORKSPACE_ROOT)

/** Lists the complete declared `Emitter` lifecycle states. */
export const EMITTER_STATES: readonly EmitterState[] = Object.freeze(['active', 'destroyed'])

/** Lists the complete declared `Emitter` transition events. */
export const EMITTER_EVENTS: readonly EmitterEvent[] = Object.freeze([
	'on',
	'once',
	'off',
	'emit',
	'clear',
	'destroy',
])

/** Lists the declared `inEmit` reentrancy flags. */
export const EMITTER_IN_EMIT: readonly boolean[] = Object.freeze([false, true])

/** Lists the declared target-listener kinds. */
export const EMITTER_LISTENERS: readonly EmitterListenerKind[] = Object.freeze([
	'absent',
	'on',
	'once',
	'throwing',
])

/** Lists the declared `error` hook kinds. */
export const EMITTER_ERROR_HOOKS: readonly EmitterErrorHookKind[] = Object.freeze([
	'absent',
	'present',
	'throwing',
])

/** Lists all guard combinations `(inEmit × listener × errorHook)` passed to `scanMatrixTransitions`. */
export const EMITTER_GUARDS: readonly MatrixSubject[] = Object.freeze(
	EMITTER_IN_EMIT.flatMap((inEmit) =>
		EMITTER_LISTENERS.flatMap((listener) =>
			EMITTER_ERROR_HOOKS.map((errorHook) => ({ inEmit, listener, errorHook })),
		),
	),
)

/** Lists all 288 `(from × event × inEmit × listener × errorHook)` subject combinations. */
export const EMITTER_SUBJECTS: readonly EmitterMatrixSubject[] = Object.freeze(
	EMITTER_STATES.flatMap((from) =>
		EMITTER_EVENTS.flatMap((event) =>
			EMITTER_IN_EMIT.flatMap((inEmit) =>
				EMITTER_LISTENERS.flatMap((listener) =>
					EMITTER_ERROR_HOOKS.map((errorHook) => ({
						from,
						event,
						inEmit,
						listener,
						errorHook,
					})),
				),
			),
		),
	),
)

/** Lists concept words in `why` prose and the condition columns that must ground each concept. */
export const EMITTER_SPOKEN: ReadonlyArray<readonly [pattern: RegExp, fields: readonly string[]]> =
	Object.freeze([
		[/\bdestroyed\b/iu, ['from', 'event']],
		[/\bemit\b/iu, ['event', 'inEmit']],
		[/\bonce\b/iu, ['event', 'listener']],
		[/\berror\b/iu, ['errorHook', 'listener']],
		[/\bthrow(?:ing|s)?\b/iu, ['listener', 'errorHook']],
		[/\bsnapshot(?:ted)?\b/iu, ['inEmit']],
		[/\bdefer(?:s|red)?\b/iu, ['inEmit']],
	])

/** Reads and parses the tracked `emitter` Markdown matrix fixture. */
export function readEmitterMatrix(): Matrix {
	return readMatrix(MATRIX_DIRECTORY, 'emitter')
}

/** Converts a typed `EmitterMatrixSubject` into a flat `MatrixSubject` record. */
export function toFlatEmitterSubject(subject: EmitterMatrixSubject): MatrixSubject {
	return {
		from: subject.from,
		event: subject.event,
		inEmit: subject.inEmit,
		listener: subject.listener,
		errorHook: subject.errorHook,
	}
}

/** Builds the `EmitterOptions.error` callback matching an `EmitterErrorHookKind`. */
export function createErrorHook(
	kind: EmitterErrorHookKind,
	recorder: RecorderInterface<Parameters<EmitterErrorHandler>>,
): EmitterErrorHandler | undefined {
	if (kind === 'absent') return undefined
	if (kind === 'present') return recorder.handler
	return (error, event) => {
		recorder.handler(error, event)
		throw new Error('error hook failure')
	}
}

/** Builds a listener callback matching an `EmitterListenerKind`. */
export function createTargetHandler(
	kind: EmitterListenerKind,
	recorder: RecorderInterface<readonly [number]>,
): EmitterHandler<readonly [number]> {
	if (kind === 'throwing') {
		return (value) => {
			recorder.handler(value)
			throw new Error('listener failure')
		}
	}
	return (value) => {
		recorder.handler(value)
	}
}

/** Applies one non-emit operation on an `Emitter` instance for a target event and handler. */
export function applyEmitterOperation(
	emitter: EmitterInterface<EmitterMatrixEventMap>,
	event: EmitterEvent,
	channel: keyof EmitterMatrixEventMap,
	handler: EmitterHandler<readonly [number]>,
): void {
	switch (event) {
		case 'on':
			emitter.on(channel, handler)
			return
		case 'once':
			emitter.once(channel, handler)
			return
		case 'off':
			emitter.off(channel, handler)
			return
		case 'emit':
			emitter.emit(channel, 1)
			return
		case 'clear':
			emitter.clear(channel)
			return
		case 'destroy':
			emitter.destroy()
	}
}

/** Derives the observed `errorRoute` outcome from error recorder count and hook configuration. */
export function observeErrorRoute(
	errorHook: EmitterErrorHookKind,
	errorCount: number,
	threwDuringEmit: boolean,
): string {
	if (!threwDuringEmit) return 'unused'
	if (errorCount === 0) return 'swallowed'
	return errorHook === 'throwing' ? 'contained' : 'routed'
}

/** Drives one real `Emitter` instance for an `EmitterMatrixSubject` and observes its outcomes. */
export function driveEmitterCase(subject: EmitterMatrixSubject): MatrixCase {
	const errorRecorder = createRecorder<Parameters<EmitterErrorHandler>>()
	const errorHook = createErrorHook(subject.errorHook, errorRecorder)
	const emitter = new Emitter<EmitterMatrixEventMap>(
		errorHook === undefined ? undefined : { error: errorHook },
	)
	const targetRecorder = createRecorder<readonly [number]>()
	const targetHandler = createTargetHandler(subject.listener, targetRecorder)
	const freshRecorder = createRecorder<readonly [number]>()
	const freshHandler = createTargetHandler('on', freshRecorder)
	const isRegistration = subject.event === 'on' || subject.event === 'once'
	const listenerChannel: keyof EmitterMatrixEventMap =
		subject.inEmit && isRegistration ? 'secondary' : 'primary'

	if (subject.listener === 'once') {
		emitter.once(listenerChannel, targetHandler)
	} else if (subject.listener === 'on' || subject.listener === 'throwing') {
		emitter.on(listenerChannel, targetHandler)
	}

	if (subject.from === 'destroyed' && !subject.inEmit) {
		emitter.destroy()
	}

	const countBefore = emitter.count('primary')

	if (subject.inEmit && subject.from === 'destroyed') {
		emitter.on('secondary', () => {
			emitter.destroy()
		})
		emitter.on('secondary', () => {
			const handlerToUse = isRegistration ? freshHandler : targetHandler
			applyEmitterOperation(emitter, subject.event, 'primary', handlerToUse)
		})
		emitter.emit('secondary', 0)
		emitter.emit('primary', 2)
		const skippedInDestroyed =
			subject.event === 'emit' &&
			targetRecorder.count === 0 &&
			freshRecorder.count === 0 &&
			emitter.count('primary') === 0
		return {
			label: JSON.stringify(subject),
			subject: toFlatEmitterSubject(subject),
			observed: {
				to: emitter.destroyed ? 'destroyed' : 'active',
				delivery: skippedInDestroyed ? 'skipped' : 'idle',
				registration: 'unchanged',
				errorRoute: 'unused',
			},
		}
	}

	if (subject.inEmit && subject.event === 'emit') {
		emitter.on('secondary', () => {
			emitter.emit('primary', 1)
		})
		emitter.emit('secondary', 0)
		const countAfter = emitter.count('primary')
		const delivered = targetRecorder.count > 0
		const threw = subject.listener === 'throwing' && delivered
		return {
			label: JSON.stringify(subject),
			subject: toFlatEmitterSubject(subject),
			observed: {
				to: emitter.destroyed ? 'destroyed' : 'active',
				delivery: delivered ? 'delivered' : 'skipped',
				registration: countBefore === 0 ? 'unchanged' : countAfter === 0 ? 'removed' : 'retained',
				errorRoute: observeErrorRoute(subject.errorHook, errorRecorder.count, threw),
			},
		}
	}

	if (subject.inEmit && isRegistration) {
		emitter.once('primary', () => {
			applyEmitterOperation(emitter, subject.event, 'primary', freshHandler)
		})
		emitter.emit('primary', 1)
		const deferredDuringRound = freshRecorder.count === 0
		const countAfterFirst = emitter.count('primary')
		emitter.emit('primary', 2)
		const addedForNextRound = countAfterFirst === 1 && freshRecorder.count === 1
		return {
			label: JSON.stringify(subject),
			subject: toFlatEmitterSubject(subject),
			observed: {
				to: emitter.destroyed ? 'destroyed' : 'active',
				delivery: deferredDuringRound ? 'deferred' : 'delivered',
				registration: addedForNextRound ? 'added' : 'unchanged',
				errorRoute: 'unused',
			},
		}
	}

	if (subject.inEmit) {
		const mutatorChannel: keyof EmitterMatrixEventMap =
			subject.listener === 'absent' ? 'secondary' : 'primary'
		if (mutatorChannel === 'primary') {
			emitter.clear('primary')
			emitter.once('primary', () => {
				applyEmitterOperation(emitter, subject.event, 'primary', targetHandler)
			})
			if (subject.listener === 'once') {
				emitter.once('primary', targetHandler)
			} else {
				emitter.on('primary', targetHandler)
			}
			emitter.emit('primary', 1)
			const countAfterFirst = emitter.count('primary')
			emitter.emit('primary', 2)
			const ranOnce = targetRecorder.count === 1 && countAfterFirst === 0
			const threw = subject.listener === 'throwing' && targetRecorder.count > 0
			const registration = !ranOnce ? 'unchanged' : subject.event === 'off' ? 'removed' : 'cleared'
			return {
				label: JSON.stringify(subject),
				subject: toFlatEmitterSubject(subject),
				observed: {
					to: emitter.destroyed ? 'destroyed' : 'active',
					delivery: targetRecorder.count > 0 ? 'delivered' : 'idle',
					registration,
					errorRoute: observeErrorRoute(subject.errorHook, errorRecorder.count, threw),
				},
			}
		}
		emitter.once('secondary', () => {
			applyEmitterOperation(emitter, subject.event, 'primary', targetHandler)
		})
		emitter.emit('secondary', 0)
		return {
			label: JSON.stringify(subject),
			subject: toFlatEmitterSubject(subject),
			observed: {
				to: emitter.destroyed ? 'destroyed' : 'active',
				delivery: 'idle',
				registration: 'unchanged',
				errorRoute: 'unused',
			},
		}
	}

	const handlerToApply = isRegistration ? freshHandler : targetHandler
	applyEmitterOperation(emitter, subject.event, 'primary', handlerToApply)
	const countAfter = emitter.count('primary')
	const deliveredOutside = subject.event === 'emit' && targetRecorder.count > 0
	const threwOutside =
		subject.from === 'active' &&
		subject.event === 'emit' &&
		subject.listener === 'throwing' &&
		deliveredOutside

	if (subject.from === 'destroyed') {
		emitter.emit('primary', 2)
		return {
			label: JSON.stringify(subject),
			subject: toFlatEmitterSubject(subject),
			observed: {
				to: emitter.destroyed ? 'destroyed' : 'active',
				delivery: subject.event === 'emit' ? 'skipped' : 'idle',
				registration: 'unchanged',
				errorRoute: 'unused',
			},
		}
	}

	if (isRegistration) {
		return {
			label: JSON.stringify(subject),
			subject: toFlatEmitterSubject(subject),
			observed: {
				to: emitter.destroyed ? 'destroyed' : 'active',
				delivery: 'idle',
				registration: countAfter > countBefore ? 'added' : 'unchanged',
				errorRoute: 'unused',
			},
		}
	}

	if (subject.event === 'emit') {
		return {
			label: JSON.stringify(subject),
			subject: toFlatEmitterSubject(subject),
			observed: {
				to: emitter.destroyed ? 'destroyed' : 'active',
				delivery: deliveredOutside ? 'delivered' : 'skipped',
				registration: countBefore === 0 ? 'unchanged' : countAfter === 0 ? 'removed' : 'retained',
				errorRoute: observeErrorRoute(subject.errorHook, errorRecorder.count, threwOutside),
			},
		}
	}

	return {
		label: JSON.stringify(subject),
		subject: toFlatEmitterSubject(subject),
		observed: {
			to: emitter.destroyed ? 'destroyed' : 'active',
			delivery: 'idle',
			registration:
				countBefore === 0 ? 'unchanged' : subject.event === 'off' ? 'removed' : 'cleared',
			errorRoute: 'unused',
		},
	}
}

/** Collects deduplicated real-`Emitter` `MatrixCase` observations across all 288 subjects. */
export function collectEmitterCases(): readonly MatrixCase[] {
	return filterMatrixDistinct(EMITTER_SUBJECTS.map(driveEmitterCase))
}

/** Clones a `Matrix` with selected fields replaced for planted negative controls. */
export function cloneMatrix(
	matrix: Matrix,
	overrides?: Partial<Pick<Matrix, 'question' | 'reading' | 'axes' | 'rows' | 'findings'>>,
): Matrix {
	return {
		...matrix,
		...overrides,
	}
}

/** Returns a cloned `Matrix` with the named row removed. */
export function dropMatrixRow(matrix: Matrix, id: string): Matrix {
	return cloneMatrix(matrix, {
		rows: matrix.rows.filter((row) => row.id !== id),
	})
}

/** Replaces a specific row in a cloned `Matrix` using a row transform callback. */
export function mapMatrixRow(
	matrix: Matrix,
	id: string,
	transform: (row: MatrixRow) => MatrixRow,
): Matrix {
	return cloneMatrix(matrix, {
		rows: matrix.rows.map((row) => (row.id === id ? transform(row) : row)),
	})
}

/** Appends a conflicting duplicate row for `id` with a changed outcome value. */
export function plantConflictRow(
	matrix: Matrix,
	id: string,
	outcomeKey: string,
	value: MatrixValue,
): Matrix {
	const base = matrix.rows.find((row) => row.id === id)
	if (base === undefined) throw new Error(`Missing matrix row: ${id}`)
	const duplicate: MatrixRow = {
		...base,
		id: `${matrix.scope}-999`,
		outcomes: base.outcomes.map((outcome) =>
			outcome.key === outcomeKey ? { key: outcome.key, value } : outcome,
		),
	}
	return cloneMatrix(matrix, { rows: [...matrix.rows, duplicate] })
}

/** Marks an existing row as `owed` under `unit` with an optional `today` value. */
export function plantOwedRow(
	matrix: Matrix,
	id: string,
	unit: string,
	today?: MatrixValue,
): Matrix {
	return mapMatrixRow(matrix, id, (row) => ({
		...row,
		state: 'owed',
		unit,
		...(today === undefined ? {} : { today }),
	}))
}

/** Removes an outcome key from a row so `scanMatrixSilent` detects the gap. */
export function plantSilentRow(matrix: Matrix, id: string, outcomeKey: string): Matrix {
	return mapMatrixRow(matrix, id, (row) => ({
		...row,
		outcomes: row.outcomes.filter((outcome) => outcome.key !== outcomeKey),
	}))
}

/** Adds an unreached condition check to a row so `scanMatrixIdle` detects the dead row. */
export function plantIdleRow(
	matrix: Matrix,
	id: string,
	field: string,
	value: MatrixValue,
): Matrix {
	return mapMatrixRow(matrix, id, (row) => ({
		...row,
		checks: [
			...row.checks.filter((check) => check.field !== field),
			{ field, comparison: 'equals', value },
		],
	}))
}

/** Replaces a row's `why` prose so `scanMatrixSpoken` detects ungrounded concepts. */
export function plantSpokenRow(matrix: Matrix, id: string, why: string): Matrix {
	return mapMatrixRow(matrix, id, (row) => ({
		...row,
		why,
	}))
}

/** Overrides the target `to` state on a row so `scanMatrixTransitions` detects illegal exits. */
export function plantTransitionTarget(
	matrix: Matrix,
	id: string,
	targetState: MatrixValue,
): Matrix {
	return mapMatrixRow(matrix, id, (row) => ({
		...row,
		outcomes: row.outcomes.map((outcome) =>
			outcome.key === 'to' ? { key: 'to', value: targetState } : outcome,
		),
	}))
}

/** Creates a fresh `EmitterScenarioContext` for sequential `StateScenario` runs. */
export function createEmitterScenarioContext(): EmitterScenarioContext {
	const errors = createRecorder<Parameters<EmitterErrorHandler>>()
	const emitter = new Emitter<EmitterMatrixEventMap>({ error: errors.handler })
	const target = createRecorder<readonly [number]>()
	const sibling = createRecorder<readonly [number]>()
	return {
		emitter,
		target,
		sibling,
		errors,
		targetHandler: (value) => {
			target.handler(value)
		},
		siblingHandler: (value) => {
			sibling.handler(value)
		},
	}
}

/** Reads the current lifecycle state string from a live `Emitter`. */
export function readEmitterState(emitter: EmitterInterface<EmitterMatrixEventMap>): EmitterState {
	return emitter.destroyed ? 'destroyed' : 'active'
}

/** Asserts that `context.emitter` matches `expectedState`, throwing with detail otherwise. */
export function assertEmitterState(
	context: EmitterScenarioContext,
	expectedState: EmitterState,
): void {
	const actual = readEmitterState(context.emitter)
	if (actual !== expectedState) {
		throw new Error(`Expected emitter state ${expectedState}, observed ${actual}`)
	}
}

/** Builds typed `StateScenario` proofs covering `active`, `destroyed`, and mid-emit transitions. */
export function buildEmitterScenarios(): ReadonlyArray<
	StateScenario<EmitterState, EmitterEvent, EmitterScenarioContext>
> {
	return [
		{
			transition: {
				name: 'active registers persistent listener on primary',
				from: 'active',
				event: 'on',
				to: 'active',
			},
			arrange: (context, state) => {
				assertEmitterState(context, state)
			},
			act: (context) => {
				context.emitter.on('primary', context.targetHandler)
				context.emitter.emit('primary', 10)
			},
			assert: (context, state) => {
				assertEmitterState(context, state)
				if (context.emitter.count('primary') !== 1 || context.target.calls.length !== 1) {
					throw new Error('Expected persistent listener to deliver and remain registered')
				}
			},
		},
		{
			transition: {
				name: 'active registers once listener on primary',
				from: 'active',
				event: 'once',
				to: 'active',
			},
			arrange: (context, state) => {
				assertEmitterState(context, state)
			},
			act: (context) => {
				context.emitter.once('primary', context.targetHandler)
				context.emitter.emit('primary', 20)
				context.emitter.emit('primary', 21)
			},
			assert: (context, state) => {
				assertEmitterState(context, state)
				if (context.emitter.count('primary') !== 0 || context.target.calls.length !== 1) {
					throw new Error('Expected once listener to fire once and remove itself')
				}
			},
		},
		{
			transition: {
				name: 'active removes on and once registrations with off',
				from: 'active',
				event: 'off',
				to: 'active',
			},
			arrange: (context, state) => {
				assertEmitterState(context, state)
				context.emitter.on('primary', context.targetHandler)
				context.emitter.once('primary', context.targetHandler)
			},
			act: (context) => {
				context.emitter.off('primary', context.targetHandler)
				context.emitter.emit('primary', 30)
			},
			assert: (context, state) => {
				assertEmitterState(context, state)
				if (context.emitter.count('primary') !== 0 || context.target.count !== 0) {
					throw new Error('Expected off to remove both on and once registrations')
				}
			},
		},
		{
			transition: {
				name: 'active delivers emit synchronously and isolates throws',
				from: 'active',
				event: 'emit',
				to: 'active',
			},
			arrange: (context, state) => {
				assertEmitterState(context, state)
				context.emitter.on('primary', () => {
					throw new Error('boom')
				})
				context.emitter.on('primary', context.targetHandler)
			},
			act: (context) => {
				context.emitter.emit('primary', 40)
			},
			assert: (context, state) => {
				assertEmitterState(context, state)
				if (context.target.calls.length !== 1 || context.errors.calls.length !== 1) {
					throw new Error('Expected emit to deliver to siblings and route throw to error hook')
				}
			},
		},
		{
			transition: {
				name: 'active drops listeners on clear while staying active',
				from: 'active',
				event: 'clear',
				to: 'active',
			},
			arrange: (context, state) => {
				assertEmitterState(context, state)
				context.emitter.on('primary', context.targetHandler)
				context.emitter.once('secondary', context.siblingHandler)
			},
			act: (context) => {
				context.emitter.clear('primary')
			},
			assert: (context, state) => {
				assertEmitterState(context, state)
				if (context.emitter.count('primary') !== 0 || context.emitter.count('secondary') !== 1) {
					throw new Error('Expected clear(event) to drop only the named event')
				}
			},
		},
		{
			transition: {
				name: 'active transitions to destroyed on destroy',
				from: 'active',
				event: 'destroy',
				to: 'destroyed',
			},
			arrange: (context, state) => {
				assertEmitterState(context, state)
				context.emitter.on('primary', context.targetHandler)
			},
			act: (context) => {
				context.emitter.destroy()
			},
			assert: (context, state) => {
				assertEmitterState(context, state)
				if (context.emitter.count() !== 0) {
					throw new Error('Expected destroy to clear every listener')
				}
			},
		},
		{
			transition: {
				name: 'destroyed ignores on',
				from: 'destroyed',
				event: 'on',
				to: 'destroyed',
			},
			arrange: (context) => {
				context.emitter.destroy()
				assertEmitterState(context, 'destroyed')
			},
			act: (context) => {
				context.emitter.on('primary', context.targetHandler)
				context.emitter.emit('primary', 50)
			},
			assert: (context, state) => {
				assertEmitterState(context, state)
				if (context.emitter.count() !== 0 || context.target.count !== 0) {
					throw new Error('Expected destroyed emitter to ignore on')
				}
			},
		},
		{
			transition: {
				name: 'destroyed ignores once',
				from: 'destroyed',
				event: 'once',
				to: 'destroyed',
			},
			arrange: (context) => {
				context.emitter.destroy()
				assertEmitterState(context, 'destroyed')
			},
			act: (context) => {
				context.emitter.once('primary', context.targetHandler)
				context.emitter.emit('primary', 60)
			},
			assert: (context, state) => {
				assertEmitterState(context, state)
				if (context.emitter.count() !== 0 || context.target.count !== 0) {
					throw new Error('Expected destroyed emitter to ignore once')
				}
			},
		},
		{
			transition: {
				name: 'destroyed ignores off',
				from: 'destroyed',
				event: 'off',
				to: 'destroyed',
			},
			arrange: (context) => {
				context.emitter.on('primary', context.targetHandler)
				context.emitter.destroy()
				assertEmitterState(context, 'destroyed')
			},
			act: (context) => {
				context.emitter.off('primary', context.targetHandler)
			},
			assert: (context, state) => {
				assertEmitterState(context, state)
				if (context.emitter.count() !== 0) {
					throw new Error('Expected destroyed emitter to remain empty after off')
				}
			},
		},
		{
			transition: {
				name: 'destroyed ignores emit',
				from: 'destroyed',
				event: 'emit',
				to: 'destroyed',
			},
			arrange: (context) => {
				context.emitter.on('primary', context.targetHandler)
				context.emitter.destroy()
				assertEmitterState(context, 'destroyed')
			},
			act: (context) => {
				context.emitter.emit('primary', 70)
			},
			assert: (context, state) => {
				assertEmitterState(context, state)
				if (context.target.count !== 0) {
					throw new Error('Expected destroyed emitter to ignore emit')
				}
			},
		},
		{
			transition: {
				name: 'destroyed ignores clear',
				from: 'destroyed',
				event: 'clear',
				to: 'destroyed',
			},
			arrange: (context) => {
				context.emitter.destroy()
				assertEmitterState(context, 'destroyed')
			},
			act: (context) => {
				context.emitter.clear()
			},
			assert: (context, state) => {
				assertEmitterState(context, state)
				if (context.emitter.count() !== 0) {
					throw new Error('Expected destroyed emitter to remain empty after clear')
				}
			},
		},
		{
			transition: {
				name: 'destroyed remains destroyed on repeat destroy',
				from: 'destroyed',
				event: 'destroy',
				to: 'destroyed',
			},
			arrange: (context) => {
				context.emitter.destroy()
				assertEmitterState(context, 'destroyed')
			},
			act: (context) => {
				context.emitter.destroy()
			},
			assert: (context, state) => {
				assertEmitterState(context, state)
				if (context.emitter.count() !== 0) {
					throw new Error('Expected repeat destroy to be idempotent')
				}
			},
		},
		{
			transition: {
				name: 'active defers listener added mid-emit until next emit',
				from: 'active',
				event: 'emit',
				to: 'active',
			},
			arrange: (context, state) => {
				assertEmitterState(context, state)
				context.emitter.once('primary', () => {
					context.emitter.on('primary', context.targetHandler)
				})
			},
			act: (context) => {
				context.emitter.emit('primary', 80)
			},
			assert: (context, state) => {
				assertEmitterState(context, state)
				if (context.target.count !== 0) {
					throw new Error('Expected mid-emit registration to be deferred past current snapshot')
				}
				context.emitter.emit('primary', 81)
				if (context.target.calls.length !== 1) {
					throw new Error('Expected deferred listener to fire on next emit')
				}
			},
		},
		{
			transition: {
				name: 'active finishes snapshotted sibling when destroyed mid-emit',
				from: 'active',
				event: 'emit',
				to: 'destroyed',
			},
			arrange: (context, state) => {
				assertEmitterState(context, state)
				context.emitter.on('primary', () => {
					context.emitter.destroy()
				})
				context.emitter.on('primary', context.targetHandler)
			},
			act: (context) => {
				context.emitter.emit('primary', 90)
				context.emitter.emit('primary', 91)
			},
			assert: (context, state) => {
				assertEmitterState(context, state)
				if (context.target.calls.length !== 1 || context.emitter.count() !== 0) {
					throw new Error('Expected mid-emit destroy to finish snapshot and ignore later emits')
				}
			},
		},
	]
}
