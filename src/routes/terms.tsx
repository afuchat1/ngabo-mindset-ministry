import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: "Terms of Service | NGABO (MMA)" }, { name: "description", content: "Terms governing use of NGABO (MMA) Network & Ministries website and member services." }] }),
  component: TermsPage,
});

function TermsPage() {
  return <main className="mx-auto max-w-3xl px-5 py-12 md:py-16">
    <Link to="/" className="text-sm text-primary hover:underline">← NGABO home</Link>
    <h1 className="mt-6 text-3xl font-bold">Terms of Service</h1>
    <p className="mt-2 text-sm text-muted-foreground">Last updated: December 1, 2026</p>
    <div className="mt-8 space-y-6 text-base leading-7">
      <section><h2 className="text-xl font-semibold">1. About these terms</h2><p>These terms govern access to and use of the website, online community, resources and services provided by NGABO (MMA) Network & Ministries (“NGABO”, “we”, “us”). By accessing or using our services, you agree to these terms.</p></section>
      <section><h2 className="text-xl font-semibold">2. Accounts</h2><p>You must provide information that is accurate and keep your account credentials secure. You are responsible for activity under your account. We may require account verification or approval for access to member services.</p></section>
      <section><h2 className="text-xl font-semibold">3. Acceptable use</h2><p>Use our services lawfully and respectfully. Do not misuse the services, interfere with their operation, attempt unauthorized access, impersonate others, distribute harmful content, or infringe another person’s rights.</p></section>
      <section><h2 className="text-xl font-semibold">4. Content and intellectual property</h2><p>Website materials, branding and resources may be protected by intellectual property laws. Do not copy, distribute or commercially use materials without permission, except where law or an applicable licence permits. You remain responsible for content you submit and must have the rights to submit it.</p></section>
      <section><h2 className="text-xl font-semibold">5. Services and availability</h2><p>We may modify, suspend or discontinue features, resources or services as needed. We do not guarantee uninterrupted availability or that every resource will be suitable for a particular purpose.</p></section>
      <section><h2 className="text-xl font-semibold">6. Suspension or termination</h2><p>We may restrict or suspend access where these terms are violated, security is at risk, or required by law. You may stop using our services at any time.</p></section>
      <section><h2 className="text-xl font-semibold">7. Disclaimers and liability</h2><p>Our resources and teachings are provided for educational, ministry and informational purposes and are not a substitute for professional advice where such advice is required. To the extent permitted by law, NGABO disclaims warranties and liability for indirect or consequential loss arising from use of the services.</p></section>
      <section><h2 className="text-xl font-semibold">8. Changes to these terms</h2><p>We may update these terms. Updated terms will be published on this page with a revised date.</p></section>
      <section><h2 className="text-xl font-semibold">9. Contact</h2><p>Questions about these terms may be sent to <a className="text-primary underline" href="mailto:apostlengabo@gmail.com">apostlengabo@gmail.com</a>.</p></section>
    </div>
    <p className="mt-10 text-sm text-muted-foreground"><Link to="/privacy" className="text-primary underline">Privacy Policy</Link></p>
  </main>;
}
