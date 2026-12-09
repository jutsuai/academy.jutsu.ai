# Copyright (c) 2021, FOSS United and Contributors
# See license.txt

import unittest
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

from lms.lms.doctype.lms_certificate.lms_certificate import LMSCertificate

SITE = "https://academy.example"


def fake_get_url(uri):
	return SITE + uri


def certificate(**overrides):
	values = {"doctype": "LMS Certificate", "name": "s9gtj78uqn", "template": "Certificate"}
	values.update(overrides)
	return SimpleNamespace(**values)


@patch("lms.lms.doctype.lms_certificate.lms_certificate.get_url", fake_get_url)
class TestCertificateEmailLinks(unittest.TestCase):
	"""The certificate email is opened on phones and other browsers, where the
	learner is usually not signed in, so its links must not need a session."""

	def test_view_link_is_the_public_verify_page(self):
		self.assertEqual(
			LMSCertificate.get_verify_url(certificate()),
			f"{SITE}/verify/s9gtj78uqn",
		)

	def test_download_link_goes_through_login_to_the_pdf(self):
		url = urlparse(LMSCertificate.get_download_url(certificate(template="Jutsu Certificate")))
		self.assertEqual(f"{url.scheme}://{url.netloc}", SITE)
		self.assertEqual(url.path, "/login")

		pdf = urlparse(parse_qs(url.query)["redirect-to"][0])
		self.assertEqual(pdf.path, "/api/method/frappe.utils.print_format.download_pdf")
		self.assertEqual(
			parse_qs(pdf.query),
			{"doctype": ["LMS Certificate"], "name": ["s9gtj78uqn"], "format": ["Jutsu Certificate"]},
		)

	def test_download_link_leaves_out_a_missing_print_format(self):
		url = urlparse(LMSCertificate.get_download_url(certificate(template=None)))
		pdf = urlparse(parse_qs(url.query)["redirect-to"][0])
		self.assertNotIn("format", parse_qs(pdf.query))
