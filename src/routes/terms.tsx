import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service | NGABO (MMA) Network & Ministries" },
      { name: "description", content: "Terms for using the NGABO (MMA) Network & Ministries website and online member services." },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://www.ngabomma.org/terms" }],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 md:py-16">
      <Link to="/" className="text-sm text-primary hover:underline">← NGABO home</Link>
      <h1 className="mt-6 text-3xl font-bold">Terms of Service</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: December 1, 2026</p>
      <div className="mt-8 space-y-7 text-base leading-7">
        <section><h2 className="text-xl font-semibold">1. About NGABO and these terms</h2><p>These terms govern your access to and use of the website and online member services operated by NGABO (MMA) Network &amp; Ministries (“NGABO”, “we”, “us” or “our”), led by Apostle Ngabo Alex. Our work includes ministry teaching, leadership and business coaching, counselling, conferences, networking and related resources. By accessing or using the services, you agree to these terms. If you do not agree, do not use the services.</p></section>
        <section><h2 className="text-xl font-semibold">2. Eligibility and accounts</h2><p>You must provide accurate, current information when registering and update it when it changes. Keep your sign-in credentials secure and do not share access in a way that compromises your account. You are responsible for activity carried out through your account, except where unauthorised use results from circumstances for which you are not responsible under applicable law.</p><p>Registration does not necessarily grant immediate access to all member areas. We may require email verification, review or approval before enabling particular features. Do not create an account using another person’s identity or information without authority.</p></section>
        <section><h2 className="text-xl font-semibold">3. Acceptable use</h2><p>You agree to use the services lawfully and respectfully. You must not attempt unauthorised access, interfere with or disrupt the website, bypass security or human-verification controls, introduce malicious code, scrape or harvest information without permission, impersonate another person, harass others, or use the services to violate another person’s rights or applicable law.</p></section>
        <section><h2 className="text-xl font-semibold">4. Your content</h2><p>You remain responsible for information, messages, materials and other content you submit. You must have the rights and permissions needed to submit it. Do not submit unlawful, threatening, deceptive, abusive or infringing content. By submitting content, you give NGABO permission to use, host, store and display it only as reasonably necessary to operate the service, respond to you and provide the member functions for which you submitted it. You retain ownership of your content.</p></section>
        <section><h2 className="text-xl font-semibold">5. Our materials and intellectual property</h2><p>Unless otherwise stated, the website’s text, design, branding, logos, photographs, teaching materials and other resources are owned by or used with permission by NGABO and may be protected by intellectual property laws. You may view and use them for personal, non-commercial purposes. You must not reproduce, distribute, modify, publicly exploit or commercially use protected materials without prior permission, except where applicable law allows it.</p></section>
        <section><h2 className="text-xl font-semibold">6. Educational, ministry and coaching information</h2><p>Teaching, counselling, coaching, conference materials and other resources are provided for general ministry, educational and informational purposes. They are not a substitute for medical, mental-health, legal, financial or other professional advice. You are responsible for evaluating information and seeking qualified professional assistance where appropriate. Participation in a programme or event does not guarantee a particular personal, business, financial or spiritual outcome.</p></section>
        <section><h2 className="text-xl font-semibold">7. Third-party services and links</h2><p>The website may link to or rely on services operated by third parties, including authentication, hosting and messaging providers. Third-party services are governed by their own terms and policies. NGABO does not control third-party websites and is not responsible for their content, availability or practices.</p></section>
        <section><h2 className="text-xl font-semibold">8. Availability and changes</h2><p>We aim to keep the services available, but we do not guarantee uninterrupted, error-free or continuous operation. We may update, change, suspend or discontinue a feature or part of the services for operational, security, legal or other reasons. We may also update these terms; the revised version will be posted here with a new “Last updated” date.</p></section>
        <section><h2 className="text-xl font-semibold">9. Suspension and termination</h2><p>We may restrict, suspend or terminate access where we reasonably believe these terms have been breached, an account threatens the security or proper operation of the services, or action is required by law. Where reasonably practicable, we will take proportionate steps and provide notice. You may stop using the services at any time and may contact us about account closure.</p></section>
        <section><h2 className="text-xl font-semibold">10. Disclaimers and limitation of liability</h2><p>To the extent permitted by applicable law, the services are provided on an “as available” basis without warranties that cannot lawfully be excluded. NGABO is not liable for indirect, incidental, special or consequential loss arising from use of the services. Nothing in these terms excludes or limits liability that cannot be excluded or limited under applicable law, including liability for fraud or intentional misconduct where such exclusion is prohibited.</p></section>
        <section><h2 className="text-xl font-semibold">11. Privacy</h2><p>Our <Link to="/privacy" className="text-primary underline">Privacy Policy</Link> explains how we collect, use, retain and share personal information and forms part of the information governing your use of our services.</p></section>
        <section><h2 className="text-xl font-semibold">12. Governing law and contact</h2><p>These terms are subject to applicable laws. Any mandatory consumer or other legal rights that apply to you remain unaffected. If you have a question about these terms, contact NGABO (MMA) Network &amp; Ministries at <a className="text-primary underline" href="mailto:apostlengabo@gmail.com">apostlengabo@gmail.com</a>.</p></section>
      </div>
      <nav aria-label="Legal pages" className="mt-10 flex flex-wrap gap-5 border-t pt-6 text-sm">
        <Link to="/privacy" className="text-primary underline">Privacy Policy</Link>
        <Link to="/" className="text-primary underline">NGABO home</Link>
      </nav>
    </main>
  );
}
