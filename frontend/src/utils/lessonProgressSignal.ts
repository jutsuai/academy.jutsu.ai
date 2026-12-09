// How a quiz or an assignment tells the lesson page it just saved progress.
//
// Both complete a lesson by calling mark_lesson_progress themselves, and both
// are mounted as standalone Vue apps inside EditorJS blocks, outside the lesson
// page's component tree — so there is no prop, emit or provide to carry the
// news. The page used to hear it only over the realtime socket, which is not
// reachable on every deployment (nothing proxies the socket.io port behind
// Traefik): the lesson was completed server-side, but Next stayed hidden until
// a manual refresh. A window event needs nothing but the page itself.

const LESSON_PROGRESS_EVENT = 'lms:lesson-progress'

export type LessonProgressDetail = {
	course: string
	// The member's course progress, when the server returned it.
	progress?: number
	lesson?: string
	completed?: boolean
}

export function lessonProgressDetail(
	course: string,
	result: number | Omit<LessonProgressDetail, 'course'>
): LessonProgressDetail {
	return typeof result === 'number'
		? { course, progress: result }
		: { course, ...result }
}

// The windows that should hear an announcement: this one, plus the embedding
// page when this app runs inside a same-origin iframe. An assignment in a lesson
// is exactly that (utils/assignment.js renders /assignment-submission/... in a
// frame), so dispatching on its own window alone reached nobody: the lesson page
// listens on the parent, and the learner had to refresh to see Next.
function announcementTargets(): Window[] {
	const targets: Window[] = [window]
	try {
		const parent = window.parent
		// Reading location throws for a cross-origin parent; skip that one.
		if (parent && parent !== window && parent.location.href)
			targets.push(parent)
	} catch {
		// Cross-origin embedder: it isn't the lesson page, nothing to tell it.
	}
	return targets
}

export function announceLessonProgress(detail: LessonProgressDetail): void {
	for (const target of announcementTargets()) {
		// Build the event in the target's own realm so its listeners receive
		// an ordinary CustomEvent of their window.
		const EventCtor =
			(target as Window & typeof globalThis).CustomEvent || CustomEvent
		target.dispatchEvent(new EventCtor(LESSON_PROGRESS_EVENT, { detail }))
	}
}

/** Subscribes to announcements; returns the function that unsubscribes. */
export function onLessonProgressAnnounced(
	handler: (detail: LessonProgressDetail) => void
): () => void {
	const listener = (event: Event) =>
		handler((event as CustomEvent<LessonProgressDetail>).detail)
	window.addEventListener(LESSON_PROGRESS_EVENT, listener)
	return () => window.removeEventListener(LESSON_PROGRESS_EVENT, listener)
}
