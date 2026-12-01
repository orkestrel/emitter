import {
	appendMatrixConflict,
	collectMatrixOwed,
	dropMatrixRow,
	executeScenarios,
	renderMatrixOwed,
	replaceMatrixOutcome,
	replaceMatrixRow,
	replaceMatrixWhy,
	scanMatrix,
	scanMatrixCases,
	scanMatrixConflicts,
	scanMatrixIdle,
	scanMatrixSilent,
	scanMatrixSpoken,
	scanMatrixTransitions,
	scanMatrixUnlisted,
} from '@orkestrel/test'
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
	buildEmitterScenarios,
	collectEmitterCases,
	createEmitterScenarioContext,
	readEmitterMatrix,
} from '../../setupServer.js'

describe('emitter decision and transition matrix', () => {
	it('passes structural and static conflict checks across ruled and today', () => {
		const matrix = readEmitterMatrix()

		expect(scanMatrix(matrix)).toEqual([])
		expect(scanMatrixConflicts(matrix.rows, 'ruled')).toEqual([])
		expect(scanMatrixConflicts(matrix.rows, 'today')).toEqual([])
	})

	it('carries zero owed matrix rows', () => {
		const matrix = readEmitterMatrix()
		const owed = collectMatrixOwed([matrix])

		expect(owed).toEqual([])
		expect(renderMatrixOwed(owed)).toBe('')
	})

	it('proves state-transition completeness, determinism, terminal immutability, reachability, and sink freedom', () => {
		const matrix = readEmitterMatrix()

		expect(
			scanMatrixTransitions(matrix, {
				states: EMITTER_STATES,
				events: EMITTER_EVENTS,
				initial: ['active'],
				terminal: ['destroyed'],
				guards: EMITTER_GUARDS,
				time: 'ruled',
			}),
		).toEqual([])
		expect(
			scanMatrixTransitions(matrix, {
				states: EMITTER_STATES,
				events: EMITTER_EVENTS,
				initial: ['active'],
				terminal: ['destroyed'],
				guards: EMITTER_GUARDS,
				time: 'today',
			}),
		).toEqual([])
	})

	it('covers every declared catalog value across all condition columns', () => {
		const matrix = readEmitterMatrix()

		expect(scanMatrixUnlisted(matrix, 'from', EMITTER_STATES)).toEqual([])
		expect(scanMatrixUnlisted(matrix, 'event', EMITTER_EVENTS)).toEqual([])
		expect(scanMatrixUnlisted(matrix, 'inEmit', EMITTER_IN_EMIT)).toEqual([])
		expect(scanMatrixUnlisted(matrix, 'listener', EMITTER_LISTENERS)).toEqual([])
		expect(scanMatrixUnlisted(matrix, 'errorHook', EMITTER_ERROR_HOOKS)).toEqual([])
	})

	it('matches every real emitter observation across all 288 subjects', () => {
		const matrix = readEmitterMatrix()
		const cases = collectEmitterCases()

		expect(cases).toHaveLength(288)
		expect(scanMatrixCases(matrix, cases, 'today')).toEqual([])
		expect(scanMatrixCases(matrix, cases, 'ruled')).toEqual([])
	})

	it('answers every required outcome key for every real subject', () => {
		const matrix = readEmitterMatrix()

		expect(scanMatrixSilent(matrix, EMITTER_SUBJECTS, 'to', 'today')).toEqual([])
		expect(scanMatrixSilent(matrix, EMITTER_SUBJECTS, 'delivery', 'today')).toEqual([])
		expect(scanMatrixSilent(matrix, EMITTER_SUBJECTS, 'registration', 'today')).toEqual([])
		expect(scanMatrixSilent(matrix, EMITTER_SUBJECTS, 'errorRoute', 'today')).toEqual([])
	})

	it('reaches every active matrix row with real subjects', () => {
		const matrix = readEmitterMatrix()

		expect(scanMatrixIdle(matrix, EMITTER_SUBJECTS, 'today')).toEqual([])
		expect(scanMatrixIdle(matrix, EMITTER_SUBJECTS, 'ruled')).toEqual([])
	})

	it('grounds every domain concept in why prose with its condition column', () => {
		const matrix = readEmitterMatrix()

		expect(scanMatrixSpoken(matrix, EMITTER_SPOKEN)).toEqual([])
	})

	it('executes sequential StateScenario doors against fresh real emitters', async () => {
		await expect(
			executeScenarios(buildEmitterScenarios(), createEmitterScenarioContext),
		).resolves.toBeUndefined()
	})
})

describe('planted negative controls', () => {
	it('catches a planted pairwise conflict via scanMatrix and scanMatrixConflicts', () => {
		const matrix = readEmitterMatrix()
		const conflicted = appendMatrixConflict(matrix, 'emitter-1', 'to', 'destroyed')

		expect(scanMatrixConflicts(conflicted.rows, 'ruled').map((finding) => finding.rule)).toContain(
			'conflict',
		)
		expect(scanMatrix(conflicted).map((finding) => finding.rule)).toContain('conflict')
	})

	it('catches a planted missing transition cell via scanMatrixTransitions', () => {
		const matrix = readEmitterMatrix()
		const missing = dropMatrixRow(matrix, 'emitter-26')

		expect(
			scanMatrixTransitions(missing, {
				states: EMITTER_STATES,
				events: EMITTER_EVENTS,
				initial: ['active'],
				terminal: ['destroyed'],
				guards: EMITTER_GUARDS,
			}).length,
		).toBeGreaterThan(0)
	})

	it('catches a planted unreachable state and non-terminal sink via scanMatrixTransitions', () => {
		const matrix = readEmitterMatrix()
		const findings = scanMatrixTransitions(matrix, {
			states: [...EMITTER_STATES, 'paused'],
			events: EMITTER_EVENTS,
			initial: ['active'],
			terminal: [],
			guards: EMITTER_GUARDS,
		})

		expect(findings.some((finding) => finding.detail.includes('unreachable'))).toBe(true)
		expect(findings.some((finding) => finding.detail.includes('no outgoing exit'))).toBe(true)
	})

	it('catches a planted illegal terminal exit via scanMatrixTransitions', () => {
		const matrix = readEmitterMatrix()
		const exiting = replaceMatrixOutcome(matrix, 'emitter-25', 'to', 'active')

		expect(
			scanMatrixTransitions(exiting, {
				states: EMITTER_STATES,
				events: EMITTER_EVENTS,
				initial: ['active'],
				terminal: ['destroyed'],
				guards: EMITTER_GUARDS,
			}).some((finding) => finding.detail.includes('terminal state transitions to active')),
		).toBe(true)
	})

	it('catches an unlisted catalog value via scanMatrixUnlisted', () => {
		const matrix = readEmitterMatrix()

		expect(scanMatrixUnlisted(matrix, 'event', [...EMITTER_EVENTS, 'pause'])).toHaveLength(1)
	})

	it('catches an outcome mismatch and an uncovered subject via scanMatrixCases', () => {
		const matrix = readEmitterMatrix()
		const [first] = collectEmitterCases()
		if (first === undefined) throw new Error('Expected at least one emitter case')
		const mismatched = [{ ...first, observed: { ...first.observed, to: 'destroyed' } }]
		const uncovered = [{ ...first, subject: { ...first.subject, event: 'unknown' } }]

		expect(scanMatrixCases(matrix, mismatched, 'today').length).toBeGreaterThan(0)
		expect(scanMatrixCases(matrix, uncovered, 'today').length).toBeGreaterThan(0)
	})

	it('catches an unanswered outcome key via scanMatrixSilent', () => {
		const matrix = readEmitterMatrix()
		const silent = replaceMatrixRow(matrix, 'emitter-9', (row) => ({
			...row,
			outcomes: row.outcomes.filter((outcome) => outcome.key !== 'delivery'),
		}))

		expect(scanMatrixSilent(silent, EMITTER_SUBJECTS, 'delivery', 'today').length).toBeGreaterThan(
			0,
		)
	})

	it('catches an unreached dead row via scanMatrixIdle', () => {
		const matrix = readEmitterMatrix()
		const dead = replaceMatrixRow(matrix, 'emitter-1', (row) => ({
			...row,
			checks: [
				...row.checks.filter((check) => check.field !== 'listener'),
				{ field: 'listener', comparison: 'equals', value: 'unreachable' },
			],
		}))

		expect(scanMatrixIdle(dead, EMITTER_SUBJECTS, 'today')).toHaveLength(1)
	})

	it('catches ungrounded prose via scanMatrixSpoken', () => {
		const matrix = readEmitterMatrix()
		const ungrounded = replaceMatrixWhy(
			matrix,
			'emitter-1',
			'Registering outside emit logs no error.',
		)

		expect(scanMatrixSpoken(ungrounded, EMITTER_SPOKEN)).toHaveLength(1)
	})

	it('collects planted owed rows via collectMatrixOwed', () => {
		const matrix = readEmitterMatrix()
		const owed = collectMatrixOwed([
			replaceMatrixRow(matrix, 'emitter-2', (row) => ({
				...row,
				state: 'owed',
				unit: 'next',
				today: 'idle',
			})),
		])

		expect(owed).toEqual([{ unit: 'next', ids: ['emitter-2'] }])
		expect(renderMatrixOwed(owed)).toBe('owed next: 1 rows, emitter-2')
	})
})
