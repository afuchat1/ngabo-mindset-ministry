import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy | NGABO (MMA) Network & Ministries" },
      { name: "description", content: "Read how NGABO (MMA) Network & Ministries collects, uses, stores and protects personal information on its website and member services." },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://www.ngabomma.org/privacy" }],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 md:py-16">
      <Link to="/" className="text-sm text-primary hover:underline">← NGABO home</Link>
      <h1 className="mt-6 text-3xl font-bold">Privacy Policy</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: December 1, 2026</p>
      <div className="mt-8 space-y-7 text-base leading-7">
        <section>
          <h2 className="text-xl font-semibold">1. Who we are and what this policy covers</h2>
          <p>NGABO (MMA) Network &amp; Ministries (“NGABO”, “we”, “us” or “our”) is a ministry and community network led by Apostle Ngabo Alex. We provide ministry teaching, leadership and business coaching, counselling, conferences, networking and related information through this website and our online member services.</p>
          <p>This policy explains what personal information we collect, why we use it, when it may be shared, how long we keep it and the choices available to you. It applies when you browse this website, contact us, register for an account or use member services.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">2. Information we collect</h2>
          <p><strong>Information you provide.</strong> When you register for member access, the registration form asks for your first name, last name, email address, telephone number, country, age and gender. We also process information you choose to provide in messages, enquiries, profile details, applications or other forms.</p>
          <p><strong>Account and membership information.</strong> Our member service processes account identifiers, authentication status, email verification status, membership approval status and information needed to administer your account and access to member areas.</p>
          <p><strong>Google sign-in information.</strong> If you choose “Continue with Google”, Google shares the profile information authorised in the sign-in process. This may include your name, email address and profile picture, together with an account identifier used to recognise your Google account. The information actually received depends on the permissions and configuration shown during sign-in.</p>
          <p><strong>Technical and security information.</strong> When you use the website or account service, our hosting, authentication and security providers may process technical information such as IP address, browser and device characteristics, request timestamps, diagnostic events and security logs. Our registration and sign-in forms also use a human-verification check to help prevent automated abuse.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">3. How we use information</h2>
          <ul className="list-disc space-y-2 pl-6">
            <li>Create, authenticate and maintain member accounts.</li>
            <li>Verify email addresses and administer membership applications, approvals and access.</li>
            <li>Respond to enquiries and communicate about services, conferences, membership or requests you make.</li>
            <li>Provide, maintain, troubleshoot and improve the website and member services.</li>
            <li>Protect accounts and services, detect spam, fraud, misuse and security incidents, and enforce our terms.</li>
            <li>Meet legal obligations and establish, exercise or defend legal claims where necessary.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-xl font-semibold">4. Google user data and limited use</h2>
          <p>When you use Google sign-in, Google user data is used to authenticate you, identify the account associated with your sign-in and support the related account and membership functions described in this policy. We do not sell Google user data, use it for advertising, or use it for purposes unrelated to providing or maintaining the account features you requested.</p>
          <p>We do not disclose Google user data to third parties except to service providers acting for us to operate authentication and account services, when you direct us to do so, when required by law, or when necessary to protect users, the service or our legal rights. Service providers may process the data only to perform their services for us and subject to their applicable terms and safeguards.</p>
          <p>Our handling of information received from Google APIs also complies with the Google API Services User Data Policy, including its Limited Use requirements.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">5. Cookies, browser storage and similar technologies</h2>
          <p>Our member service uses browser storage to maintain your signed-in session and keep authentication working between page visits. The authentication client is configured to persist and refresh the session. Essential storage is used for account and service functionality, not to sell your information or serve behavioural advertising.</p>
          <p>Your browser may allow you to clear or block storage. Doing so can sign you out or prevent member features from working correctly. Our hosting or security providers may also use technical mechanisms necessary to deliver and protect the website.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">6. Service providers and where information is processed</h2>
          <p>We rely on service providers to operate parts of the service. These currently include Supabase for authentication and database-backed member functions, Cloudflare for website hosting, delivery and security, and Google when you choose Google sign-in. These providers process information needed to perform their functions under their own service terms and privacy commitments.</p>
          <p>Our providers may process information on systems located in countries other than the country where you live. Where information is transferred internationally, we take reasonable steps to use providers and arrangements intended to protect it in accordance with applicable requirements.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">7. When we may share information</h2>
          <p>We do not sell or rent personal information. We may share limited information with the service providers described above; with a person or organisation when you ask us to; where disclosure is required by law, court order or lawful authority; or where reasonably necessary to protect the rights, safety, property or security of NGABO, our members or others. We do not make personal information public simply because you create an account.</p>
          <p>If you choose to contact Apostle Ngabo through the WhatsApp link on this website, you will be taken to WhatsApp. Your use of WhatsApp is then governed by WhatsApp’s own terms and privacy policy.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">8. Data retention</h2>
          <p>We keep account and membership information for as long as your account is active or as needed to provide member services, administer membership, maintain security, resolve disputes and meet legal obligations. Technical and security logs are kept for the period reasonably needed for security, troubleshooting and operational purposes. Retention periods can vary depending on the type of information and the reason it was collected.</p>
          <p>When information is no longer needed, we take reasonable steps to delete it or remove identifying details, subject to backups, technical limitations and any legal requirement to retain it.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">9. Your choices and privacy rights</h2>
          <p>Depending on the laws that apply to you, you may have rights to request access to, correction of or deletion of personal information, to object to or restrict certain processing, or to withdraw consent where processing relies on consent. To make a request, email us using the contact details below. We may need to verify your identity before acting and may retain information where the law permits or requires it.</p>
          <p>You can revoke NGABO’s Google account access through your Google Account security settings. Revoking access does not automatically delete an NGABO member account; contact us separately if you also want your member information deleted.</p>
          <p>You may stop using the website or member services at any time. Some information may still be retained for the reasons described in the retention section.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">10. Security</h2>
          <p>We use reasonable administrative, technical and organisational measures intended to protect information against unauthorised access, loss, misuse or alteration. These include access controls and security features provided by our hosting and authentication services. No website, transmission or storage system can be guaranteed completely secure, so we cannot promise absolute security.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">11. Children’s privacy</h2>
          <p>Our website and member services are not directed to children under 13, and we do not knowingly collect personal information from children under 13 through account registration. If you believe a child has provided personal information, please contact us so we can review the matter and take appropriate steps. Where local law sets a higher age or requires parental consent, those requirements apply.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">12. Links to other websites</h2>
          <p>Our website may link to third-party websites or services. We do not control those services and are not responsible for their privacy practices. Review the privacy information of any third-party service before providing information to it.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">13. Changes to this policy</h2>
          <p>We may update this policy when our services, practices or legal obligations change. The updated version will be published on this page and the “Last updated” date will be revised. Please review this page periodically.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">14. Contact us</h2>
          <p>For privacy questions, access or deletion requests, or concerns about how your information is handled, contact NGABO (MMA) Network &amp; Ministries at <a className="text-primary underline" href="mailto:apostlengabo@gmail.com">apostlengabo@gmail.com</a>.</p>
        </section>
      </div>
      <nav aria-label="Legal pages" className="mt-10 flex flex-wrap gap-5 border-t pt-6 text-sm">
        <Link to="/terms" className="text-primary underline">Terms of Service</Link>
        <Link to="/" className="text-primary underline">NGABO home</Link>
      </nav>
    </main>
  );
}
