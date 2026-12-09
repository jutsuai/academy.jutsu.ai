import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	announceLessonProgress,
	onLessonProgressAnnounced,
} from '@/utils/lessonProgressSignal'

// An assignment inside a lesson runs in a same-origin iframe, while the lesson
// page that shows Next listens on the parent window. These pin that the
// announcement crosses that boundary, so a submission unlocks Next without a
// manual refresh.
describe('announceLessonProgress', () => {
	const detail = { course: 'c1', lesson: 'L1', progress: 40, completed: true }
	let frame: HTMLIFrameElement | null = null
	const originalParent = Object.getOwnPropertyDescriptor(window, 'parent')

	afterEach(() => {
		if (originalParent) Object.defineProperty(window, 'parent', originalParent)
		frame?.remove()
		frame = null
	})

	it('reaches a listener on its own window', () => {
		const handler = vi.fn()
		const stop = onLessonProgressAnnounced(handler)
		announceLessonProgress(detail)
		stop()
		expect(handler).toHaveBeenCalledWith(detail)
	})

	it('also reaches the embedding page when it runs in a same-origin iframe', () => {
		frame = document.createElement('iframe')
		document.body.append(frame)
		const parentWindow = frame.contentWindow as Window
		Object.defineProperty(window, 'parent', {
			configurable: true,
			value: parentWindow,
		})
		const handler = vi.fn()
		parentWindow.addEventListener('lms:lesson-progress', (event) =>
			handler((event as CustomEvent).detail)
		)

		announceLessonProgress(detail)

		expect(handler).toHaveBeenCalledTimes(1)
		expect(handler).toHaveBeenCalledWith(detail)
	})

	it('skips a cross-origin parent instead of throwing', () => {
		const crossOrigin = {
			get location(): Location {
				throw new DOMException('Blocked', 'SecurityError')
			},
			dispatchEvent: vi.fn(),
		}
		Object.defineProperty(window, 'parent', {
			configurable: true,
			value: crossOrigin,
		})
		const handler = vi.fn()
		const stop = onLessonProgressAnnounced(handler)

		expect(() => announceLessonProgress(detail)).not.toThrow()
		stop()
		expect(handler).toHaveBeenCalledTimes(1)
		expect(crossOrigin.dispatchEvent).not.toHaveBeenCalled()
	})
})
