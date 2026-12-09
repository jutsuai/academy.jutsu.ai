<template>
	<div class="flex flex-col h-full">
		<div class="border-b px-5 py-5">
			<div
				v-if="!hideHeader"
				class="text-lg-semibold text-ink-gray-9 leading-snug"
			>
				{{ courseTitle }}
			</div>
			<div
				class="flex items-center gap-2 text-sm text-ink-gray-7"
				:class="{ 'mt-4': !hideHeader }"
			>
				<Cloud class="size-4 stroke-1.5" />
				<span>{{ __('Completed') }} {{ displayedProgress }}%</span>
			</div>
			<div
				class="h-1 w-full rounded-full bg-surface-gray-2 overflow-hidden mt-2"
			>
				<div
					class="h-full bg-surface-green-3 transition-all"
					:style="{ width: `${displayedProgress}%` }"
				/>
			</div>
		</div>

		<ul class="flex-1 overflow-y-auto px-2 py-3 list-none">
			<li v-for="chapter in outline.data || []" :key="chapter.name">
				<div>
					<button
						type="button"
						class="w-full flex items-center justify-between rounded px-3 py-2 hover:bg-surface-gray-2 text-start"
						:aria-expanded="isChapterOpen(chapter)"
						:aria-controls="panelId(chapter)"
						@click="toggleChapter(chapter)"
					>
						<div
							class="flex items-center gap-2 text-base-medium leading-5 text-ink-gray-9 min-w-0"
						>
							<ChevronDown
								class="size-4 stroke-1.5 shrink-0 transition-transform"
								:class="{ '-rotate-90': !isChapterOpen(chapter) }"
							/>
							<span class="truncate">{{ chapter.title }}</span>
						</div>
						<span
							v-if="chapter.lessons?.length"
							class="text-sm text-ink-gray-5 shrink-0"
						>
							{{ chapter.lessons.length }}
						</span>
					</button>
					<div v-show="isChapterOpen(chapter)" :id="panelId(chapter)">
						<ul class="list-none">
							<li v-for="lesson in chapter.lessons || []" :key="lesson.name">
								<component
									:is="
										lesson.locked
											? 'div'
											: inlineSelect
											? 'button'
											: 'router-link'
									"
									:type="!lesson.locked && inlineSelect ? 'button' : undefined"
									:to="
										lesson.locked || inlineSelect
											? undefined
											: {
													name: 'Lesson',
													params: {
														courseName,
														chapterNumber: lesson.number.split('-')[0],
														lessonNumber: lesson.number.split('-')[1],
													},
													query: studentViewQuery,
											  }
									"
									class="flex w-full items-center gap-3 rounded ps-9 pe-3 py-2 text-start text-sm leading-5 text-ink-gray-8 hover:bg-surface-gray-2"
									:class="[
										lesson.locked
											? 'cursor-not-allowed opacity-60'
											: inlineSelect
											? 'cursor-pointer'
											: '',
										isActive(lesson.number)
											? 'bg-surface-gray-2 text-ink-gray-9'
											: '',
									]"
									@click="onLessonClick(lesson)"
								>
									<component
										:is="iconFor(lesson.icon)"
										class="size-4 stroke-1.5 shrink-0 text-ink-gray-7"
									/>
									<span class="truncate flex-1">{{ lesson.title }}</span>
									<template v-if="lesson.locked">
										<LockKeyhole
											class="size-4 stroke-1.5 shrink-0 text-ink-gray-4"
											aria-hidden="true"
										/>
										<span class="sr-only">{{ __('Locked') }}</span>
									</template>
									<CircleCheck
										v-else-if="lesson.is_complete"
										class="size-4 stroke-1.5 shrink-0 text-green-700 fill-none"
									/>
									<Circle
										v-else
										class="size-4 stroke-1.5 shrink-0 text-ink-gray-4"
									/>
								</component>
							</li>
						</ul>
					</div>
				</div>
			</li>
		</ul>
	</div>
</template>

<script setup>
import { computed, reactive, watch, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { createResource } from 'frappe-ui'
import {
	ChevronDown,
	Circle,
	CircleCheck,
	Cloud,
	FileText,
	HelpCircle,
	LockKeyhole,
	MonitorPlay,
	NotebookPen,
	SquareCode,
} from 'lucide-vue-next'

const props = defineProps({
	courseName: { type: String, required: true },
	courseTitle: { type: String, default: '' },
	progress: { type: Number, default: 0 },
	selectedLessonNumber: { type: String, default: '' },
	completedLesson: { type: String, default: null },
	inlineSelect: { type: Boolean, default: false },
	withProgress: { type: Boolean, default: true },
	hideHeader: { type: Boolean, default: false },
})

const emit = defineEmits(['select-lesson'])

// Keep ?studentView=1 across lesson hops, or a moderator previewing the course
// silently reverts to their own identity on the first sidebar click.
const route = useRoute()
const studentViewQuery = computed(() =>
	route.query.studentView === '1' ? { studentView: 1 } : undefined
)

const outline = createResource({
	url: 'lms.lms.utils.get_course_outline',
	cache: [
		'course_outline_student',
		props.courseName,
		props.withProgress ? 'progress' : 'no-progress',
	],
	makeParams() {
		return {
			course: props.courseName,
			progress: props.withProgress,
		}
	},
	auto: true,
})

watch(
	() => props.courseName,
	() => outline.reload()
)

// Re-runs whenever either source updates so a completion event that
// lands before outline.data finishes loading still gets applied (and a
// late-arriving outline reload doesn't wipe an already-marked lesson).
watchEffect(() => {
	const lessonName = props.completedLesson
	if (!lessonName || !outline.data) return
	for (const chapter of outline.data) {
		const found = chapter.lessons?.find((l) => l.name === lessonName)
		if (found) {
			found.is_complete = true
			return
		}
	}
})

const displayedProgress = computed(() => Math.ceil(props.progress || 0))

function iconFor(icon) {
	switch (icon) {
		case 'icon-youtube':
			return MonitorPlay
		case 'icon-quiz':
			return HelpCircle
		case 'icon-assignment':
			return NotebookPen
		case 'icon-code':
			return SquareCode
		case 'icon-lock':
			return LockKeyhole
		default:
			return FileText
	}
}

function isActive(number) {
	return props.selectedLessonNumber === number
}

function onLessonClick(lesson) {
	if (lesson.locked) return
	emit('select-lesson', {
		chapterNumber: lesson.number.split('-')[0],
		lessonNumber: lesson.number.split('-')[1],
	})
}

// Which chapters are expanded, by name. Headless UI's Disclosure only read
// `defaultOpen` when it mounted, and this sidebar stays mounted while the
// learner moves lesson to lesson, so walking from the last lesson of one week
// into the next left the new week collapsed. Owning the state lets the
// chapter holding the current lesson open whenever the lesson changes.
const openChapters = reactive(new Set())
let currentChapter = null

const isChapterOpen = (chapter) => openChapters.has(chapter.name)

function toggleChapter(chapter) {
	if (openChapters.has(chapter.name)) openChapters.delete(chapter.name)
	else openChapters.add(chapter.name)
}

const panelId = (chapter) => `lesson-sidebar-chapter-${chapter.name}`

function chapterForLesson(number) {
	return (outline.data || []).find((chapter) =>
		chapter.lessons?.some((l) => l.number === number)
	)
}

// Open the current lesson's chapter on load and whenever the lesson moves to
// another chapter, folding away the one the learner just left. A chapter they
// opened or closed by hand stays that way while they stay in the same one, and
// an outline reload (every progress save triggers one) changes nothing.
watch(
	[() => props.selectedLessonNumber, () => outline.data],
	() => {
		if (!outline.data?.length) return
		const chapter = props.selectedLessonNumber
			? chapterForLesson(props.selectedLessonNumber)
			: outline.data.find((c) => c.idx === 1)
		if (!chapter || chapter.name === currentChapter) return
		if (currentChapter) openChapters.delete(currentChapter)
		openChapters.add(chapter.name)
		currentChapter = chapter.name
	},
	{ immediate: true }
)
</script>
