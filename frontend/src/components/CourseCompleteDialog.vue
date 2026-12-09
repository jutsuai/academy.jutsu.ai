<template>
	<Dialog v-model:open="open" size="md">
		<template #title>
			<div class="flex flex-col items-center text-center gap-3 pt-2">
				<div
					class="flex size-14 items-center justify-center rounded-full bg-surface-green-2"
				>
					<span
						class="lucide-trophy size-7 text-green-700"
						aria-hidden="true"
					/>
				</div>
				<h2 class="text-2xl-semibold text-ink-gray-9">
					{{ __('Course complete!') }}
				</h2>
			</div>
		</template>
		<template #default>
			<div class="flex flex-col items-center text-center gap-5">
				<p class="text-p-base text-ink-gray-7">
					{{ __("You've finished every lesson in") }}
					<span class="font-medium text-ink-gray-9">{{
						courseTitle || __('this course')
					}}</span
					>. {{ __('Well done.') }}
				</p>

				<div
					v-if="certificateState !== 'none'"
					class="w-full rounded-md border border-outline-gray-2 bg-surface-gray-1 p-4 text-start"
					data-testid="certificate-panel"
				>
					<div class="flex items-start gap-3">
						<span
							class="lucide-award size-5 shrink-0 text-ink-gray-7 mt-0.5"
							aria-hidden="true"
						/>
						<div class="min-w-0 flex-1 space-y-1">
							<div class="text-base-medium text-ink-gray-9">
								{{
									certificateState === 'issued'
										? __('Your certificate is ready')
										: __('Claim your certificate')
								}}
							</div>
							<p class="text-p-sm text-ink-gray-6">
								{{
									certificateState === 'issued'
										? __(
												'It has its own public page you can share, for example on LinkedIn.'
										  )
										: certificateState === 'paid'
										? __('A certificate is available for this course.')
										: __('You earned a certificate of completion for this course.')
								}}
							</p>
						</div>
					</div>
					<div class="mt-3 flex flex-wrap gap-2">
						<template v-if="certificateState === 'issued'">
							<a
								:href="safeUrl(verifyUrl)"
								v-external
								data-testid="view-certificate"
							>
								<Button variant="solid">
									<template #prefix>
										<span class="lucide-external-link size-4" />
									</template>
									{{ __('View certificate') }}
								</Button>
							</a>
							<Button @click="downloadCertificate">
								<template #prefix>
									<span class="lucide-download size-4" />
								</template>
								{{ __('Download PDF') }}
							</Button>
						</template>
						<Button
							v-else-if="certificateState === 'claimable'"
							variant="solid"
							:loading="claiming"
							data-testid="claim-certificate"
							@click="claimCertificate"
						>
							<template #prefix>
								<span class="lucide-graduation-cap size-4" />
							</template>
							{{ __('Get your certificate') }}
						</Button>
						<router-link
							v-else-if="certificateState === 'paid'"
							:to="paidCertificateRoute"
						>
							<Button variant="solid">
								<template #prefix>
									<span class="lucide-graduation-cap size-4" />
								</template>
								{{ __('Get Certified') }}
							</Button>
						</router-link>
					</div>
				</div>
			</div>
		</template>
		<template #actions>
			<div class="flex flex-col-reverse sm:flex-row sm:justify-center gap-2">
				<router-link :to="{ name: 'Courses' }">
					<Button class="w-full" @click="open = false">
						{{ __('Explore courses') }}
					</Button>
				</router-link>
				<router-link :to="{ name: 'CourseDetail', params: { courseName } }">
					<Button class="w-full" @click="open = false">
						{{ __('Back to course') }}
					</Button>
				</router-link>
			</div>
		</template>
	</Dialog>
</template>

<script setup>
import { Button, call, createResource, Dialog, toast } from 'frappe-ui'
import { computed, ref, watch } from 'vue'
import { openExternal } from '@/utils/openExternal'
import { safeUrl } from '@/utils/safeUrl'

// What a learner sees the moment a course reaches 100%. Before this, finishing
// the last lesson only swapped Next for a plain "Back to Course" button, with
// nothing to say the course was done or that a certificate was waiting.

const open = defineModel('open', { type: Boolean, default: false })

const props = defineProps({
	courseName: { type: String, required: true },
	courseTitle: { type: String, default: '' },
})

const certification = createResource({
	url: 'lms.lms.api.get_certification_details',
	makeParams: () => ({ course: props.courseName }),
})

const course = createResource({
	url: 'lms.lms.utils.get_course_details',
	makeParams: () => ({ course: props.courseName }),
})

// Fetch only once the dialog is wanted; most lesson views never open it.
watch(
	open,
	(isOpen) => {
		if (!isOpen) return
		if (!certification.data && !certification.loading) certification.fetch()
		if (!course.data && !course.loading) course.fetch()
	},
	{ immediate: true }
)

const issued = ref(null)
const certificate = computed(
	() => issued.value || certification.data?.certificate || null
)

const certificateState = computed(() => {
	if (certificate.value) return 'issued'
	if (certification.data?.paid_certificate) return 'paid'
	if (course.data?.enable_certification) return 'claimable'
	return 'none'
})

const paidCertificateRoute = computed(() =>
	certification.data?.membership?.purchased_certificate
		? { name: 'CourseCertification', params: { courseName: props.courseName } }
		: { name: 'Billing', params: { type: 'certificate', name: props.courseName } }
)

// The public page the certificate's QR code points at: it needs no login, so
// it is the one to share.
const verifyUrl = computed(() =>
	certificate.value
		? `/verify/${encodeURIComponent(certificate.value.name)}`
		: undefined
)

const claiming = ref(false)
const claimCertificate = () => {
	claiming.value = true
	call('lms.lms.doctype.lms_certificate.lms_certificate.create_certificate', {
		course: props.courseName,
	})
		.then((data) => {
			issued.value = { name: data.name, template: data.template }
			toast.success(__('Certificate issued'))
		})
		.catch((err) => {
			toast.error(err?.messages?.[0] || __('Could not issue the certificate'))
		})
		.finally(() => {
			claiming.value = false
		})
}

const downloadCertificate = () => {
	const cert = certificate.value
	if (!cert) return
	openExternal(
		`/api/method/frappe.utils.print_format.download_pdf?doctype=LMS+Certificate&name=${encodeURIComponent(
			cert.name
		)}&format=${encodeURIComponent(cert.template)}`
	)
}
</script>
