import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "Privacy Policy | NGABO (MMA)" }, { name: "description", content: "Privacy information for NGABO (MMA) Network & Ministries website and member services." }] }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return <main className="mx-auto max-w-3xl px-5 py-12 md:py-16">
    <Link to="/" className="text-sm text-primary hover:underline">← NGABO home</Link>
    <h1 className="mt-6 text-3xl font-bold">Privacy Policy</h1>
    <p className="mt-2 text-sm text-muted-foreground">Last updated: December 1, 2026</p>
    <div className="mt-8 space-y-6 text-base leading-7">
      <section><h2 className="text-xl font-semibold">1. Introduction</h2><p>NGABO (MMA) Network & Ministries (“NGABO”, “we”, “us”) respects your privacy. This policy explains information we may collect through our website and member services, how we use it, and choices available to you.</p></section>
      <section><h2 className="text-xl font-semibold">2. Information we collect</h2><p>Depending on how you use the services, information may include contact and account details such as name, email address, telephone number, country and account credentials; information you provide in profiles, forms, communications or submitted content; and technical information such as device, browser, log, security and usage information.</p><p>When you choose Google sign-in, we receive information made available through the Google sign-in flow, which may include your name, email address and profile image, subject to the permissions you approve.</p></section>
      <section><h2 className="text-xl font-semibold">3. How we use information</h2><p>We use information to create and maintain accounts, authenticate users, administer membership and approvals, deliver services and communications, respond to enquiries, protect the site from abuse, maintain security, and improve our services.</p></section>
      <section><h2 className="text-xl font-semibold">4. Google user data</h2><p>Information obtained through Google sign-in is used only for account authentication and the related account functions described in this policy. We do not sell Google user data or use it for advertising. We do not transfer Google user data to third parties except as necessary to provide the service, comply with law, or protect users and our services. Google user data is not used for purposes unrelated to the sign-in and account functions or to determine creditworthiness.</p></section>
      <section><h2 className="text-xl font-semibold">5. Service providers and sharing</h2><p>We may use service providers for website hosting, database and account services, security and anti-abuse checks. Information may be processed by these providers to operate the service on our behalf. We may also disclose information when legally required or necessary to protect rights, safety or security. We do not sell personal information.</p></section>
      <section><h2 className="text-xl font-semibold">6. Retention and security</h2><p>We retain information as needed to provide the services, fulfil legitimate operational needs, resolve disputes and comply with legal obligations. We use reasonable safeguards, but no system can be guaranteed completely secure.</p></section>
      <section><h2 className="text-xl font-semibold">7. Your choices and rights</h2><p>You may contact us to request access, correction or deletion of personal information, subject to applicable law and operational requirements. You can revoke Google account access through your Google Account permissions. You may also stop using the website or member services.</p></section>
      <section><h2 className="text-xl font-semibold">8. Children</h2><p>Our services are not directed to children under 13, and we do not knowingly collect personal information from children under 13 without appropriate legal basis or consent where required.</p></section>
      <section><h2 className="text-xl font-semibold">9. Policy updates</h2><p>We may update this policy. Changes will be posted on this page with a revised date.</p></section>
      <section><h2 className="text-xl font-semibold">10. Contact</h2><p>Privacy questions or requests: <a className="text-primary underline" href="mailto:apostlengabo@gmail.com">apostlengabo@gmail.com</a>.</p></section>
    </div>
    <p className="mt-10 text-sm text-muted-foreground"><Link to="/terms" className="text-primary underline">Terms of Service</Link></p>
  </main>;
}
