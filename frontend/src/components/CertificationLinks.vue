<template>
	<Button
		v-if="certification.data && certification.data.certificate"
		@click="downloadCertificate"
		:size="size"
	>
		<template #prefix>
			<span class="lucide-graduation-cap size-4" />
		</template>
		{{ __('View Certificate') }}
	</Button>
	<div
		v-else-if="
			certification.data &&
			certification.data.membership &&
			certification.data.paid_certificate &&
			user.data?.is_student
		"
	>
		<router-link
			v-if="!certification.data.membership.purchased_certificate"
			:to="{
				name: 'Billing',
				params: {
					type: 'certificate',
					name: courseName,
				},
			}"
		>
			<Button class="w-full" :size="size">
				<template #prefix>
					<span class="lucide-graduation-cap size-4" />
				</template>
				{{ __('Get Certified') }}
			</Button>
		</router-link>
		<router-link
			v-else-if="!certification.data.membership.certificate"
			:to="{
				name: 'CourseCertification',
				params: {
					courseName: courseName,
				},
			}"
		>
			<Button class="w-full" :size="size">
				<template #prefix>
					<span class="lucide-graduation-cap size-4" />
				</template>
				{{ __('Get Certified') }}
			</Button>
		</router-link>
	</div>
	<Button
		v-else-if="
			canClaim &&
			certification.data &&
			!certification.data.certificate &&
			!certification.data.paid_certificate
		"
		variant="solid"
		:size="size"
		:loading="claiming"
		data-testid="claim-certificate"
		@click="claimCertificate"
	>
		<template #prefix>
			<span class="lucide-graduation-cap size-4" />
		</template>
		{{ __('Get Certificate') }}
	</Button>
</template>
<script setup lang="ts">
import { Button, call, createResource, toast } from 'frappe-ui'
import { inject, ref } from 'vue'
import type { CertificationInfo, Resource, SessionUser } from '@/types'
import { openExternal } from '@/utils/openExternal'

const user = inject<SessionUser>('$user')!

const props = withDefaults(
	defineProps<{
		courseName: string
		// Show "Get Certificate" for a free certificate the learner has earned
		// but not claimed. One component decides between Get and View, so the
		// two never show side by side once the certificate exists.
		canClaim?: boolean
		// Match the buttons beside it: md on the course card, sm in the lesson header.
		size?: 'sm' | 'md'
	}>(),
	{ canClaim: false, size: 'sm' }
)

const certification = createResource({
	url: 'lms.lms.api.get_certification_details',
	makeParams() {
		return {
			course: props.courseName,
		}
	},
	auto: user.data ? true : false,
}) as Resource<CertificationInfo | null>

const openCertificatePdf = (cert: { name: string; template: string }) =>
	openExternal(
		`/api/method/frappe.utils.print_format.download_pdf?doctype=LMS+Certificate&name=${
			cert.name
		}&format=${encodeURIComponent(cert.template)}`
	)

const downloadCertificate = () => {
	const cert = certification.data?.certificate
	if (!cert) return
	openCertificatePdf(cert)
}

const claiming = ref(false)
const claimCertificate = async () => {
	claiming.value = true
	try {
		const cert = await call(
			'lms.lms.doctype.lms_certificate.lms_certificate.create_certificate',
			{ course: props.courseName }
		)
		if (certification.data) certification.data = { ...certification.data, certificate: cert }
		openCertificatePdf(cert)
	} catch (err: any) {
		toast.error(err?.messages?.[0] || __('Could not issue the certificate.'))
	} finally {
		claiming.value = false
	}
}
</script>
