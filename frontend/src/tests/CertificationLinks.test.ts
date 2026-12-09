import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('__', (s: string) => s)

const state = vi.hoisted(() => ({ certification: null as any }))
const callMock = vi.hoisted(() => vi.fn())
const openExternal = vi.hoisted(() => vi.fn())

vi.mock('frappe-ui', async () => {
	const { reactive } = await import('vue')
	return {
		createResource: () => {
			state.certification = reactive({ data: null, loading: false })
			return state.certification
		},
		call: (...args: any[]) => callMock(...args),
		toast: { success: vi.fn(), error: vi.fn() },
		Button: {
			name: 'Button',
			props: ['size', 'variant', 'loading'],
			template: '<button :data-size="size"><slot name="prefix" /><slot /></button>',
		},
	}
})
vi.mock('@/utils/openExternal', () => ({ openExternal }))

import CertificationLinks from '@/components/CertificationLinks.vue'

const mountLinks = (props: Record<string, unknown> = {}) =>
	mount(CertificationLinks, {
		props: { courseName: 'C1', ...props },
		global: {
			mocks: { __: (s: string) => s },
			provide: { $user: { data: { name: 'learner@example.com', is_student: 1 } } },
			stubs: { 'router-link': { template: '<a><slot /></a>' } },
		},
	})

const buttons = (wrapper: ReturnType<typeof mountLinks>) =>
	wrapper.findAll('button').map((b) => b.text())

describe('CertificationLinks', () => {
	beforeEach(() => {
		callMock.mockReset()
		openExternal.mockReset()
	})

	it('shows only View Certificate once the certificate exists', async () => {
		const wrapper = mountLinks({ canClaim: true })
		state.certification.data = {
			certificate: { name: 'CERT-1', template: 'Certificate' },
			paid_certificate: 0,
		}
		await flushPromises()

		expect(buttons(wrapper)).toEqual(['View Certificate'])
	})

	it('offers Get Certificate for an earned, unclaimed free certificate', async () => {
		const wrapper = mountLinks({ canClaim: true })
		state.certification.data = { certificate: null, paid_certificate: 0 }
		await flushPromises()

		expect(buttons(wrapper)).toEqual(['Get Certificate'])
	})

	it('offers nothing to claim where the parent has not allowed it', async () => {
		const wrapper = mountLinks()
		state.certification.data = { certificate: null, paid_certificate: 0 }
		await flushPromises()

		expect(buttons(wrapper)).toEqual([])
	})

	it('turns into View Certificate after claiming, and opens the PDF', async () => {
		const wrapper = mountLinks({ canClaim: true })
		state.certification.data = { certificate: null, paid_certificate: 0 }
		await flushPromises()
		callMock.mockResolvedValue({ name: 'CERT-9', template: 'Certificate' })

		await wrapper.find('[data-testid="claim-certificate"]').trigger('click')
		await flushPromises()

		expect(callMock).toHaveBeenCalledWith(
			'lms.lms.doctype.lms_certificate.lms_certificate.create_certificate',
			{ course: 'C1' }
		)
		expect(openExternal).toHaveBeenCalledWith(expect.stringContaining('name=CERT-9'))
		expect(buttons(wrapper)).toEqual(['View Certificate'])
	})

	it('sizes its buttons to match the ones beside it', async () => {
		const wrapper = mountLinks({ size: 'md' })
		state.certification.data = {
			certificate: { name: 'CERT-1', template: 'Certificate' },
			paid_certificate: 0,
		}
		await flushPromises()

		expect(wrapper.find('button').attributes('data-size')).toBe('md')
	})
})
