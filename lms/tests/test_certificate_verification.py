# Copyright (c) 2026, FOSS United and Contributors
# See license.txt

import re
import unittest
from unittest.mock import patch

import frappe
import pyqrcode
from frappe.utils import add_days, nowdate

from lms.lms.test_helpers import BaseTestUtils
from lms.lms.utils import get_qr_code_path
from lms.www.verify_certificate import get_certificate, get_share_meta, render_certificate

STUDENT = "verify-student@example.com"


class TestCertificateQRCode(BaseTestUtils):
	def test_path_redraws_the_code_it_was_built_from(self):
		# The print format draws this path as the certificate's QR code. Merging
		# runs into rectangles is where it could go wrong, and a code that is one
		# module off simply does not scan.
		url = "https://academy.example.com/verify/0kkrcotcso"
		expected = pyqrcode.create(url, error="M").code

		qr = get_qr_code_path(url)
		self.assertEqual(qr["size"], len(expected))

		drawn = [[0] * qr["size"] for _ in range(qr["size"])]
		for x, y, width in re.findall(r"M(\d+) (\d+)h(\d+)v1h-\d+z", qr["path"]):
			for column in range(int(x), int(x) + int(width)):
				drawn[int(y)][column] = 1
		self.assertEqual(drawn, expected)


class TestCertificateVerification(BaseTestUtils):
	def setUp(self):
		super().setUp()
		self._create_user("frappe@example.com", "Frappe", "Admin", ["Moderator"])
		self.student = self._create_user(STUDENT, "Verity", "Student", ["LMS Student"])
		self.course = self._create_course(title="Verification Course")
		self._create_enrollment(STUDENT, self.course.name)
		self.certificate = self._create_certificate(self.course.name, STUDENT)

	def test_a_real_certificate_is_described(self):
		found = get_certificate(self.certificate.name)

		self.assertEqual(found.name, self.certificate.name)
		self.assertEqual(found.member_name, "Verity Student")
		self.assertEqual(found.award_title, "Verification Course")
		self.assertTrue(found.is_course)
		self.assertFalse(found.expired)

	def test_the_public_page_never_carries_the_member_email(self):
		# The page is open to anyone holding the ID, and `member` on the
		# certificate is the learner's email address.
		found = get_certificate(self.certificate.name)

		self.assertNotIn(STUDENT, [str(value) for value in found.values()])

	def test_an_unpublished_certificate_still_verifies(self):
		# `published` decides whether the PDF is public. Verification must not
		# depend on it, or every certificate issued with the default would fail.
		frappe.db.set_value("LMS Certificate", self.certificate.name, "published", 0)

		self.assertIsNotNone(get_certificate(self.certificate.name))

	def test_a_lapsed_certificate_is_reported_as_expired(self):
		frappe.db.set_value("LMS Certificate", self.certificate.name, "expiry_date", add_days(nowdate(), -1))

		self.assertTrue(get_certificate(self.certificate.name).expired)

	def test_a_certificate_valid_through_today_is_not_expired(self):
		frappe.db.set_value("LMS Certificate", self.certificate.name, "expiry_date", nowdate())

		self.assertFalse(get_certificate(self.certificate.name).expired)

	def test_the_page_draws_the_same_certificate_as_the_pdf(self):
		# Someone opening a shared link should see the certificate the learner
		# was given, not a different design. Both come from the print format.
		html, css = render_certificate(self.certificate.name)

		self.assertIn('class="cert"', html)
		self.assertIn("Verity Student", html)
		self.assertIn("Verification Course", html)
		self.assertIn(self.certificate.name, html)
		self.assertIn(".cert-sheet", css)

	def test_markup_in_a_name_is_drawn_as_text(self):
		# The page is public and the name is the learner's own input.
		frappe.db.set_value("User", STUDENT, "full_name", '<img src=x onerror="alert(1)">')

		html, _css = render_certificate(self.certificate.name)

		self.assertNotIn("<img src=x", html)
		self.assertIn("&lt;img src=x", html)

	def test_a_certificate_without_a_drawable_format_falls_back_to_the_card(self):
		frappe.db.set_value("LMS Certificate", self.certificate.name, "template", None)

		self.assertEqual(render_certificate(self.certificate.name), (None, None))

	def test_unknown_or_malformed_ids_find_nothing(self):
		for certificate_id in ("", "no-such-certificate", "x" * 500):
			with self.subTest(certificate_id=certificate_id[:20]):
				self.assertIsNone(get_certificate(certificate_id))


@patch("lms.www.verify_certificate.get_url", lambda uri: "https://academy.example" + uri)
class TestCertificateLinkPreview(unittest.TestCase):
	"""The verify page is what people paste into LinkedIn or a chat, so its
	preview should say whose certificate it is, not show a bare URL."""

	certificate = frappe._dict(
		name="s9gtj78uqn",
		member_name="Verity Student",
		award_title="Verification Course",
		issue_date="December 9, 2026",
	)

	def test_preview_names_the_learner_course_and_issuer(self):
		share = get_share_meta(self.certificate, "Jutsu Academy", "/files/logo.png")

		self.assertEqual(share.title, "Verity Student · Verification Course")
		self.assertEqual(
			share.description, "Verified certificate issued by Jutsu Academy on December 9, 2026."
		)
		self.assertEqual(share.url, "https://academy.example/verify/s9gtj78uqn")
		self.assertEqual(share.image, "https://academy.example/files/logo.png")

	def test_preview_without_a_logo_has_no_image(self):
		self.assertIsNone(get_share_meta(self.certificate, "Jutsu Academy").image)
