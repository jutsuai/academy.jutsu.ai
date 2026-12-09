import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('__', (s: string) => s)

const resources = vi.hoisted(() => ({
	certification: null as any,
	course: null as any,
}))
const callMock = vi.hoisted(() => vi.fn())

vi.mock('frappe-ui', async () => {
	const { reactive } = await import('vue')
	return {
		createResource: (config: any) => {
			const resource: any = reactive({
				data: null,
				loading: false,
				fetch: vi.fn(),
				_url: config.url,
			})
			if (config.url === 'lms.lms.api.get_certification_details')
				resources.certification = resource
			else resources.course = resource
			return resource
		},
		call: (...args: any[]) => callMock(...args),
		toast: { success: vi.fn(), error: vi.fn() },
		Button: {
			name: 'Button',
			template: '<button><slot name="prefix" /><slot /></button>',
		},
		// Renders every slot while open, which is all these tests need.
		Dialog: {
			name: 'Dialog',
			props: ['open'],
			template: `<div v-if="open"><slot name="title" /><slot /><slot name="actions" /></div>`,
		},
	}
})
vi.mock('@/utils/openExternal', () => ({ openExternal: vi.fn() }))

import CourseCompleteDialog from '@/components/CourseCompleteDialog.vue'
import { vExternal } from '@/directives/external'

const mountDialog = () =>
	mount(CourseCompleteDialog, {
		props: { open: true, courseName: 'C1', courseTitle: 'Course One' },
		global: {
			mocks: { __: (s: string) => s },
			directives: { external: vExternal },
			stubs: {
				'router-link': { props: ['to'], template: '<a><slot /></a>' },
			},
		},
	})

describe('CourseCompleteDialog', () => {
	beforeEach(() => callMock.mockReset())

	it('tells the learner the course is done', () => {
		const wrapper = mountDialog()
		expect(wrapper.text()).toContain('Course complete!')
		expect(wrapper.text()).toContain('Course One')
		expect(resources.certification.fetch).toHaveBeenCalled()
		expect(resources.course.fetch).toHaveBeenCalled()
	})

	it('offers to claim a free certificate, then links its public page', async () => {
		const wrapper = mountDialog()
		resources.certification.data = { certificate: null, paid_certificate: 0 }
		resources.course.data = { enable_certification: 1 }
		await flushPromises()
		callMock.mockResolvedValue({ name: 'CERT-1', template: 'Certificate' })

		await wrapper.find('[data-testid="claim-certificate"]').trigger('click')
		await flushPromises()

		expect(callMock).toHaveBeenCalledWith(
			'lms.lms.doctype.lms_certificate.lms_certificate.create_certificate',
			{ course: 'C1' }
		)
		const link = wrapper.find('[data-testid="view-certificate"]')
		expect(link.attributes('href')).toBe('/verify/CERT-1')
	})

	it('links an already issued certificate straight away', async () => {
		const wrapper = mountDialog()
		resources.certification.data = {
			certificate: { name: 'CERT-9', template: 'Certificate' },
		}
		await flushPromises()
		expect(
			wrapper.find('[data-testid="view-certificate"]').attributes('href')
		).toBe('/verify/CERT-9')
		expect(wrapper.find('[data-testid="claim-certificate"]').exists()).toBe(
			false
		)
	})

	it('shows no certificate panel when the course has none', async () => {
		const wrapper = mountDialog()
		resources.certification.data = { certificate: null, paid_certificate: 0 }
		resources.course.data = { enable_certification: 0 }
		await flushPromises()
		expect(wrapper.find('[data-testid="certificate-panel"]').exists()).toBe(
			false
		)
	})
})
