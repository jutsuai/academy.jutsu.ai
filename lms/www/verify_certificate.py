from urllib.parse import quote

import frappe
from frappe import _
from frappe.utils import format_date, get_url, getdate, nowdate

from lms.lms.utils import get_lms_route

no_cache = 1


def get_context(context):
	"""The page a certificate's QR code opens.

	Public on purpose. The certificate PDF itself needs a login, so someone handed a
	certificate had no way to check it; this answers the one question they have (is
	this genuine, and whose is it) from the certificate ID alone. IDs are random
	hashes, so holding one means having been shown the certificate.
	"""
	context.no_cache = 1
	context.brand_name = frappe.db.get_single_value("Website Settings", "app_name") or "Frappe Learning"
	context.favicon = (
		frappe.db.get_single_value("Website Settings", "favicon") or "/assets/lms/frontend/favicon.png"
	)
	context.home_url = get_lms_route()

	certificate_id = frappe.form_dict.get("certificate_id")
	context.certificate_id = certificate_id if isinstance(certificate_id, str) else ""
	context.certificate = get_certificate(context.certificate_id)

	if context.certificate:
		context.title = _("Certificate of {0}").format(context.certificate.member_name)
		context.share = get_share_meta(
			context.certificate,
			context.brand_name,
			frappe.db.get_single_value("Website Settings", "banner_image"),
		)
		context.certificate_html, context.certificate_css = render_certificate(context.certificate.name)
	else:
		context.title = _("Certificate not found")
		context.http_status_code = 404


def get_share_meta(certificate, brand_name: str, logo: str | None = None):
	"""What a link preview shows when this page's address is pasted into
	LinkedIn, WhatsApp, Slack or an email. Without these tags the preview is a
	bare URL. Only what the page itself shows; never the member's email."""
	if certificate.issue_date:
		description = _("Verified certificate issued by {0} on {1}.").format(
			brand_name, certificate.issue_date
		)
	else:
		description = _("Verified certificate issued by {0}.").format(brand_name)

	return frappe._dict(
		title=_("{0} · {1}").format(certificate.member_name, certificate.award_title),
		description=description,
		url=get_url(f"/verify/{quote(certificate.name)}"),
		image=get_url(logo) if logo else None,
	)


def render_certificate(certificate_id: str):
	"""The certificate drawn exactly as its PDF is, from the same print format.

	The page used to show its own summary card, so what someone opened from a
	shared link looked nothing like the PDF the learner was handed. Rendering
	the print format here keeps the two identical, whatever the format becomes.

	Returns (html, css), or (None, None) when the format cannot be drawn here;
	the page then falls back to its summary card.
	"""
	template = frappe.db.get_value("LMS Certificate", certificate_id, "template")
	print_format = (
		frappe.db.get_value(
			"Print Format",
			template,
			["html", "css", "doc_type", "custom_format", "print_format_type", "disabled"],
			as_dict=True,
		)
		if template
		else None
	)
	if (
		not print_format
		or print_format.disabled
		or print_format.doc_type != "LMS Certificate"
		or not print_format.custom_format
		or print_format.print_format_type != "Jinja"
		or not print_format.html
	):
		return None, None

	# The PDF path renders with autoescape off. This page is public, so every
	# value is escaped: a name is text, never markup. The format's own markup is
	# template source and is unaffected.
	jenv = frappe.get_jenv().overlay(autoescape=True)
	try:
		html = jenv.from_string(print_format.html).render(
			{"doc": frappe.get_doc("LMS Certificate", certificate_id)}
		)
	except Exception:
		frappe.log_error(title=f"Could not draw certificate {certificate_id} on its verify page")
		return None, None
	return html, print_format.css or ""


def get_certificate(certificate_id: str):
	# Names are 10-character hashes; anything longer is not worth a query.
	if not certificate_id or len(certificate_id) > 140:
		return None

	certificate = frappe.db.get_value(
		"LMS Certificate",
		certificate_id,
		["name", "member", "member_name", "course", "batch_title", "issue_date", "expiry_date"],
		as_dict=True,
	)
	if not certificate:
		return None

	course_title = (
		frappe.db.get_value("LMS Course", certificate.course, "title") if certificate.course else None
	)
	expired = bool(certificate.expiry_date and getdate(certificate.expiry_date) < getdate(nowdate()))

	# Only what is printed on the certificate. Never the member's email address,
	# which is what `member` holds.
	return frappe._dict(
		name=certificate.name,
		member_name=frappe.db.get_value("User", certificate.member, "full_name") or certificate.member_name,
		award_title=course_title or certificate.batch_title,
		is_course=bool(course_title),
		batch_title=certificate.batch_title if course_title else None,
		course_url=get_lms_route(f"courses/{certificate.course}") if certificate.course else None,
		issue_date=format_date(certificate.issue_date, "long") if certificate.issue_date else None,
		expiry_date=format_date(certificate.expiry_date, "long") if certificate.expiry_date else None,
		expired=expired,
	)
