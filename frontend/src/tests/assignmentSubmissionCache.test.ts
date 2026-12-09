/**
 * Every assignment on a lesson renders in its own same-origin iframe, and
 * frappe-ui caches each document resource in IndexedDB under [doctype, name],
 * a key fixed when the resource is created. Assignment.vue used to create one
 * resource named 'new' for an unsaved submission and rename it to the saved
 * one after insert, so the learner's answer was cached under the 'new' key and
 * every other empty assignment on the lesson read it back as its own. These
 * pin that 'new' never gets a document resource and a saved submission gets
 * one under its real name.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

vi.stubGlobal('__', (text: string) => text)

const docResources: { name: string; reload: ReturnType<typeof vi.fn> }[] = []
// The names resources were created with: frappe-ui's cache key is fixed then,
// so a later rename doesn't change where the document is stored.
const createdWith: string[] = []
const callMock = vi.fn()
const routerPush = vi.fn()

vi.mock('frappe-ui', async () => {
	const { reactive } = await import('vue')
	const passthrough = (name: string) => ({
		name,
		template: `<div><slot name="prefix" /><slot /><slot name="suffix" /></div>`,
	})
	return {
		createResource: (config: any) =>
			reactive({ data: null, _config: config, reload: vi.fn(), fetch: vi.fn() }),
		createDocumentResource: (options: any) => {
			const resource: any = reactive({
				name: options.name,
				doc: null,
				reload: vi.fn(),
				setValue: { submit: vi.fn() },
			})
			docResources.push(resource)
			createdWith.push(options.name)
			return resource
		},
		call: (...args: any[]) => callMock(...args),
		toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
		Badge: passthrough('Badge'),
		Button: passthrough('Button'),
		FileUploader: passthrough('FileUploader'),
		FormControl: passthrough('FormControl'),
	}
})

vi.mock('vue-router', () => ({
	useRouter: () => ({
		push: routerPush,
		currentRoute: { value: { name: 'AssignmentSubmission', query: {} } },
	}),
}))
vi.mock('@/composables/useKeyboardShortcuts', () => ({
	useKeyboardShortcuts: vi.fn(),
	saveShortcut: vi.fn(),
}))
vi.mock('@/utils', () => ({ validateFile: vi.fn() }))
vi.mock('@/components/RichTextEditor.vue', () => ({
	default: { name: 'RichTextEditor', template: '<div />' },
}))
vi.mock('@/components/ShortcutTooltip.vue', () => ({
	default: { name: 'ShortcutTooltip', template: '<div><slot /></div>' },
}))

import Assignment from '@/components/Assignment.vue'

const mountAssignment = (submissionName: string) =>
	mount(Assignment, {
		props: { assignmentID: 'ASG-1', submissionName },
		global: {
			provide: { $user: { data: { name: 'student@example.com' } } },
			directives: { 'safe-html': {} },
		},
	})

describe('Assignment submission resource', () => {
	beforeEach(() => {
		docResources.length = 0
		createdWith.length = 0
		callMock.mockReset()
		routerPush.mockReset()
	})
	afterEach(() => vi.clearAllMocks())

	it('creates no document resource for an unsaved submission', () => {
		const wrapper = mountAssignment('new')
		expect(docResources).toHaveLength(0)
		wrapper.unmount()
	})

	it('loads an existing submission under its own name', () => {
		const wrapper = mountAssignment('ASG-SUB-9')
		expect(createdWith).toEqual(['ASG-SUB-9'])
		wrapper.unmount()
	})

	it('gives a fresh submission its own resource, never one named new', async () => {
		callMock.mockImplementation((method: string) =>
			method === 'frappe.client.insert'
				? Promise.resolve({ name: 'ASG-SUB-10' })
				: Promise.resolve(null)
		)
		const wrapper = mountAssignment('new')
		const vm = wrapper.vm as any
		// A text assignment: the answer box, not the uploader.
		vm.$.setupState.answer = '<p>Im done</p>'

		vm.$.setupState.submitAssignment()
		await flushPromises()

		expect(createdWith).toEqual(['ASG-SUB-10'])
		expect(docResources[0].reload).toHaveBeenCalled()
		wrapper.unmount()
	})
})
