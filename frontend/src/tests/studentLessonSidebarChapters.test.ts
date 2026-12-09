import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import StudentLessonSidebar from '@/components/StudentLessonSidebar.vue'

// The sidebar stays mounted while the learner moves lesson to lesson. Headless
// UI's Disclosure read `defaultOpen` only once, so walking from the last lesson
// of one week into the next left the new week collapsed. These pin that the
// chapter holding the current lesson opens as the lesson changes.

const outline = vi.hoisted(() => [
	{
		name: 'WEEK-1',
		title: 'Week 1',
		idx: 1,
		lessons: [
			{ name: 'L1', title: 'Lesson 1', number: '1-1', locked: 0 },
			{ name: 'L2', title: 'Lesson 2', number: '1-2', locked: 0 },
		],
	},
	{
		name: 'WEEK-2',
		title: 'Week 2',
		idx: 2,
		lessons: [{ name: 'L3', title: 'Lesson 3', number: '2-1', locked: 0 }],
	},
	{
		name: 'WEEK-3',
		title: 'Week 3',
		idx: 3,
		lessons: [{ name: 'L4', title: 'Lesson 4', number: '3-1', locked: 1 }],
	},
])

vi.mock('vue-router', () => ({
	useRoute: () => ({ params: {}, query: {} }),
	useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('frappe-ui', async () => {
	const { reactive } = await import('vue')
	return {
		createResource: () => reactive({ data: outline, reload: vi.fn() }),
	}
})

vi.stubGlobal('__', (s: string) => s)

const mountSidebar = (selectedLessonNumber: string) =>
	mount(StudentLessonSidebar, {
		props: { courseName: 'COURSE-1', selectedLessonNumber },
		global: {
			mocks: { __: (s: string) => s },
			stubs: {
				'router-link': { props: ['to'], template: '<a><slot /></a>' },
			},
		},
	})

const openWeeks = (wrapper: ReturnType<typeof mountSidebar>) =>
	wrapper
		.findAll('button[aria-expanded]')
		.filter((b) => b.attributes('aria-expanded') === 'true')
		.map((b) => b.find('span.truncate').text())

describe('StudentLessonSidebar chapter accordion', () => {
	it('opens only the chapter holding the current lesson', () => {
		const wrapper = mountSidebar('1-2')
		expect(openWeeks(wrapper)).toEqual(['Week 1'])
	})

	it('opens the next week when the lesson moves into it', async () => {
		const wrapper = mountSidebar('1-2')
		await wrapper.setProps({ selectedLessonNumber: '2-1' })
		expect(openWeeks(wrapper)).toEqual(['Week 2'])
		const panel = wrapper.find('#lesson-sidebar-chapter-WEEK-2')
		expect(panel.isVisible()).toBe(true)
	})

	it('keeps a chapter the learner opened by hand while they stay in a week', async () => {
		const wrapper = mountSidebar('1-1')
		const week3 = wrapper.findAll('button[aria-expanded]')[2]
		await week3.trigger('click')
		await wrapper.setProps({ selectedLessonNumber: '1-2' })
		await nextTick()
		expect(openWeeks(wrapper)).toEqual(['Week 1', 'Week 3'])
	})

	it('lets the learner fold the current week', async () => {
		const wrapper = mountSidebar('1-1')
		await wrapper.findAll('button[aria-expanded]')[0].trigger('click')
		expect(openWeeks(wrapper)).toEqual([])
	})
})
